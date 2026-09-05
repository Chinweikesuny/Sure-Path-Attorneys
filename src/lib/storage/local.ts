import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink, access, readdir, stat, readFile } from "node:fs/promises";
import path from "node:path";

const LOCAL_ROOT = path.join(process.cwd(), ".local-storage");

function secret(): string {
  return process.env.AUTH_SECRET || "surepath-local-storage-dev-secret";
}

export function hmacHex(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export function signKey(key: string, expiresAt: number): string {
  return hmacHex(`${key}|${expiresAt}`);
}

export function verifyKey(key: string, expiresAt: number, signature: string): boolean {
  const expected = signKey(key, expiresAt);
  return signature === expected && expiresAt > Math.floor(Date.now() / 1000);
}

export class LocalStorageBackend {
  async putObject(input: { key: string; body: Uint8Array; contentType: string }): Promise<void> {
    const dir = path.dirname(this.resolve(input.key));
    await mkdir(dir, { recursive: true });
    await writeFile(this.resolve(input.key), input.body);
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await unlink(this.resolve(key));
    } catch {
      // Ignore missing keys on delete (idempotent).
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }

  async readObject(key: string): Promise<{ body: Uint8Array; size: number } | null> {
    try {
      const data = await readFile(this.resolve(key));
      return { body: new Uint8Array(data), size: data.length };
    } catch {
      return null;
    }
  }

  async entries(): Promise<string[]> {
    const out: string[] = [];
    const walk = async (dir: string, prefix: string) => {
      let children: string[];
      try {
        children = await readdir(dir);
      } catch {
        return;
      }
      for (const child of children) {
        const full = path.join(dir, child);
        const rel = `${prefix}${child}`;
        const info = await stat(full);
        if (info.isDirectory()) {
          await walk(full, `${rel}/`);
        } else {
          out.push(rel);
        }
      }
    };
    try {
      await mkdir(LOCAL_ROOT, { recursive: true });
      await walk(LOCAL_ROOT, "");
    } catch {
      return [];
    }
    return out;
  }

  publicUrl(key: string): string {
    return `/api/storage/public?key=${encodeURIComponent(key)}`;
  }

  signedUrl(key: string, opts: { expiresIn: number; filename?: string }): string {
    const expiresAt = Math.floor(Date.now() / 1000) + opts.expiresIn;
    const signature = signKey(key, expiresAt);
    const params = new URLSearchParams({ key, expires: String(expiresAt), sig: signature });
    if (opts.filename) params.set("filename", opts.filename);
    return `/api/storage/public?${params.toString()}`;
  }

  private resolve(key: string): string {
    const safe = path.normalize(key).replace(/^(\.\.[/\\])+/, "");
    if (safe.startsWith("..") || path.isAbsolute(safe)) {
      throw new Error("Invalid object key");
    }
    return path.join(LOCAL_ROOT, safe);
  }
}

export function newLocalObjectId(): string {
  return randomUUID();
}

export { LOCAL_ROOT };