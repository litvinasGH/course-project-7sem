const prisma = require('../db');
const { parseTagList } = require('../utils/listQuery');

function normalizeTagName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9+#.-]/g, '')
    .replace(/^\.+/, '');
}

function formatTag(tag) {
  return {
    tag_id: tag.tag_id,
    name: tag.name,
    label: tag.name,
  };
}

async function listTags() {
  const tags = await prisma.tag.findMany({
    orderBy: { name: 'asc' },
  });

  return tags.map(formatTag);
}

async function resolveTags(tagNames) {
  const normalized = parseTagList(tagNames);

  if (!normalized.length) {
    return [];
  }

  const tags = await Promise.all(
    normalized.map((name) => prisma.tag.upsert({
      where: { name },
      create: { name },
      update: {},
    })),
  );

  return tags;
}

async function syncVacancyTags(vacancyId, tagNames) {
  if (tagNames === undefined) {
    return;
  }

  const tags = await resolveTags(tagNames);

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

async function syncProjectTags(projectId, tagNames) {
  if (tagNames === undefined) {
    return;
  }

  const tags = await resolveTags(tagNames);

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
