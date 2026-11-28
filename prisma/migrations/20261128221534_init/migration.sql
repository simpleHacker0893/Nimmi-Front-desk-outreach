-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('female', 'male', 'other', 'unknown');

-- CreateEnum
CREATE TYPE "VisitType" AS ENUM ('outpatient', 'inpatient', 'emergency');

-- CreateEnum
CREATE TYPE "ClinicianRole" AS ENUM ('doctor', 'nurse');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('patient', 'receptionist', 'nurse', 'doctor', 'lab_technician', 'accounts_officer');

-- CreateEnum
CREATE TYPE "TestStep" AS ENUM ('ordered', 'paid', 'sample_collected', 'in_analysis', 'verified', 'released_to_doctor', 'released_to_patient', 'sent_back', 'cancelled');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'mpesa', 'insurance', 'sha');

-- CreateEnum
CREATE TYPE "AccessAction" AS ENUM ('search', 'view_worklist', 'view_status', 'view_value', 'scan_patient_code', 'release_to_patient', 'change_step', 'issue_result_code');

-- CreateEnum
CREATE TYPE "AccessOutcome" AS ENUM ('allowed', 'denied', 'not_found');

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "sex" "Sex" NOT NULL,
    "phone" TEXT NOT NULL,
    "nationalId" TEXT,
    "shaNumber" TEXT,
    "patientCode" TEXT NOT NULL,
    "patientCodeRevokedAt" TIMESTAMP(3),
    "clerkUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Visit" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "type" "VisitType" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffAssignment" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "role" "ClinicianRole" NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "StaffAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestType" (
    "id" TEXT NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "aliases" TEXT[],
    "specimen" TEXT NOT NULL,
    "tatMinutes" INTEGER NOT NULL,
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "priceKes" INTEGER NOT NULL,

    CONSTRAINT "TestType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabTest" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "testTypeId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "currentStep" "TestStep" NOT NULL DEFAULT 'ordered',
    "stepEnteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sampleCollectedAt" TIMESTAMP(3),
    "paymentMethod" "PaymentMethod",
    "value" TEXT,
    "unit" TEXT,
    "referenceLow" DECIMAL(65,30),
    "referenceHigh" DECIMAL(65,30),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LabTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestEvent" (
    "id" TEXT NOT NULL,
    "labTestId" TEXT NOT NULL,
    "fromStep" "TestStep",
    "toStep" "TestStep" NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorRole" "Role" NOT NULL,
    "reason" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorRole" "Role",
    "patientId" TEXT,
    "labTestId" TEXT,
    "action" "AccessAction" NOT NULL,
    "outcome" "AccessOutcome" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResultCode" (
    "id" TEXT NOT NULL,
    "labTestId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResultCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Patient_nationalId_key" ON "Patient"("nationalId");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_shaNumber_key" ON "Patient"("shaNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_patientCode_key" ON "Patient"("patientCode");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_clerkUserId_key" ON "Patient"("clerkUserId");

-- CreateIndex
CREATE INDEX "Patient_phone_idx" ON "Patient"("phone");

-- CreateIndex
CREATE INDEX "Visit_patientId_startedAt_idx" ON "Visit"("patientId", "startedAt");

-- CreateIndex
CREATE INDEX "StaffAssignment_staffUserId_endedAt_idx" ON "StaffAssignment"("staffUserId", "endedAt");

-- CreateIndex
CREATE INDEX "StaffAssignment_visitId_idx" ON "StaffAssignment"("visitId");

-- CreateIndex
CREATE UNIQUE INDEX "TestType_canonicalName_key" ON "TestType"("canonicalName");

-- CreateIndex
CREATE INDEX "LabTest_visitId_idx" ON "LabTest"("visitId");

-- CreateIndex
CREATE INDEX "LabTest_currentStep_stepEnteredAt_idx" ON "LabTest"("currentStep", "stepEnteredAt");

-- CreateIndex
CREATE INDEX "TestEvent_labTestId_at_idx" ON "TestEvent"("labTestId", "at");

-- CreateIndex
CREATE INDEX "AccessLog_patientId_at_idx" ON "AccessLog"("patientId", "at");

-- CreateIndex
CREATE INDEX "AccessLog_actorUserId_at_idx" ON "AccessLog"("actorUserId", "at");

-- CreateIndex
CREATE INDEX "ResultCode_labTestId_createdAt_idx" ON "ResultCode"("labTestId", "createdAt");

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAssignment" ADD CONSTRAINT "StaffAssignment_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_testTypeId_fkey" FOREIGN KEY ("testTypeId") REFERENCES "TestType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestEvent" ADD CONSTRAINT "TestEvent_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "LabTest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "LabTest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultCode" ADD CONSTRAINT "ResultCode_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "LabTest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResultCode" ADD CONSTRAINT "ResultCode_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written (Prisma cannot express these). See docs/handoffs/NIM-1/05-data.md §3-§4.
-- ---------------------------------------------------------------------------

-- Name search: partial, any-order, typo-tolerant ("otieno", "barak").
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "Patient_name_trgm_idx" ON "Patient" USING gin (lower("name") gin_trgm_ops);

-- Append-only: TestEvent (step history) and AccessLog (who looked) reject UPDATE and DELETE.
-- TRUNCATE is not blocked, so the synthetic seed can still reset the database.
CREATE OR REPLACE FUNCTION nimmi_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "TestEvent_append_only"
  BEFORE UPDATE OR DELETE ON "TestEvent"
  FOR EACH ROW EXECUTE FUNCTION nimmi_append_only();

CREATE TRIGGER "AccessLog_append_only"
  BEFORE UPDATE OR DELETE ON "AccessLog"
  FOR EACH ROW EXECUTE FUNCTION nimmi_append_only();
