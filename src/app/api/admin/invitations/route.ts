import { NextResponse } from "next/server";
import { AdminRole } from "@prisma/client";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest } from "@/lib/auth/audit";
import { createAdminInvitation } from "@/lib/auth/admin-service";

/**
 * POST /api/admin/invitations
 *
 * Creates a single-use invitation (requires ADMIN_INVITE). The plaintext token
 * is returned exactly once in the response so the caller can deliver it
 * out-of-band. Email delivery is intentionally NOT implemented in this phase.
 */
export async function POST(request: Request) {
  const actor = await assertPermission("ADMIN_INVITE");
  if (!actor) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  let body: { email?: string; role?: string } = {};
  try {
    body = (await request.json()) as { email?: string; role?: string };
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const role = (body.role ?? "").toUpperCase();
  const invitableRoles: readonly AdminRole[] = [
    AdminRole.SUPER_ADMIN,
    AdminRole.ADMIN,
    AdminRole.EDITOR,
    AdminRole.LEGAL_USER,
  ];
  if (!invitableRoles.includes(role as AdminRole)) {
    return NextResponse.json({ error: "INVALID_ROLE" }, { status: 400 });
  }

  const { ipAddress, userAgent } = describeRequest(request.headers);
  const result = await createAdminInvitation({
    actorId: actor.admin.id,
    email: body.email ?? "",
    role: role as AdminRole,
    ipAddress,
    userAgent,
  });

  if (!result.ok) {
    const status = result.reason === "FORBIDDEN_ROLE" ? 403 : 400;
    return NextResponse.json({ error: result.reason }, { status });
  }

  return NextResponse.json(result.data, { status: 201 });
}