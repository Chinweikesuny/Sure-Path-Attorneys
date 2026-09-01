import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { describeRequest } from "@/lib/auth/audit";
import { isBootstrapTokenConfigured, performBootstrap } from "@/lib/auth/admin-service";

/**
 * POST /api/admin/bootstrap
 *
 * Claims the environment-held bootstrap token to create the initial Super
 * Admin for the currently authenticated Google identity. Server-side only;
 * the token never reaches the browser and this route is inert once a Super
 * Admin exists.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  // With a configured token but nothing to bootstrap, report 404.
  if (!(await isBootstrapTokenConfigured())) {
    return NextResponse.json({ error: "BOOTSTRAP_DISABLED" }, { status: 404 });
  }

  let body: { token?: string } = {};
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const { ipAddress, userAgent } = describeRequest(request.headers);
  const result = await performBootstrap({
    identity: session.user,
    token: body.token ?? "",
    ipAddress,
    userAgent,
  });

  if (!result.ok) {
    const status =
      result.reason === "INVALID_TOKEN"
        ? 403
        : result.reason === "ALREADY_EXISTS"
          ? 409
          : result.reason === "BOOTSTRAP_DISABLED"
            ? 404
            : 400;
    return NextResponse.json({ error: result.reason }, { status });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}