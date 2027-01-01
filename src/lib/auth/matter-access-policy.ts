import { MatterMemberRole } from "@prisma/client";
import type { Permission } from "@/lib/auth/rbac";

export function minimumMatterRoleForPermission(
  permission: Permission,
  override?: MatterMemberRole,
): MatterMemberRole {
  return override ?? (permission.endsWith("_MANAGE") ? MatterMemberRole.WRITE : MatterMemberRole.READ);
}

export function matterMemberRolesAtLeast(
  minimumRole: MatterMemberRole,
): MatterMemberRole[] {
  if (minimumRole === MatterMemberRole.MANAGE) return [MatterMemberRole.MANAGE];
  if (minimumRole === MatterMemberRole.WRITE) {
    return [MatterMemberRole.WRITE, MatterMemberRole.MANAGE];
  }
  return [MatterMemberRole.READ, MatterMemberRole.WRITE, MatterMemberRole.MANAGE];
}
