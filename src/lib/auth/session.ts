import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import type { AdminUser } from "@prisma/client";

/**
 * Server-side authorization boundary.
 *
 * Every admin page resolves the authenticated administrator through
 * `requireAdmin()` / `requirePermission()`, and every admin API route through
 * `assertAdmin()` / `assertPermission()`. Roles and permissions are read from
 * the database on every call — never from the client.
 */

export type CurrentAdmin = {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
  admin: AdminUser;
};

function toUser(user: {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}): CurrentAdmin["user"] {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
  };
}

async function resolveSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** The authenticated identity and linked admin directory row, or null. */
export async function getCurrentAdmin(): Promise<CurrentAdmin | null> {
  const session = await resolveSession();
  if (!session?.user) return null;
  const admin = await db.adminUser.findUnique({
    where: { userId: session.user.id },
  });
  if (!admin) return null;
  return {
    user: toUser(session.user),
    admin,
  };
}

/**
 * First-run window check: whether a Super Admin / active administrator does
 * not yet exist.
 *
 * Intentionally decoupled from the bootstrap token. This only decides whether
 * an authenticated identity may *reach* the bootstrap page during first run.
 * The bootstrap operation itself (the POST) remains fully protected: it still
 * requires the configured `ADMIN_BOOTSTRAP_TOKEN` (see `performBootstrap`) and
 * the first-run condition. Once a SUPER_ADMIN/ACTIVE admin exists this returns
 * false and the bootstrap window is permanently closed.
 */
export async function isBootstrapEligible(): Promise<boolean> {
  const count = await db.adminUser.count({
    where: { OR: [{ role: "SUPER_ADMIN" }, { status: "ACTIVE" }] },
  });
  return count === 0;
}

/**
 * Page guard: requires an authenticated, ACTIVE administrator.
 * Redirects to login / bootstrap / unauthorized as appropriate.
 */
export async function requireAdmin(): Promise<CurrentAdmin> {
  const session = await resolveSession();
  if (!session?.user) redirect("/admin/login");

  const admin = await db.adminUser.findUnique({
    where: { userId: session.user.id },
  });
  if (admin?.status === "ACTIVE") {
    return { user: toUser(session.user), admin };
  }

  if (await isBootstrapEligible()) redirect("/admin/bootstrap");
  redirect("/admin/unauthorized");
}

/**
 * Page guard: requires an ACTIVE administrator holding `permission`.
 */
export async function requirePermission(permission: Permission): Promise<CurrentAdmin> {
  const current = await requireAdmin();
  if (!hasPermission(current.admin.role, permission)) {
    redirect("/admin/unauthorized");
  }
  return current;
}

/**
 * API guard: returns the current administrator or null (HTTP 401).
 */
export async function assertAdmin(): Promise<CurrentAdmin | null> {
  const session = await resolveSession();
  if (!session?.user) return null;
  const admin = await db.adminUser.findUnique({
    where: { userId: session.user.id },
  });
  if (!admin || admin.status !== "ACTIVE") return null;
  return { user: toUser(session.user), admin };
}

/**
 * API guard: returns the current administrator when they hold `permission`,
 * otherwise null (HTTP 403).
 */
export async function assertPermission(
  permission: Permission,
): Promise<CurrentAdmin | null> {
  const current = await assertAdmin();
  if (!current) return null;
  return hasPermission(current.admin.role, permission) ? current : null;
}