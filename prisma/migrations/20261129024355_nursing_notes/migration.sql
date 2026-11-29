-- CreateEnum
CREATE TYPE "Shift" AS ENUM ('morning', 'afternoon', 'night');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccessAction" ADD VALUE 'view_nursing_notes';
ALTER TYPE "AccessAction" ADD VALUE 'write_nursing_note';
ALTER TYPE "AccessAction" ADD VALUE 'voice_fill';

-- CreateTable
CREATE TABLE "NursingNote" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "nurseUserId" TEXT NOT NULL,
    "shift" "Shift" NOT NULL,
    "note" TEXT NOT NULL,
    "temperatureC" DECIMAL(65,30),
    "systolic" INTEGER,
    "diastolic" INTEGER,
    "pulse" INTEGER,
    "spo2" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NursingNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NursingNote_visitId_createdAt_idx" ON "NursingNote"("visitId", "createdAt");

-- AddForeignKey
ALTER TABLE "NursingNote" ADD CONSTRAINT "NursingNote_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Append-only, like TestEvent: a shift note is never edited or deleted (D73). Reuses the init migration's function.
CREATE TRIGGER "NursingNote_append_only"
  BEFORE UPDATE OR DELETE ON "NursingNote"
  FOR EACH ROW EXECUTE FUNCTION nimmi_append_only();
