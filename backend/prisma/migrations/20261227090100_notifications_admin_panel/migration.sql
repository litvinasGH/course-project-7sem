-- Moderation status for projects and vacancies.
CREATE TYPE "ModerationStatus" AS ENUM ('visible', 'hidden');

-- User blocking / active state.
ALTER TABLE "users"
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "blocked_at" TIMESTAMP(3),
  ADD COLUMN "blocked_reason" TEXT;

CREATE INDEX "users_is_active_idx" ON "users"("is_active");

-- Project moderation fields. Existing projects stay visible.
ALTER TABLE "projects"
  ADD COLUMN "moderation_status" "ModerationStatus" NOT NULL DEFAULT 'visible',
  ADD COLUMN "moderation_reason" TEXT,
  ADD COLUMN "moderated_at" TIMESTAMP(3),
  ADD COLUMN "moderated_by_id" INTEGER;

CREATE INDEX "projects_moderation_status_idx" ON "projects"("moderation_status");
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_moderated_by_id_fkey"
  FOREIGN KEY ("moderated_by_id") REFERENCES "users"("user_id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Vacancy moderation fields. Existing vacancies stay visible.
ALTER TABLE "vacancies"
  ADD COLUMN "moderation_status" "ModerationStatus" NOT NULL DEFAULT 'visible',
  ADD COLUMN "moderation_reason" TEXT,
  ADD COLUMN "moderated_at" TIMESTAMP(3),
  ADD COLUMN "moderated_by_id" INTEGER;

CREATE INDEX "vacancies_moderation_status_idx" ON "vacancies"("moderation_status");
ALTER TABLE "vacancies"
  ADD CONSTRAINT "vacancies_moderated_by_id_fkey"
  FOREIGN KEY ("moderated_by_id") REFERENCES "users"("user_id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Tags can be disabled without touching existing project/vacancy tag links.
ALTER TABLE "tags" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "tags_is_active_idx" ON "tags"("is_active");

-- User notifications with an idempotency key per recipient.
CREATE TABLE "notifications" (
    "notification_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "data" JSONB,
    "dedupe_key" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("notification_id")
);

CREATE UNIQUE INDEX "notifications_user_id_dedupe_key_key"
  ON "notifications"("user_id", "dedupe_key");
CREATE INDEX "notifications_user_id_created_at_idx"
  ON "notifications"("user_id", "created_at");
CREATE INDEX "notifications_user_id_read_at_idx"
  ON "notifications"("user_id", "read_at");

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("user_id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Audit log for administrative actions.
CREATE TABLE "admin_action_logs" (
    "action_id" SERIAL NOT NULL,
    "admin_user_id" INTEGER,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" INTEGER,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_action_logs_pkey" PRIMARY KEY ("action_id")
);

CREATE INDEX "admin_action_logs_admin_user_id_created_at_idx"
  ON "admin_action_logs"("admin_user_id", "created_at");
CREATE INDEX "admin_action_logs_entity_type_entity_id_idx"
  ON "admin_action_logs"("entity_type", "entity_id");

ALTER TABLE "admin_action_logs"
  ADD CONSTRAINT "admin_action_logs_admin_user_id_fkey"
  FOREIGN KEY ("admin_user_id") REFERENCES "users"("user_id")
  ON DELETE SET NULL ON UPDATE CASCADE;
