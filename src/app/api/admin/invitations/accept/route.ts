import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { describeRequest } from "@/lib/auth/audit";
import { acceptInvitation } from "@/lib/auth/admin-service";

/**
 * POST /api/admin/invitations/accept
 *
 * Accepts an administrator invitation by proving possession of the plaintext
 * single-use token and matching it to the authenticated Google identity.
 * Works for an authenticated (but not yet ACTIVE) invitee; this endpoint is
 * what flips the invited directory entry to ACTIVE.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  let body: { token?: string } = {};
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const { ipAddress, userAgent } = describeRequest(request.headers);
  const result = await acceptInvitation({
    identity: session.user,
    token: body.token ?? "",
    ipAddress,
    userAgent,
  });

  if (!result.ok) {
    const status =
      result.reason === "EMAIL_MISMATCH" || result.reason === "INVALID_OR_EXPIRED"
        ? 403
        : 409;
    return NextResponse.json({ error: result.reason }, { status });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}