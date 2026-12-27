const { test, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers');
const { createSessionToken } = require('../utils/session');
const prisma = require('../db');
const notificationService = require('../services/notificationService');
const adminService = require('../services/adminService');
const tagService = require('../services/tagService');
const projectService = require('../services/projectService');
const vacancyService = require('../services/vacancyService');
const {
  assertProjectReadable,
  assertVacancyReadable,
  assertVacancyManageable,
} = require('../utils/authorization');
const {
  normalizeRole,
  validateProfileSetupBody,
  validateAdminRoleUpdateBody,
  validateNotificationListQuery,
} = require('../utils/validators');
const { createAdministrator, parseCliArgs } = require('../scripts/createAdmin');
const app = require('../app');

const originalTransaction = prisma.$transaction;

afterEach(() => {
  prisma.$transaction = originalTransaction;
});

after(() => {
  prisma.$transaction = originalTransaction;
});

function makeNotificationStore(initial = []) {
  const store = initial.map((item) => ({ ...item }));
  let nextId = store.reduce((max, item) => Math.max(max, item.notification_id || 0), 0) + 1;

  function matchesWhere(row, where = {}) {
    if (where.user_id !== undefined && row.user_id !== where.user_id) {
      return false;
    }

    if (where.notification_id !== undefined && row.notification_id !== where.notification_id) {
      return false;
    }

    if (where.read_at === null && row.read_at !== null) {
      return false;
    }

    if (where.read_at && where.read_at.not !== undefined) {
      const notNull = row.read_at !== null;
      const expectedNotNull = where.read_at.not === null;
      if (notNull !== expectedNotNull) {
        return false;
      }
    }

    return true;
  }

  prisma.notification = {
    findUnique: async ({ where }) => {
      const key = where?.user_id_dedupe_key;
      return store.find((row) => row.user_id === key.user_id && row.dedupe_key === key.dedupe_key) || null;
    },
    create: async ({ data }) => {
      if (store.some((row) => row.user_id === data.user_id && row.dedupe_key === data.dedupe_key)) {
        const error = new Error('Unique constraint failed');
        error.code = 'P2002';
        throw error;
      }
      const row = {
        notification_id: nextId,
        read_at: null,
        created_at: new Date(),
        ...data,
      };
      nextId += 1;
      store.push(row);
      return row;
    },
    findFirst: async ({ where }) => store.find((row) => matchesWhere(row, where)) || null,
    findMany: async ({ where, skip = 0, take = 20 }) => (
      store
        .filter((row) => matchesWhere(row, where))
        .sort((left, right) => right.created_at - left.created_at || right.notification_id - left.notification_id)
        .slice(skip, skip + take)
    ),
    count: async ({ where }) => store.filter((row) => matchesWhere(row, where)).length,
    update: async ({ where, data }) => {
      const row = store.find((item) => item.notification_id === where.notification_id);
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({ where, data }) => {
      const matched = store.filter((row) => matchesWhere(row, where));
      matched.forEach((row) => Object.assign(row, data));
      return { count: matched.length };
    },
    deleteMany: async ({ where }) => {
      const before = store.length;
      for (let index = store.length - 1; index >= 0; index -= 1) {
        if (matchesWhere(store[index], where)) {
          store.splice(index, 1);
        }
      }
      return { count: before - store.length };
    },
  };

  return store;
}

function candidateUser(overrides = {}) {
  return {
    user_id: 1,
    name: 'Candidate One',
    email: 'candidate@example.test',
    password_hash: 'salt:hash',
    role: 'CANDIDATE',
    is_active: true,
    email_verified: true,
    onboarding_completed: true,
    created_at: new Date('2026-12-01T10:00:00Z'),
    updated_at: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  };
}

test('notifications are created idempotently, including concurrent duplicate attempts', async () => {
  const store = makeNotificationStore();
  const payload = {
    userId: 10,
    type: 'application_submitted',
    title: 'New application',
    message: 'Candidate applied',
    dedupeKey: 'application:5:submitted',
  };

  const first = await notificationService.createNotification(prisma, payload);
  const second = await notificationService.createNotification(prisma, payload);
  assert.equal(store.length, 1);
  assert.equal(first.notification_id, second.notification_id);

  const concurrentStore = makeNotificationStore();
  const payload2 = {
    userId: 11,
    type: 'application_submitted',
    title: 'New application',
    message: 'Candidate applied',
    dedupeKey: 'application:6:submitted',
  };
  const results = await Promise.all([
    notificationService.createNotification(prisma, payload2),
    notificationService.createNotification(prisma, payload2),
  ]);
  assert.equal(concurrentStore.length, 1);
  assert.equal(results[0].notification_id, results[1].notification_id);
});

test('notification list, unread count, mark read and delete enforce ownership and filters', async () => {
  const now = new Date();
  const store = makeNotificationStore([
    {
      notification_id: 1,
      user_id: 1,
      type: 'application_accepted',
      title: 'Accepted',
      message: 'Accepted',
      link: '/applications',
      data: null,
      dedupe_key: 'a',
      read_at: null,
      created_at: now,
    },
    {
      notification_id: 2,
      user_id: 1,
      type: 'interview_assigned',
      title: 'Assigned',
      message: 'Assigned',
      link: '/applications',
      data: null,
      dedupe_key: 'b',
      read_at: now,
      created_at: now,
    },
    {
      notification_id: 3,
      user_id: 2,
      type: 'application_rejected',
      title: 'Rejected',
      message: 'Rejected',
      link: '/applications',
      data: null,
      dedupe_key: 'c',
      read_at: null,
      created_at: now,
    },
  ]);

  const unread = await notificationService.listNotifications(1, {
    status: 'unread',
    limit: 10,
    offset: 0,
  });
  assert.equal(unread.items.length, 1);
  assert.equal(unread.items[0].notification_id, 1);
  assert.equal(unread.unreadCount, 1);
  assert.equal(unread.pagination.total, 1);

  const readList = await notificationService.listNotifications(1, { status: 'read' });
  assert.equal(readList.items.length, 1);
  assert.equal(readList.items[0].notification_id, 2);
  assert.equal(readList.items[0].read, true);

  const count = await notificationService.getUnreadCount(1);
  assert.equal(count.unreadCount, 1);

  await assert.rejects(
    () => notificationService.markNotificationRead(3, 1),
    (err) => err.statusCode === 404,
  );

  const marked = await notificationService.markNotificationRead(1, 1);
  assert.equal(marked.read, true);
  assert.ok(marked.read_at);

  const markAll = await notificationService.markAllNotificationsRead(1);
  assert.equal(markAll.unreadCount, 0);
  assert.equal(store.find((item) => item.notification_id === 1).read_at !== null, true);

  await assert.rejects(
    () => notificationService.deleteNotification(3, 1),
    (err) => err.statusCode === 404,
  );
  const deleted = await notificationService.deleteNotification(2, 1);
  assert.equal(deleted.deleted, true);
  assert.equal(store.some((item) => item.notification_id === 2), false);
});

test('application, interview and team events create notifications for the right recipients without duplicates', async () => {
  const store = makeNotificationStore();
  const owner = { user_id: 100, name: 'Owner', role: 'PROJECT_MANAGER' };
  const candidate = { user_id: 200, name: 'Candidate', role: 'CANDIDATE' };
  const interviewer = { user_id: 300, name: 'Interviewer', role: 'INTERVIEWER' };
  const vacancy = {
    vacancy_id: 7,
    title: 'Backend',
    project: { project_id: 9, name: 'Core', owner },
  };
  const application = {
    application_id: 5,
    user_id: candidate.user_id,
    vacancy_id: vacancy.vacancy_id,
    user: candidate,
    vacancy,
  };

  await notificationService.notifyApplicationSubmitted(prisma, {
    application,
    vacancy,
    candidate,
  });
  await notificationService.notifyApplicationSubmitted(prisma, {
    application,
    vacancy,
    candidate,
  });
  const submitted = store.filter((item) => item.type === 'application_submitted');
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].user_id, owner.user_id);
  assert.equal(submitted[0].data.application_id, 5);

  await notificationService.notifyApplicationDecision(prisma, {
    application: { ...application, interviews: [] },
    vacancy,
    candidate,
    status: 'ACCEPTED',
  });
  await notificationService.notifyApplicationDecision(prisma, {
    application: { ...application, interviews: [] },
    vacancy,
    candidate,
    status: 'REJECTED',
  });
  assert.equal(store.filter((item) => item.type === 'application_accepted' && item.user_id === 200).length, 1);
  assert.equal(store.filter((item) => item.type === 'application_rejected' && item.user_id === 200).length, 1);

  await notificationService.notifyApplicationWithdrawn(prisma, {
    application,
    vacancy,
    candidate,
  });
  await notificationService.notifyApplicationWithdrawn(prisma, {
    application,
    vacancy,
    candidate,
  });
  assert.equal(store.filter((item) => item.type === 'application_withdrawn').length, 1);

  const interview = {
    interview_id: 11,
    application_id: application.application_id,
    round_number: 1,
    date: new Date('2026-12-28T12:00:00Z'),
    application: { ...application, user: candidate, vacancy },
    interviewer,
  };

  await notificationService.notifyInterviewAssigned(prisma, {
    interview,
    application,
    vacancy,
  });
  assert.equal(store.filter((item) => item.type === 'interview_assigned' && item.user_id === 200).length, 1);

  const firstSchedule = {
    ...interview,
    date: new Date('2026-12-27T12:00:00Z'),
  };
  await notificationService.notifyInterviewScheduled(prisma, {
    interview: firstSchedule,
    application,
    vacancy,
    previousStatus: 'ASSIGNED',
    previousDate: null,
  });
  await notificationService.notifyInterviewScheduled(prisma, {
    interview,
    application,
    vacancy,
    previousStatus: 'SCHEDULED',
    previousDate: firstSchedule.date,
  });
  await notificationService.notifyInterviewScheduled(prisma, {
    interview,
    application,
    vacancy,
    previousStatus: 'SCHEDULED',
    previousDate: firstSchedule.date,
  });
  assert.equal(store.filter((item) => item.type === 'interview_scheduled').length, 2);
  assert.equal(store.filter((item) => item.type === 'interview_rescheduled').length, 2);

  await notificationService.notifyInterviewCanceled(prisma, {
    interview,
    application,
    vacancy,
  });
  await notificationService.notifyInterviewCanceled(prisma, {
    interview,
    application,
    vacancy,
  });
  assert.equal(store.filter((item) => item.type === 'interview_canceled').length, 2);

  const result = {
    result_id: 21,
    score: 8,
    recommendation: 'RECOMMENDED',
    interview: { ...interview, application: { ...application, user: candidate, vacancy } },
  };
  await notificationService.notifyInterviewResult(prisma, { result, updated: false });
  assert.equal(store.filter((item) => item.type === 'interview_result_published' && item.user_id === 200).length, 1);
  await notificationService.notifyInterviewResult(prisma, {
    result: { ...result, score: 9 },
    updated: true,
  });
  assert.equal(store.filter((item) => item.type === 'interview_result_updated' && item.user_id === 200).length, 1);

  await notificationService.notifyProjectMemberAdded(prisma, {
    memberId: 50,
    memberUserId: candidate.user_id,
    project: { project_id: 9, name: 'Core' },
    roleInProject: 'Developer',
  });
  await notificationService.notifyProjectMemberAdded(prisma, {
    memberId: 50,
    memberUserId: candidate.user_id,
    project: { project_id: 9, name: 'Core' },
    roleInProject: 'Developer',
  });
  assert.equal(store.filter((item) => item.type === 'project_member_added').length, 1);
  await notificationService.notifyProjectMemberRemoved(prisma, {
    memberId: 50,
    memberUserId: candidate.user_id,
    project: { project_id: 9, name: 'Core' },
    roleInProject: 'Developer',
  });
  assert.equal(store.filter((item) => item.type === 'project_member_removed').length, 1);
});

