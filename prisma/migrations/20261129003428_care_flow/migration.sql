-- CreateEnum
CREATE TYPE "TriageCategory" AS ENUM ('emergency', 'priority', 'queue');

-- CreateEnum
CREATE TYPE "Department" AS ENUM ('lab', 'pharmacy', 'radiology', 'physiotherapy', 'specialist_clinic', 'nutrition', 'counselling');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('pending', 'seen', 'done');

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('open', 'paid', 'waived');

-- CreateEnum
CREATE TYPE "VisitOutcome" AS ENUM ('discharged_home', 'admitted', 'referred_out', 'deceased');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccessAction" ADD VALUE 'view_clinical';
ALTER TYPE "AccessAction" ADD VALUE 'register_patient';
ALTER TYPE "AccessAction" ADD VALUE 'record_triage';
ALTER TYPE "AccessAction" ADD VALUE 'write_report';
ALTER TYPE "AccessAction" ADD VALUE 'prescribe';
ALTER TYPE "AccessAction" ADD VALUE 'refer';
ALTER TYPE "AccessAction" ADD VALUE 'update_referral';
ALTER TYPE "AccessAction" ADD VALUE 'counsel';
ALTER TYPE "AccessAction" ADD VALUE 'clear_bill';
ALTER TYPE "AccessAction" ADD VALUE 'checkout';
ALTER TYPE "AccessAction" ADD VALUE 'grant_access';
ALTER TYPE "AccessAction" ADD VALUE 'revoke_access';

-- AlterTable
ALTER TABLE "Visit" ADD COLUMN     "billClearedAt" TIMESTAMP(3),
ADD COLUMN     "billClearedByUserId" TEXT,
ADD COLUMN     "billPaymentMethod" "PaymentMethod",
ADD COLUMN     "billStatus" "BillStatus" NOT NULL DEFAULT 'open',
ADD COLUMN     "checkedOutByUserId" TEXT,
ADD COLUMN     "outcome" "VisitOutcome",
ADD COLUMN     "registeredByUserId" TEXT;

-- CreateTable
CREATE TABLE "Triage" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "complaint" TEXT NOT NULL,
    "temperatureC" DECIMAL(65,30),
    "systolic" INTEGER,
    "diastolic" INTEGER,
    "pulse" INTEGER,
    "spo2" INTEGER,
    "weightKg" DECIMAL(65,30),
    "suggested" "TriageCategory" NOT NULL,
    "category" "TriageCategory" NOT NULL,
    "nurseUserId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Triage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "department" "Department" NOT NULL,
    "note" TEXT,
    "status" "ReferralStatus" NOT NULL DEFAULT 'pending',
    "referredByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorReport" (
    "id" TEXT NOT NULL,
    "labTestId" TEXT NOT NULL,
    "patientSummary" TEXT NOT NULL,
    "clinicalNote" TEXT NOT NULL,
    "doctorUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "prescribedByUserId" TEXT NOT NULL,
    "priceKes" INTEGER NOT NULL,
    "counselledAt" TIMESTAMP(3),
    "counselledByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prescription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicationLine" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "drug" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "priceKes" INTEGER NOT NULL,

    CONSTRAINT "MedicationLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessGrant" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "staffRole" "Role" NOT NULL,
    "reason" TEXT NOT NULL,
    "grantedByUserId" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Triage_visitId_key" ON "Triage"("visitId");

-- CreateIndex
CREATE INDEX "Referral_visitId_idx" ON "Referral"("visitId");

-- CreateIndex
CREATE INDEX "Referral_department_status_idx" ON "Referral"("department", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DoctorReport_labTestId_key" ON "DoctorReport"("labTestId");

-- CreateIndex
CREATE INDEX "Prescription_visitId_idx" ON "Prescription"("visitId");

-- CreateIndex
CREATE INDEX "AccessGrant_staffUserId_patientId_idx" ON "AccessGrant"("staffUserId", "patientId");

-- CreateIndex
CREATE INDEX "AccessGrant_patientId_idx" ON "AccessGrant"("patientId");

-- AddForeignKey
ALTER TABLE "Triage" ADD CONSTRAINT "Triage_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorReport" ADD CONSTRAINT "DoctorReport_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "LabTest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicationLine" ADD CONSTRAINT "MedicationLine_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
