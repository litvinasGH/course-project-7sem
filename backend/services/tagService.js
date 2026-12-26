const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatTag } = require('../utils/formatters');
const {
  collectTagInput,
  normalizeTagSlug,
} = require('../utils/tags');

function normalizeTagName(name) {
  return normalizeTagSlug(name);
}

async function listTags() {
  const tags = await prisma.tag.findMany({
    orderBy: { display_name: 'asc' },
  });

  return tags.map(formatTag);
}

async function resolveTags(tagInput) {
  const { tags, errors } = collectTagInput(tagInput);

  if (errors.length) {
    throw new AppError('Validation failed', 400, errors);
  }

  if (!tags.length) {
    return [];
  }

  const slugs = tags.map((tag) => tag.slug);

  await prisma.tag.createMany({
    data: tags.map((tag) => ({
      name: tag.slug,
      slug: tag.slug,
      display_name: tag.displayName,
    })),
    skipDuplicates: true,
  });

  const stored = await prisma.tag.findMany({
    where: {
      slug: { in: slugs },
    },
  });
  const bySlug = new Map(stored.map((tag) => [tag.slug, tag]));

  return slugs.map((slug) => bySlug.get(slug)).filter(Boolean);
}

async function syncVacancyTags(vacancyId, tagInput) {
  if (tagInput === undefined) {
    return;
  }

  const tags = await resolveTags(tagInput);

  await prisma.vacancyTag.deleteMany({
    where: { vacancy_id: vacancyId },
  });

  if (!tags.length) {
    return;
  }

  await prisma.vacancyTag.createMany({
    data: tags.map((tag) => ({
      vacancy_id: vacancyId,
      tag_id: tag.tag_id,
    })),
    skipDuplicates: true,
  });
}

async function syncProjectTags(projectId, tagInput) {
  if (tagInput === undefined) {
    return;
  }

  const tags = await resolveTags(tagInput);

  await prisma.projectTag.deleteMany({
    where: { project_id: projectId },
  });

  if (!tags.length) {
    return;
  }

  await prisma.projectTag.createMany({
    data: tags.map((tag) => ({
      project_id: projectId,
      tag_id: tag.tag_id,
    })),
    skipDuplicates: true,
  });
}

module.exports = {
  normalizeTagName,
  formatTag,
  listTags,
  resolveTags,
  syncVacancyTags,
  syncProjectTags,
};
