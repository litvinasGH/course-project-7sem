-- Tag catalog: keep the database as the source of truth for slug and display label.
-- Existing rows and ProjectTag/VacancyTag relations are preserved; duplicate slugs are merged
-- into the lowest tag_id so the new unique index can be applied safely.
ALTER TABLE "tags" ADD COLUMN "slug" TEXT;
ALTER TABLE "tags" ADD COLUMN "display_name" TEXT;

CREATE TEMP TABLE "tag_canonical" AS
WITH "normalized" AS (
  SELECT
    "tag_id",
    "name",
    CASE lower(btrim("name"))
      WHEN 'csharp' THEN 'c#'
      WHEN 'c#' THEN 'c#'
      WHEN 'c++' THEN 'c++'
      WHEN 'dotnet' THEN '.net'
      WHEN 'net' THEN '.net'
      WHEN '.net' THEN '.net'
      WHEN 'nodejs' THEN 'node.js'
      WHEN 'node.js' THEN 'node.js'
      WHEN 'nextjs' THEN 'next.js'
      WHEN 'next.js' THEN 'next.js'
      WHEN 'nestjs' THEN 'nest.js'
      WHEN 'nest.js' THEN 'nest.js'
      WHEN 'postgres' THEN 'postgresql'
      WHEN 'typescript' THEN 'typescript'
      WHEN 'javascript' THEN 'javascript'
      WHEN 'reactjs' THEN 'react'
      ELSE regexp_replace(
        lower(btrim("name")),
        '[^[:alnum:]+#._-]+',
        '-',
        'g'
      )
    END AS "raw_slug"
  FROM "tags"
),
"cleaned" AS (
  SELECT
    "tag_id",
    "name",
    regexp_replace("raw_slug", '^-+|-+$', '', 'g') AS "slug"
  FROM "normalized"
)
SELECT
  "tag_id",
  "name",
  CASE WHEN "slug" = '' THEN 'tag-' || "tag_id" ELSE "slug" END AS "slug",
  NULL::TEXT AS "display_name"
FROM "cleaned";

UPDATE "tag_canonical"
SET "display_name" = CASE "slug"
  WHEN 'c#' THEN 'C#'
  WHEN 'c++' THEN 'C++'
  WHEN '.net' THEN '.NET'
  WHEN 'node.js' THEN 'Node.js'
  WHEN 'next.js' THEN 'Next.js'
  WHEN 'nest.js' THEN 'Nest.js'
  WHEN 'vue.js' THEN 'Vue.js'
  WHEN 'typescript' THEN 'TypeScript'
  WHEN 'javascript' THEN 'JavaScript'
  WHEN 'react' THEN 'React'
  WHEN 'python' THEN 'Python'
  WHEN 'java' THEN 'Java'
  WHEN 'go' THEN 'Go'
  WHEN 'rust' THEN 'Rust'
  WHEN 'kotlin' THEN 'Kotlin'
  WHEN 'swift' THEN 'Swift'
  WHEN 'php' THEN 'PHP'
  WHEN 'ruby' THEN 'Ruby'
  WHEN 'qa' THEN 'QA'
  WHEN 'devops' THEN 'DevOps'
  WHEN 'docker' THEN 'Docker'
  WHEN 'kubernetes' THEN 'Kubernetes'
  WHEN 'postgresql' THEN 'PostgreSQL'
  WHEN 'mongodb' THEN 'MongoDB'
  WHEN 'mysql' THEN 'MySQL'
  WHEN 'redis' THEN 'Redis'
  WHEN 'graphql' THEN 'GraphQL'
  WHEN 'linux' THEN 'Linux'
  WHEN 'git' THEN 'Git'
  WHEN 'html' THEN 'HTML'
  WHEN 'css' THEN 'CSS'
  WHEN 'sass' THEN 'Sass'
  WHEN 'figma' THEN 'Figma'
  ELSE regexp_replace(btrim("name"), '\s+', ' ', 'g')
END
WHERE "display_name" IS NULL OR btrim("display_name") = '';

UPDATE "tag_canonical"
SET "display_name" = "slug"
WHERE "display_name" IS NULL OR btrim("display_name") = '';

CREATE TEMP TABLE "tag_keepers" AS
SELECT "slug", MIN("tag_id") AS "keeper_id"
FROM "tag_canonical"
GROUP BY "slug";

-- Move relations from duplicate tags to the keeper tag.
INSERT INTO "vacancy_tags" ("vacancy_id", "tag_id")
SELECT DISTINCT vt."vacancy_id", k."keeper_id"
FROM "vacancy_tags" vt
JOIN "tag_canonical" c ON c."tag_id" = vt."tag_id"
JOIN "tag_keepers" k ON k."slug" = c."slug"
WHERE c."tag_id" <> k."keeper_id"
ON CONFLICT DO NOTHING;

INSERT INTO "project_tags" ("project_id", "tag_id")
SELECT DISTINCT pt."project_id", k."keeper_id"
FROM "project_tags" pt
JOIN "tag_canonical" c ON c."tag_id" = pt."tag_id"
JOIN "tag_keepers" k ON k."slug" = c."slug"
WHERE c."tag_id" <> k."keeper_id"
ON CONFLICT DO NOTHING;

DELETE FROM "tags" t
USING "tag_canonical" c, "tag_keepers" k
WHERE t."tag_id" = c."tag_id"
  AND c."slug" = k."slug"
  AND c."tag_id" <> k."keeper_id";

DROP INDEX IF EXISTS "tags_name_key";

UPDATE "tags" t
SET
  "slug" = c."slug",
  "display_name" = c."display_name",
  "name" = c."slug"
FROM "tag_canonical" c
WHERE t."tag_id" = c."tag_id";

CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");
ALTER TABLE "tags" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "tags" ALTER COLUMN "display_name" SET NOT NULL;
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");

DROP TABLE IF EXISTS "tag_keepers";
DROP TABLE IF EXISTS "tag_canonical";