test('admin overview counts users, moderation-independent content and activity', async () => {
  const counts = [];
  prisma.user = {
    count: async ({ where }) => {
      counts.push(['user', where]);
      if (where.is_active === true) return 8;
      if (where.is_active === false) return 2;
      return 10;
    },
  };
  prisma.project = { count: async () => 4 };
  prisma.vacancy = { count: async () => 6 };
  prisma.application = { count: async () => 12 };
  prisma.interview = { count: async () => 9 };

  const overview = await adminService.getOverview();
  assert.deepEqual(overview, {
    total_users: 10,
    active_users: 8,
    blocked_users: 2,
    projects: 4,
    vacancies: 6,
    applications: 12,
    interviews: 9,
  });
});

test('admin user list applies search, role, status and pagination and never leaks secrets', async () => {
  let captured;
  prisma.user = {
    findMany: async (query) => {
      captured = query;
      return [
        candidateUser({ user_id: 4, name: 'Alice', role: 'ADMIN', is_active: false, blocked_at: new Date() }),
      ];
    },
    count: async () => 1,
  };

  const result = await adminService.listUsers({
    q: 'alice',
    role: 'ADMIN',
    status: 'blocked',
    sort: 'name_asc',
    limit: 5,
    offset: 0,
  });

  assert.equal(captured.where.role, 'ADMIN');
  assert.equal(captured.where.is_active, false);
  assert.equal(captured.where.OR[0].name.contains, 'alice');
  assert.equal(captured.take, 5);
  assert.equal(result.pagination.total, 1);
  assert.equal(result.items[0].role, 'admin');
  assert.equal(result.items[0].is_active, false);
  const serialized = JSON.stringify(result.items);
  assert.equal(serialized.includes('password_hash'), false);
  assert.equal(serialized.includes('pending_email'), false);
  assert.equal(serialized.includes('salt:hash'), false);
});

