-- CreateTable
CREATE TABLE "PilotRequest" (
    "id" TEXT NOT NULL,
    "hospitalName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PilotRequest_pkey" PRIMARY KEY ("id")
);
