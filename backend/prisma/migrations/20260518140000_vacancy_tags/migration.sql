CREATE TABLE "tags" (
    "tag_id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("tag_id")
);

CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");

CREATE TABLE "vacancy_tags" (
    "vacancy_id" INTEGER NOT NULL,
    "tag_id" INTEGER NOT NULL,

    CONSTRAINT "vacancy_tags_pkey" PRIMARY KEY ("vacancy_id","tag_id")
);

ALTER TABLE "vacancy_tags" ADD CONSTRAINT "vacancy_tags_vacancy_id_fkey"
  FOREIGN KEY ("vacancy_id") REFERENCES "vacancies"("vacancy_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vacancy_tags" ADD CONSTRAINT "vacancy_tags_tag_id_fkey"
  FOREIGN KEY ("tag_id") REFERENCES "tags"("tag_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "vacancy_tags_tag_id_idx" ON "vacancy_tags"("tag_id");

INSERT INTO "tags" ("name") VALUES
  ('csharp'),
  ('react'),
  ('nodejs'),
  ('qa'),
  ('devops'),
  ('python'),
  ('java'),
  ('typescript'),
  ('go'),
  ('dotnet')
ON CONFLICT ("name") DO NOTHING;