test('admin user details expose an activity summary without credentials', async () => {
  prisma.user = {
    findUnique: async () => candidateUser({ user_id: 5, role: 'PROJECT_MANAGER' }),
  };
  prisma.application = { count: async () => 3 };
  prisma.interview = { count: async () => 2 };
  prisma.project = { count: async () => 1 };
  prisma.projectMember = { count: async () => 4 };
  prisma.notification = { count: async () => 7 };
  prisma.adminActionLog = { count: async () => 0 };

  const result = await adminService.getUser(5);
  assert.equal(result.user.user_id, 5);
  assert.deepEqual(result.activity, {
    applications_count: 3,
    interviews_count: 2,
    owned_projects_count: 1,
    project_memberships_count: 4,
    notifications_count: 7,
    admin_actions_count: 0,
  });
  assert.equal(JSON.stringify(result).includes('password_hash'), false);
  assert.equal(JSON.stringify(result).includes('salt:hash'), false);
});

test('blocking and unblocking updates access state, audits once and protects last admin', async () => {
  prisma.$transaction = async (callback) => callback(prisma);
  let target = candidateUser({ user_id: 8, role: 'CANDIDATE', is_active: true });
  let updateCalls = 0;
  const logs = [];
  let otherAdmins = 1;

  prisma.user = {
    findUnique: async ({ where }) => (
      target.user_id === where.user_id ? target : null
    ),
    update: async ({ data }) => {
      updateCalls += 1;
      target = { ...target, ...data };
      return target;
    },
    count: async () => otherAdmins,
  };
  prisma.adminActionLog = {
    create: async ({ data }) => {
      logs.push(data);
      return { action_id: logs.length, ...data };
    },
  };

  const admin = { user_id: 1, role: 'ADMIN', name: 'Admin' };
  const blocked = await adminService.updateUserStatus(admin, 8, false, 'spam');
  assert.equal(blocked.is_active, false);
  assert.equal(blocked.blocked_reason, 'spam');
  assert.ok(blocked.blocked_at);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, 'user_blocked');
  assert.equal(logs[0].admin_user_id, 1);
  assert.equal(logs[0].metadata.reason, 'spam');

  await adminService.updateUserStatus(admin, 8, false, 'spam');
  assert.equal(logs.length, 1);
  assert.equal(updateCalls, 1);

  const unblocked = await adminService.updateUserStatus(admin, 8, true);
  assert.equal(unblocked.is_active, true);
  assert.equal(unblocked.blocked_at, null);
  assert.equal(unblocked.blocked_reason, null);
  assert.equal(logs.length, 2);
  assert.equal(logs[1].action, 'user_unblocked');

  target = candidateUser({ user_id: 1, role: 'ADMIN', is_active: true });
  await assert.rejects(
    () => adminService.updateUserStatus(admin, 1, false, 'self'),
    (err) => err.statusCode === 400,
  );

  target = candidateUser({ user_id: 2, role: 'ADMIN', is_active: true });
  otherAdmins = 0;
  await assert.rejects(
    () => adminService.updateUserStatus(admin, 2, false, 'last'),
    (err) => err.statusCode === 409 && /last active administrator/i.test(err.message),
  );

  otherAdmins = 1;
  const blockedAdmin = await adminService.updateUserStatus(admin, 2, false, 'maintenance');
  assert.equal(blockedAdmin.is_active, false);
});

