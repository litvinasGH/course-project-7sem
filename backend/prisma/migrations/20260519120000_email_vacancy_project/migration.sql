-- AlterEnum
ALTER TYPE "VacancyStatus" ADD VALUE IF NOT EXISTS 'archived';

-- AlterTable users
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users" SET "email_verified" = true WHERE "password_hash" IS NULL OR "oauth_provider" IS NOT NULL;

-- CreateEnum
CREATE TYPE "EmailTokenType" AS ENUM ('email_verification', 'password_reset');

-- CreateTable email_tokens
CREATE TABLE "email_tokens" (
    "token_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "type" "EmailTokenType" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_tokens_pkey" PRIMARY KEY ("token_id")
);

CREATE INDEX "email_tokens_user_id_type_idx" ON "email_tokens"("user_id", "type");
CREATE INDEX "email_tokens_token_hash_idx" ON "email_tokens"("token_hash");

ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable vacancies
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "requirements" TEXT;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "role_position" TEXT;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "contact_email" TEXT;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "contact_phone" TEXT;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "contact_telegram" TEXT;
ALTER TABLE "vacancies" ADD COLUMN IF NOT EXISTS "contact_other" TEXT;

-- CreateTable project_tags
CREATE TABLE "project_tags" (
    "project_id" INTEGER NOT NULL,
    "tag_id" INTEGER NOT NULL,

    CONSTRAINT "project_tags_pkey" PRIMARY KEY ("project_id","tag_id")
);

CREATE INDEX "project_tags_tag_id_idx" ON "project_tags"("tag_id");

ALTER TABLE "project_tags" ADD CONSTRAINT "project_tags_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("project_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "project_tags" ADD CONSTRAINT "project_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("tag_id") ON DELETE CASCADE ON UPDATE CASCADE;
