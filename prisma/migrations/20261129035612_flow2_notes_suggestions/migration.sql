-- CreateEnum
CREATE TYPE "RosterSuggestionKind" AS ENUM ('swap', 'cover', 'time_off');

-- CreateEnum
CREATE TYPE "RosterSuggestionStatus" AS ENUM ('open', 'accepted', 'declined');

-- CreateEnum
CREATE TYPE "RxFollowUp" AS ENUM ('alternative', 'no_medicine_needed');

-- AlterTable
ALTER TABLE "NursingNote" ADD COLUMN     "authorRole" "Role" NOT NULL DEFAULT 'nurse',
ADD COLUMN     "correctsId" TEXT,
ADD COLUMN     "shiftDate" DATE;

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN     "followUp" "RxFollowUp",
ADD COLUMN     "followUpAt" TIMESTAMP(3),
ADD COLUMN     "followUpByUserId" TEXT;

-- CreateTable
CREATE TABLE "RosterSuggestion" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "shift" "Shift" NOT NULL,
    "suggestedByUserId" TEXT NOT NULL,
    "aboutUserId" TEXT,
    "kind" "RosterSuggestionKind" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "RosterSuggestionStatus" NOT NULL DEFAULT 'open',
    "reply" TEXT,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RosterSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RosterSuggestion_status_createdAt_idx" ON "RosterSuggestion"("status", "createdAt");

-- CreateIndex
CREATE INDEX "RosterSuggestion_suggestedByUserId_idx" ON "RosterSuggestion"("suggestedByUserId");

-- AddForeignKey
ALTER TABLE "NursingNote" ADD CONSTRAINT "NursingNote_correctsId_fkey" FOREIGN KEY ("correctsId") REFERENCES "NursingNote"("id") ON DELETE SET NULL ON UPDATE CASCADE;