test('role management protects the last active administrator and audits changes', async () => {
  prisma.$transaction = async (callback) => callback(prisma);
  let target = candidateUser({ user_id: 1, role: 'ADMIN', is_active: true });
  const logs = [];
  let otherAdmins = 0;
  let updateCalls = 0;

  prisma.user = {
    findUnique: async ({ where }) => (
      target.user_id === where.user_id ? target : null
    ),
    update: async ({ data }) => {
      updateCalls += 1;
      target = { ...target, ...data };
      return target;
    },
    count: async () => otherAdmins,
  };
  prisma.adminActionLog = {
    create: async ({ data }) => {
      logs.push(data);
      return data;
    },
  };

  const admin = { user_id: 1, role: 'ADMIN' };
  await assert.rejects(
    () => adminService.updateUserRole(admin, 1, 'CANDIDATE'),
    (err) => err.statusCode === 409 && /last active administrator/i.test(err.message),
  );
  assert.equal(updateCalls, 0);

  otherAdmins = 1;
  const demoted = await adminService.updateUserRole(admin, 1, 'CANDIDATE');
  assert.equal(demoted.role, 'candidate');
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, 'user_role_changed');
  assert.deepEqual(logs[0].metadata, { from_role: 'admin', to_role: 'candidate' });

  target = candidateUser({ user_id: 9, role: 'CANDIDATE' });
  otherAdmins = 1;
  const promoted = await adminService.updateUserRole(admin, 9, 'ADMIN');
  assert.equal(promoted.role, 'admin');
  assert.equal(logs[1].action, 'user_role_changed');
  assert.deepEqual(logs[1].metadata, { from_role: 'candidate', to_role: 'admin' });
});

