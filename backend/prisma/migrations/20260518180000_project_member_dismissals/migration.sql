-- CreateTable
CREATE TABLE "project_member_dismissals" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "role_in_project" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_member_dismissals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_member_dismissals_project_id_user_id_role_in_project_key" ON "project_member_dismissals"("project_id", "user_id", "role_in_project");

-- CreateIndex
CREATE INDEX "project_member_dismissals_project_id_idx" ON "project_member_dismissals"("project_id");

-- AddForeignKey
ALTER TABLE "project_member_dismissals" ADD CONSTRAINT "project_member_dismissals_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("project_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_member_dismissals" ADD CONSTRAINT "project_member_dismissals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;
