-- User contact fields
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "contact_phone" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "contact_telegram" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "contact_other" TEXT;

-- Application status for follow-up rounds
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'additional_interview_required';

-- Multiple interview rounds per application
ALTER TABLE "interviews" ADD COLUMN IF NOT EXISTS "round_number" INTEGER NOT NULL DEFAULT 1;

DROP INDEX IF EXISTS "interviews_application_id_key";

CREATE UNIQUE INDEX IF NOT EXISTS "interviews_application_id_round_number_key"
  ON "interviews"("application_id", "round_number");