test('content moderation hides and restores projects and vacancies with audit records, preserving data', async () => {
  prisma.$transaction = async (callback) => callback(prisma);
  const logs = [];
  let projectState = {
    project_id: 30,
    name: 'Project',
    description: 'Description',
    owner_id: 5,
    owner: candidateUser({ user_id: 5, role: 'PROJECT_MANAGER' }),
    tags: [],
    vacancies: [],
    moderation_status: 'VISIBLE',
    moderation_reason: null,
    moderated_at: null,
    moderated_by_id: null,
    moderatedBy: null,
    _count: { vacancies: 2 },
    created_at: new Date(),
    updated_at: new Date(),
  };
  let projectUpdates = 0;

  prisma.project = {
    findUnique: async () => projectState,
    update: async ({ data }) => {
      projectUpdates += 1;
      projectState = { ...projectState, ...data };
      return projectState;
    },
  };
  prisma.adminActionLog = {
    create: async ({ data }) => {
      logs.push(data);
      return data;
    },
  };

  const admin = { user_id: 1, role: 'ADMIN' };
  const hidden = await adminService.moderateProject(admin, 30, 'HIDDEN', 'abuse');
  assert.equal(hidden.moderation_status, 'hidden');
  assert.equal(hidden.moderation_reason, 'abuse');
  assert.equal(projectState.moderation_status, 'HIDDEN');
  assert.equal(projectState.moderated_by_id, 1);
  assert.ok(projectState.moderated_at instanceof Date);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, 'project_hidden');
  assert.equal(logs[0].entity_type, 'project');
  assert.equal(logs[0].entity_id, 30);
  assert.equal(logs[0].metadata.reason, 'abuse');

  await adminService.moderateProject(admin, 30, 'HIDDEN', 'abuse');
  assert.equal(projectUpdates, 1);
  assert.equal(logs.length, 1);

  const restored = await adminService.moderateProject(admin, 30, 'VISIBLE');
  assert.equal(restored.moderation_status, 'visible');
  assert.equal(restored.moderation_reason, null);
  assert.equal(logs.length, 2);
  assert.equal(logs[1].action, 'project_restored');

  assert.throws(
    () => assertProjectReadable({ owner_id: 5, moderation_status: 'HIDDEN' }, { user_id: 2, role: 'CANDIDATE' }),
    (err) => err.statusCode === 404,
  );
  assert.throws(
    () => assertVacancyReadable(
      { moderation_status: 'VISIBLE', project: { owner_id: 5, moderation_status: 'VISIBLE' } },
      { user_id: 2, role: 'INTERVIEWER' },
    ),
    (err) => err.statusCode === 403,
  );
  assert.throws(
    () => assertVacancyReadable(
      { moderation_status: 'HIDDEN', project: { owner_id: 5, moderation_status: 'VISIBLE' } },
      { user_id: 5, role: 'PROJECT_MANAGER' },
    ),
    (err) => err.statusCode === 404,
  );
  assert.throws(
    () => assertVacancyManageable(
      { moderation_status: 'VISIBLE', project: { owner_id: 5, moderation_status: 'HIDDEN' } },
      { user_id: 5, role: 'PROJECT_MANAGER' },
    ),
    (err) => err.statusCode === 404,
  );

  let vacancyState = {
    vacancy_id: 40,
    title: 'Role',
    project_id: 30,
    status: 'OPEN',
    project: { project_id: 30, name: 'Project', owner: candidateUser({ user_id: 5, role: 'PROJECT_MANAGER' }) },
    tags: [],
    moderation_status: 'VISIBLE',
    moderation_reason: null,
    moderated_by_id: null,
    moderatedBy: null,
    _count: { applications: 3 },
    created_at: new Date(),
    updated_at: new Date(),
  };
  prisma.vacancy = {
    findUnique: async () => vacancyState,
    update: async ({ data }) => {
      vacancyState = { ...vacancyState, ...data };
      return vacancyState;
    },
  };

  const hiddenVacancy = await adminService.moderateVacancy(admin, 40, 'HIDDEN', 'spam');
  assert.equal(hiddenVacancy.moderation_status, 'hidden');
  assert.equal(hiddenVacancy.applications_count, 3);
  assert.equal(logs.length, 3);
  assert.equal(logs[2].action, 'vacancy_hidden');
  const restoredVacancy = await adminService.moderateVacancy(admin, 40, 'VISIBLE');
  assert.equal(restoredVacancy.moderation_status, 'visible');
  assert.equal(logs.length, 4);
  assert.equal(logs[3].action, 'vacancy_restored');
});

