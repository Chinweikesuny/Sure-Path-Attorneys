CREATE TABLE "personal_todos" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personal_todos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "personal_todos_adminUserId_createdAt_idx"
ON "personal_todos"("adminUserId", "createdAt");

ALTER TABLE "personal_todos"
ADD CONSTRAINT "personal_todos_adminUserId_fkey"
FOREIGN KEY ("adminUserId") REFERENCES "admin_users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
