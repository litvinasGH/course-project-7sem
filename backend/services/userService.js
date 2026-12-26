const prisma = require('../db');
const { formatUserSummary } = require('../utils/formatters');
const { parsePagination, buildPaginationMeta } = require('../utils/listQuery');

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
  const pagination = parsePagination({
    limit: options.limit,
    offset: options.offset,
  });
  const limit = pagination.limit;
  const offset = pagination.offset;
  const where = buildSearchWhere(query, role);

  if (!where) {
    return {
      items: [],
      pagination: buildPaginationMeta(0, limit, offset, 0),
    };
  }

  if (options.excludeUserId) {
    where.user_id = { not: Number(options.excludeUserId) };
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ name: 'asc' }, { user_id: 'asc' }],
      skip: offset,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: users.map(formatUserSummary),
    pagination: buildPaginationMeta(total, limit, offset, users.length),
  };
}

module.exports = {
  searchUsers,
};