test('public project and vacancy listings filter hidden moderation content', async () => {
  let projectWhere;
  let vacancyWhere;
  prisma.project = {
    findMany: async ({ where }) => {
      projectWhere = where;
      return [];
    },
    count: async () => 0,
  };
  prisma.vacancy = {
    findMany: async ({ where }) => {
      vacancyWhere = where;
      return [];
    },
    count: async () => 0,
  };

  await projectService.getProjects({ user_id: 1, role: 'CANDIDATE' }, { limit: 10, offset: 0 });
  assert.equal(projectWhere.moderation_status, 'VISIBLE');

  await vacancyService.searchVacancies({ limit: 10, offset: 0 }, { user_id: 1, role: 'CANDIDATE' });
  assert.equal(vacancyWhere.moderation_status, 'VISIBLE');
  assert.equal(vacancyWhere.project.moderation_status, 'VISIBLE');
  assert.equal(vacancyWhere.status, 'OPEN');
});

test('admin tag management prevents duplicates, keeps slugs stable and preserves existing links', async () => {
  prisma.$transaction = async (callback) => callback(prisma);
  const logs = [];
  let tag = {
    tag_id: 55,
    name: 'node.js',
    slug: 'node.js',
    display_name: 'Node.js',
    is_active: true,
    created_at: new Date(),
    _count: { projectTags: 2, vacancies: 1 },
  };
  let findFirstResult = null;
  let updateData = null;
  let deleteCalled = false;

  prisma.tag = {
    findFirst: async () => findFirstResult,
    findUnique: async () => tag,
    create: async ({ data }) => {
      tag = { tag_id: 56, created_at: new Date(), _count: { projectTags: 0, vacancies: 0 }, ...data };
      return tag;
    },
    update: async ({ data }) => {
      updateData = data;
      tag = { ...tag, ...data };
      return tag;
    },
    findMany: async ({ where }) => {
      assert.equal(where.is_active, true);
      return [tag];
    },
  };
  prisma.projectTag = {
    deleteMany: async () => {
      deleteCalled = true;
      return { count: 0 };
    },
  };
  prisma.adminActionLog = {
    create: async ({ data }) => {
      logs.push(data);
      return data;
    },
  };

  const admin = { user_id: 1, role: 'ADMIN' };
  const created = await adminService.createTag(admin, {
    slug: 'react',
    display_name: 'React',
  });
  assert.equal(created.slug, 'react');
  assert.equal(created.display_name, 'React');
  assert.equal(created.is_active, true);
  assert.equal(logs[0].action, 'tag_created');

  findFirstResult = { tag_id: 99, slug: 'react', name: 'react' };
  await assert.rejects(
    () => adminService.createTag(admin, { slug: 'react', display_name: 'React' }),
    (err) => err.statusCode === 409,
  );
  findFirstResult = null;

  tag = {
    tag_id: 55,
    name: 'node.js',
    slug: 'node.js',
    display_name: 'Node.js',
    is_active: true,
    created_at: new Date(),
    _count: { projectTags: 2, vacancies: 1 },
  };
  const updated = await adminService.updateTag(admin, 55, {
    display_name: 'NodeJS',
    is_active: false,
  });
  assert.equal(updated.display_name, 'NodeJS');
  assert.equal(updated.slug, 'node.js');
  assert.equal(updated.name, 'node.js');
  assert.equal(updated.is_active, false);
  assert.deepEqual(updateData, { display_name: 'NodeJS', is_active: false });
  assert.equal(deleteCalled, false);
  assert.equal(logs[1].action, 'tag_updated');
  assert.equal(logs[1].metadata.previous_display_name, 'Node.js');
  assert.equal(logs[1].metadata.previous_is_active, true);

  findFirstResult = { tag_id: 77, slug: 'other', display_name: 'Other' };
  await assert.rejects(
    () => adminService.updateTag(admin, 55, { display_name: 'Other' }),
    (err) => err.statusCode === 409,
  );

  findFirstResult = null;
  const availability = await adminService.setTagAvailability(admin, 55, true);
  assert.equal(availability.is_active, true);
  assert.equal(logs[2].action, 'tag_availability_changed');

  const publicTags = await tagService.listTags();
  assert.equal(publicTags.length, 1);
  assert.equal(publicTags[0].label, tag.display_name);
});

