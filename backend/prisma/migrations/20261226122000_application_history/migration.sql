CREATE TABLE "application_events" (
    "event_id" SERIAL NOT NULL,
    "application_id" INTEGER NOT NULL,
    "actor_user_id" INTEGER,
    "event_type" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_events_pkey" PRIMARY KEY ("event_id")
);

CREATE INDEX "application_events_application_id_created_at_idx"
  ON "application_events"("application_id", "created_at");
CREATE INDEX "application_events_actor_user_id_idx"
  ON "application_events"("actor_user_id");

ALTER TABLE "application_events"
  ADD CONSTRAINT "application_events_application_id_fkey"
  FOREIGN KEY ("application_id") REFERENCES "applications"("application_id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_events"
  ADD CONSTRAINT "application_events_actor_user_id_fkey"
  FOREIGN KEY ("actor_user_id") REFERENCES "users"("user_id")
  ON DELETE SET NULL ON UPDATE CASCADE;
