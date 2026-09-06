import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole, AdminStatus, EnquiryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { ENQUIRY_LIST_SELECT, toEnquiryListItem } from "@/lib/admin/enquiry-list-common";

/**
 * Phase 21 — regression for the noteCount defect. `enquiries.ts` previously
 * fetched notes with `take: 1` and inferred `noteCount` from the array length,
 * which could only ever produce 0 or 1. The list projection now counts via
 * `_count.notes` and maps through the pure `enquiry-list-common` module; this
 * suite pins that behaviour against a real database.
 *
 * Follows the house discipline: unique ids/suffix, a dedicated administrator,
 * and cleanup that deletes ONLY what this suite created.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

let adminId: string;

const created = {
  admins: [] as string[],
  enquiries: [] as string[],
  notes: [] as string[],
};

before(async () => {
  const admin = await db.adminUser.create({
    data: { email: unique("phase21@example.com"), name: unique("Phase 21 Tester"), role: AdminRole.SUPER_ADMIN, status: AdminStatus.ACTIVE },
    select: { id: true },
  });
  adminId = admin.id;
  created.admins.push(adminId);
});

after(async () => {
  await db.enquiryNote.deleteMany({ where: { id: { in: created.notes } } });
  await db.enquiry.deleteMany({ where: { id: { in: created.enquiries } } });
  await db.adminUser.deleteMany({ where: { id: { in: created.admins } } });
});

test("noteCount reflects every note, not just the first (regression)", async () => {
  const withNotes = await db.enquiry.create({
    data: { name: unique("with-notes"), email: unique("notes@example.com"), message: "m", status: EnquiryStatus.NEW, assignedToId: adminId },
    select: { id: true },
  });
  created.enquiries.push(withNotes.id);

  const noteIds = await db.enquiryNote.createManyAndReturn({
    data: [
      { enquiryId: withNotes.id, authorId: adminId, body: unique("note one") },
      { enquiryId: withNotes.id, authorId: adminId, body: unique("note two") },
      { enquiryId: withNotes.id, authorId: adminId, body: unique("note three") },
    ],
    select: { id: true },
  });
  created.notes.push(...noteIds.map((note) => note.id));

  const row = await db.enquiry.findFirst({ where: { id: withNotes.id }, select: ENQUIRY_LIST_SELECT });
  assert.ok(row, "fixture enquiry must be found");
  assert.equal(toEnquiryListItem(row).noteCount, 3);
});

test("noteCount is zero when there are no notes", async () => {
  const withoutNotes = await db.enquiry.create({
    data: { name: unique("no-notes"), email: unique("quiet@example.com"), message: "m", status: EnquiryStatus.NEW },
    select: { id: true },
  });
  created.enquiries.push(withoutNotes.id);

  const row = await db.enquiry.findFirst({ where: { id: withoutNotes.id }, select: ENQUIRY_LIST_SELECT });
  assert.ok(row, "fixture enquiry must be found");
  assert.equal(toEnquiryListItem(row).noteCount, 0);
});