test('inactive tags cannot be newly attached but existing links can be preserved', async () => {
  prisma.tag = {
    createMany: async () => ({ count: 0 }),
    findMany: async () => ([
      {
        tag_id: 1,
        name: 'legacy',
        slug: 'legacy',
        display_name: 'Legacy',
        is_active: false,
      },
    ]),
  };

  await assert.rejects(
    () => tagService.resolveTags(['Legacy']),
    (err) => err.statusCode === 400,
  );

  const allowed = await tagService.resolveTags(['Legacy'], {
    allowInactiveSlugs: new Set(['legacy']),
  });
  assert.equal(allowed.length, 1);
  assert.equal(allowed[0].slug, 'legacy');
});

test('registration and profile setup cannot grant admin while admin role updates only accept valid roles', () => {
  assert.equal(normalizeRole('ADMIN'), undefined);
  assert.equal(normalizeRole('admin'), undefined);

  const setup = validateProfileSetupBody({
    name: 'Attacker',
    email: 'attacker@example.test',
    role: 'ADMIN',
  });
  assert.ok(setup.errors.some((error) => /role must be/i.test(error)));

  const roleUpdate = validateAdminRoleUpdateBody({ role: 'admin' });
  assert.deepEqual(roleUpdate.errors, []);
  assert.equal(roleUpdate.value.role, 'ADMIN');

  assert.ok(validateAdminRoleUpdateBody({ role: 'superuser' }).errors.length > 0);
  assert.equal(validateNotificationListQuery({ status: 'unread', limit: '5', offset: '2' }).errors.length, 0);
  assert.ok(validateNotificationListQuery({ status: 'wat' }).errors.length > 0);
});

