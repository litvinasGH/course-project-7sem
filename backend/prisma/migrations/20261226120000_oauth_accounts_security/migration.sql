-- Email change flow: keep the current verified email active until the new one is confirmed
ALTER TABLE "users" ADD COLUMN "pending_email" TEXT;
CREATE UNIQUE INDEX "users_pending_email_key" ON "users"("pending_email");

ALTER TYPE "EmailTokenType" ADD VALUE IF NOT EXISTS 'email_change';

-- OAuth accounts: support multiple providers per user and immutable provider account ids
CREATE TABLE "oauth_accounts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "provider_login" TEXT,
    "avatar_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "oauth_accounts_provider_provider_account_id_key"
  ON "oauth_accounts"("provider", "provider_account_id");
CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts"("user_id");
CREATE UNIQUE INDEX "oauth_accounts_user_id_provider_key" ON "oauth_accounts"("user_id", "provider");

ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing single-provider links without merging users or creating duplicates
INSERT INTO "oauth_accounts" ("user_id", "provider", "provider_account_id", "provider_login", "created_at", "updated_at")
SELECT
  "user_id",
  lower("oauth_provider"),
  "oauth_provider_id",
  "github_username",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "users"
WHERE "oauth_provider" IS NOT NULL
  AND "oauth_provider_id" IS NOT NULL
ON CONFLICT ("provider", "provider_account_id") DO NOTHING;

DROP INDEX IF EXISTS "users_oauth_provider_oauth_provider_id_key";
ALTER TABLE "users" DROP COLUMN "oauth_provider";
ALTER TABLE "users" DROP COLUMN "oauth_provider_id";

-- One-time server-side OAuth state (login/link/reauth) bound to provider and optionally to a session
CREATE TABLE "oauth_states" (
    "id" SERIAL NOT NULL,
    "state_hash" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "user_id" INTEGER,
    "session_hash" TEXT,
    "nonce" TEXT,
    "code_verifier" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "oauth_states_state_hash_key" ON "oauth_states"("state_hash");
CREATE INDEX "oauth_states_expires_at_idx" ON "oauth_states"("expires_at");
CREATE INDEX "oauth_states_user_id_idx" ON "oauth_states"("user_id");
