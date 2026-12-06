const prisma = require('../db');
const { formatUser } = require('../utils/formatters');

const ROLE_ALIASES = {
  candidate: 'CANDIDATE',
  interviewer: 'INTERVIEWER',
  project_manager: 'PROJECT_MANAGER',
};

function normalizeSearchRole(role) {
  if (!role) {
    return undefined;
  }

  const value = String(role).trim();
  const upper = value.toUpperCase();

  if (['CANDIDATE', 'INTERVIEWER', 'PROJECT_MANAGER'].includes(upper)) {
    return upper;
  }

  return ROLE_ALIASES[value.toLowerCase()];
}

function buildSearchWhere(query, role) {
  const trimmed = String(query || '').trim();

  if (trimmed.length < 2) {
    return null;
  }

  const orConditions = [
    { name: { contains: trimmed, mode: 'insensitive' } },
    { email: { contains: trimmed, mode: 'insensitive' } },
  ];

  if (!trimmed.includes('@')) {
    orConditions.push({
      email: { startsWith: `${trimmed}@`, mode: 'insensitive' },
    });
  }

  const where = { OR: orConditions };

  if (role) {
    where.role = role;
  }

  return where;
}

async function searchUsers(query, options = {}) {
  const role = normalizeSearchRole(options.role);
  const limit = Math.min(Math.max(Number(options.limit) || 10, 1), 25);
  const where = buildSearchWhere(query, role);

  if (!where) {
    return [];
  }

  if (options.excludeUserId) {
    where.user_id = { not: Number(options.excludeUserId) };
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ name: 'asc' }, { email: 'asc' }],
    take: limit,
  });

  return users.map((user) => formatUser(user));
}

module.exports = {
  searchUsers,
};