test('create-admin CLI hashes passwords, requires explicit input, promotes only with flag and never logs secrets', async () => {
  const args = parseCliArgs([
    '--email', 'root@example.test',
    '--name', 'Root Admin',
    '--password', 'password123',
  ]);
  assert.equal(args.email, 'root@example.test');
  assert.equal(args.name, 'Root Admin');
  assert.equal(args.password, 'password123');
  assert.equal(args.promote, false);

  let createdData;
  const client = {
    user: {
      findFirst: async () => null,
      create: async ({ data }) => {
        createdData = data;
        return { user_id: 1, ...data };
      },
    },
  };
  const result = await createAdministrator(
    { email: 'Root@Example.Test', name: 'Root Admin', password: 'password123' },
    { prisma: client, hashPassword: async (value) => `hashed:${value}` },
  );
  assert.equal(result.created, true);
  assert.equal(createdData.email, 'root@example.test');
  assert.equal(createdData.password_hash, 'hashed:password123');
  assert.equal(createdData.role, 'ADMIN');
  assert.equal(createdData.email_verified, true);
  assert.equal(createdData.onboarding_completed, true);
  assert.equal(JSON.stringify(result).includes('password123'), false);

  await assert.rejects(
    () => createAdministrator(
      { email: 'weak@example.test', name: 'Weak', password: 'short' },
      { prisma: client, hashPassword: async () => 'x' },
    ),
    (err) => /Invalid administrator input/.test(err.message),
  );

  let updatedData;
  const promoteClient = {
    user: {
      findFirst: async () => ({ user_id: 9, email: 'old@example.test', role: 'CANDIDATE', is_active: true }),
      update: async ({ data }) => {
        updatedData = data;
        return { user_id: 9, email: 'old@example.test', name: 'Old', ...data };
      },
      create: async () => {
        throw new Error('should not create');
      },
    },
  };
  await assert.rejects(
    () => createAdministrator(
      { email: 'old@example.test' },
      { prisma: promoteClient },
    ),
    (err) => err.code === 'USER_EXISTS',
  );
  const promoted = await createAdministrator(
    { email: 'old@example.test' },
    { prisma: promoteClient, promote: true },
  );
  assert.equal(promoted.promoted, true);
  assert.equal(updatedData.role, 'ADMIN');
  assert.equal(updatedData.is_active, true);
});

test('admin APIs enforce authentication, admin role and blocked-user rejection over HTTP', async () => {
  const users = {
    candidate: candidateUser({ user_id: 101, role: 'CANDIDATE', email: 'c1@example.test' }),
    admin: candidateUser({ user_id: 102, role: 'ADMIN', email: 'admin@example.test' }),
    blocked: candidateUser({ user_id: 103, role: 'CANDIDATE', email: 'blocked@example.test', is_active: false }),
  };

  prisma.$transaction = originalTransaction;
  prisma.user = {
    findUnique: async ({ where }) => (
      Object.values(users).find((user) => user.user_id === where.user_id) || null
    ),
    count: async ({ where }) => {
      if (where?.is_active === true) return 2;
      if (where?.is_active === false) return 1;
      return 3;
    },
  };
  prisma.project = { count: async () => 4 };
  prisma.vacancy = { count: async () => 5 };
  prisma.application = { count: async () => 6 };
  prisma.interview = { count: async () => 7 };

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const unauth = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauth.status, 401);

    const candidateToken = createSessionToken(users.candidate);
    const candidateRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: `auth_token=${candidateToken}` },
    });
    assert.equal(candidateRes.status, 403);

    const adminToken = createSessionToken(users.admin);
    const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: `auth_token=${adminToken}` },
    });
    const adminBody = await adminRes.json();
    assert.equal(adminRes.status, 200);
    assert.equal(adminBody.overview.total_users, 3);
    assert.equal(adminBody.overview.projects, 4);
    assert.equal(JSON.stringify(adminBody).includes('password_hash'), false);

    const blockedToken = createSessionToken(users.blocked);
    const blockedRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `auth_token=${blockedToken}` },
    });
    assert.equal(blockedRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
