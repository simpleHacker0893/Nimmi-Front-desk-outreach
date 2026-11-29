-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccessAction" ADD VALUE 'view_prescription';
ALTER TYPE "AccessAction" ADD VALUE 'dispense';
ALTER TYPE "AccessAction" ADD VALUE 'edit_roster';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'pharmacist';

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN     "dispensedAt" TIMESTAMP(3),
ADD COLUMN     "dispensedByUserId" TEXT,
ADD COLUMN     "notDispensedAt" TIMESTAMP(3),
ADD COLUMN     "notDispensedReason" TEXT;

-- CreateTable
CREATE TABLE "DutyShift" (
    "id" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "date" DATE NOT NULL,
    "shift" "Shift" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DutyShift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DutyShift_date_shift_idx" ON "DutyShift"("date", "shift");

-- CreateIndex
CREATE UNIQUE INDEX "DutyShift_staffUserId_date_shift_key" ON "DutyShift"("staffUserId", "date", "shift");
