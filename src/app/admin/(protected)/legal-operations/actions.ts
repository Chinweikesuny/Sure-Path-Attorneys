"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LegalStaffRole, MatterType } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/session";

function value(data: FormData, key: string) {
  const item = data.get(key);
  return typeof item === "string" ? item.trim() : "";
}

export async function createLegalStaff(data: FormData) {
  const current = await requirePermission("LEGAL_STAFF_MANAGE");
  const firstName = value(data, "firstName");
  const lastName = value(data, "lastName");
  const jobTitle = value(data, "jobTitle");
  const role = value(data, "role");
  if (!firstName || !lastName || !jobTitle || !Object.values(LegalStaffRole).includes(role as LegalStaffRole)) {
    throw new Error("Complete the required staff fields.");
  }
  const staff = await db.legalStaff.create({
    data: {
      firstName, lastName, jobTitle, role: role as LegalStaffRole,
      otherNames: value(data, "otherNames") || null,
      staffCode: value(data, "staffCode") || null,
      workEmail: value(data, "workEmail") || null,
      workPhone: value(data, "workPhone") || null,
      officeLocation: value(data, "officeLocation") || null,
      status: "ACTIVE",
    },
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "LEGAL_STAFF_CREATED", entityType: "LegalStaff", entityId: staff.id } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/staff");
  redirect("/admin/legal-operations/staff");
}

export async function createLegalClient(data: FormData) {
  const current = await requirePermission("CLIENT_MANAGE");
  const name = value(data, "name");
  if (!name) throw new Error("Client name is required.");
  const client = await db.client.create({
    data: {
      name,
      clientType: value(data, "clientType") || "INDIVIDUAL",
      clientCode: value(data, "clientCode") || null,
      organisation: value(data, "organisation") || null,
      email: value(data, "email") || null,
      phone: value(data, "phone") || null,
      alternatePhone: value(data, "alternatePhone") || null,
      address: value(data, "address") || null,
      contactPerson: value(data, "contactPerson") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "CLIENT_CREATED", entityType: "Client", entityId: client.id } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/clients");
  redirect("/admin/legal-operations/clients");
}

export async function createLegalMatter(data: FormData) {
  const current = await requirePermission("MATTER_MANAGE");
  const referenceNumber = value(data, "referenceNumber");
  const title = value(data, "title");
  const matterType = value(data, "matterType");
  if (!referenceNumber || !title || !Object.values(MatterType).includes(matterType as MatterType)) {
    throw new Error("Complete the required matter fields.");
  }
  const clientId = value(data, "clientId");
  const courtId = value(data, "courtId");
  const matter = await db.matter.create({
    data: {
      referenceNumber, title, matterType: matterType as MatterType,
      description: value(data, "description") || null,
      areaOfLaw: value(data, "areaOfLaw") || null,
      suitNumber: value(data, "suitNumber") || null,
      opposingPartySummary: value(data, "opposingPartySummary") || null,
      opposingCounsel: value(data, "opposingCounsel") || null,
      client: clientId ? { connect: { id: clientId } } : undefined,
      court: courtId ? { connect: { id: courtId } } : undefined,
      createdBy: { connect: { id: current.admin.id } },
      status: "INTAKE",
    },
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_CREATED", entityType: "Matter", entityId: matter.id, metadata: { referenceNumber: matter.referenceNumber, matterType: matter.matterType } } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/matters");
  redirect("/admin/legal-operations/matters");
}
