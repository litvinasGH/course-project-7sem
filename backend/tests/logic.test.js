const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { makePng, makeJpeg, makeWebp, uploadsDir } = require('./helpers');

const prisma = require('../db');
const { formatUser, formatPublicUser, formatProject, formatApplication, formatInterview, formatInterviewResult, formatPublicProfile, formatTag } = require('../utils/formatters');
const { parsePagination, parseListQuery, buildPrismaOrderBy, buildPaginationMeta } = require('../utils/listQuery');
const { validateRegisterBody, validateResetPasswordBody, validateProfileBody, validatePasswordSetBody, validatePasswordChangeBody, validateListSearchQuery } = require('../utils/validators');
const { PASSWORD_MIN_LENGTH } = require('../utils/passwordPolicy');
const { normalizeTagSlug, normalizeTagDisplayName, collectTagInput } = require('../utils/tags');
const tagService = require('../services/tagService');
const { detectImageTypeFromBuffer, detectImageType, isValidPng, isValidJpeg, isValidWebp } = require('../utils/uploads');
const interviewResultService = require('../services/interviewResultService');
const ratingService = require('../services/ratingService');
const { createSessionToken } = require('../utils/session');

const createdAt = new Date('2026-12-26T10:00:00.000Z');

function makeUser(overrides = {}) {
  return {
    user_id: 1,
    name: 'Alice Private',
    email: 'alice@example.test',
    pending_email: null,
    password_hash: 'private-hash',
    role: 'CANDIDATE',
    avatar_url: '/uploads/avatars/alice.png',
    bio: 'Bio',
    github_username: 'alice',
    contact_phone: '+10000000000',
    contact_telegram: '@alice',
    contact_other: 'linkedin.com/in/alice',
    email_verified: true,
    onboarding_completed: true,
    created_at: createdAt,
    updated_at: createdAt,
    ...overrides,
  };
}

function makeTag(tag_id, name, slug, display_name) {
  return { tag_id, name, slug, display_name };
}

function makeProject() {
  const owner = makeUser({ user_id: 2, role: 'PROJECT_MANAGER' });
  const member = makeUser({ user_id: 3, role: 'CANDIDATE' });
  return {
    project_id: 500,
    name: 'Private Project',
    description: 'desc',
    cover_image_url: null,
    owner_id: owner.user_id,
    owner,
    tags: [{ tag: makeTag(1, 'node.js', 'node.js', 'Node.js') }],
    vacancies: [{ vacancy_id: 1 }, { vacancy_id: 2 }],
    created_at: createdAt,
    updated_at: createdAt,
    member,
  };
}

test('public formatters never expose email or private contacts; private formats keep them only for allowed payloads', () => {
  const user = makeUser();
  const pub = formatPublicUser(user);
  assert.equal(pub.email, undefined);
  assert.equal(pub.contacts, undefined);
  assert.equal(pub.contact_phone, undefined);
  assert.equal(JSON.stringify(pub).includes('alice@example.test'), false);
  assert.equal(JSON.stringify(pub).includes('+10000000000'), false);
  assert.equal(JSON.stringify(pub).includes('@alice'), false);

  const priv = formatUser(user);
  assert.equal(priv.email, 'alice@example.test');
  assert.equal(priv.contacts.phone, '+10000000000');
  assert.equal(priv.contacts.telegram, '@alice');
  assert.equal(priv.pending_email, null);

  const project = formatProject(makeProject());
  assert.equal(project.owner.email, undefined);
  assert.equal(project.owner.contacts, undefined);
  assert.equal(JSON.stringify(project).includes('alice@example.test'), false);
  assert.equal(project.open_vacancy_count, 2);

  const publicProfile = formatPublicProfile(user, {
    value: 8,
    average_score: 8,
    scale_max: 10,
    sample_size: 1,
    badges: [],
    statistics: {},
    history: [],
    projects: [],
  });
  assert.equal(publicProfile.user.email, undefined);
  assert.deepEqual(publicProfile.user.contact_summary, [
    { type: 'telegram', value: '@alice' },
    { type: 'phone', value: '+10000000000' },
    { type: 'other', value: 'linkedin.com/in/alice' },
  ]);

  const application = {
    application_id: 10,
    user_id: user.user_id,
    vacancy_id: 20,
    status: 'SUBMITTED',
    user,
    vacancy: {
      vacancy_id: 20,
      title: 'Role',
      status: 'OPEN',
      project_id: 500,
      project: makeProject(),
      tags: [],
      created_at: createdAt,
      updated_at: createdAt,
    },
    interviews: [],
    created_at: createdAt,
    updated_at: createdAt,
  };
  const publicApplication = formatApplication(application);
  assert.equal(publicApplication.candidate.email, undefined);
  assert.equal(publicApplication.candidate.contacts, undefined);
  assert.equal(JSON.stringify(publicApplication).includes('alice@example.test'), false);
  assert.equal(JSON.stringify(publicApplication).includes('+10000000000'), false);

  const privateApplication = formatApplication(application, { includeCandidatePrivate: true });
  assert.equal(privateApplication.candidate.email, 'alice@example.test');
  assert.equal(privateApplication.candidate.contacts.phone, '+10000000000');

  const interview = {
    interview_id: 30,
    application_id: 10,
    round_number: 1,
    interviewer_id: 4,
    date: createdAt,
    status: 'SCHEDULED',
    interviewer: makeUser({ user_id: 4, role: 'INTERVIEWER', email: 'interviewer@example.test' }),
    application: {
      application_id: 10,
      user_id: user.user_id,
      vacancy_id: 20,
      status: 'INTERVIEW_SCHEDULED',
      user,
      vacancy: application.vacancy,
    },
    created_at: createdAt,
    updated_at: createdAt,
  };
  const publicInterview = formatInterview(interview, { includeApplication: true });
  assert.equal(publicInterview.candidate_contacts, undefined);
  assert.equal(publicInterview.interviewer.email, undefined);
  assert.equal(publicInterview.application.candidate.email, undefined);
  assert.equal(JSON.stringify(publicInterview).includes('alice@example.test'), false);
  assert.equal(JSON.stringify(publicInterview).includes('interviewer@example.test'), false);

  const allowedInterview = formatInterview(interview, { includeContacts: true });
  assert.equal(allowedInterview.candidate_contacts.email, 'alice@example.test');
  assert.equal(allowedInterview.interviewer_contacts.email, 'interviewer@example.test');

  const result = {
    result_id: 40,
    interview_id: 30,
    score: 8,
    comment: 'good',
    recommendation: 'RECOMMENDED',
    created_at: createdAt,
    updated_at: createdAt,
    interview: { ...interview, status: 'COMPLETED', result: null },
  };
  const candidateResult = formatInterviewResult(result, { includeContacts: false });
  assert.equal(candidateResult.interview.candidate_contacts, undefined);
  assert.equal(JSON.stringify(candidateResult).includes('alice@example.test'), false);
  const staffResult = formatInterviewResult(result, { includeContacts: true });
  assert.equal(staffResult.interview.candidate_contacts.email, 'alice@example.test');
});

test('password policy is unified at minimum 8 characters across registration, reset, profile and password security endpoints', () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.ok(validateRegisterBody({ name: 'A', email: 'a@example.test', password: '1234567' }).errors.length > 0);
  assert.equal(validateRegisterBody({ name: 'A', email: 'a@example.test', password: '12345678' }).errors.length, 0);
  assert.ok(validateResetPasswordBody({ token: 't', password: '1234567' }).errors.length > 0);
  assert.equal(validateResetPasswordBody({ token: 't', password: '12345678' }).errors.length, 0);
  assert.ok(validateProfileBody({ name: 'A', email: 'a@example.test', new_password: '1234567', confirm_password: '1234567' }).errors.length > 0);
  assert.equal(validateProfileBody({ name: 'A', email: 'a@example.test', new_password: '12345678', confirm_password: '12345678' }).errors.length, 0);
  assert.ok(validatePasswordSetBody({ password: '1234567', confirm_password: '1234567' }).errors.length > 0);
  assert.equal(validatePasswordSetBody({ password: '12345678', confirm_password: '12345678' }).errors.length, 0);
  assert.ok(validatePasswordChangeBody({ current_password: 'oldpassword', new_password: '1234567' }).errors.length > 0);
  assert.equal(validatePasswordChangeBody({ current_password: 'oldpassword', new_password: '12345678' }).errors.length, 0);
});

test('pagination defaults, limits, invalid values, metadata and stable ordering', () => {
  assert.deepEqual(parsePagination({}), { errors: [], limit: 20, offset: 0 });
  assert.deepEqual(parsePagination({ limit: '100', offset: '40' }), { errors: [], limit: 100, offset: 40 });
  assert.deepEqual(parsePagination({ limit: '500' }), { errors: [], limit: 100, offset: 0 });
  assert.ok(parsePagination({ limit: '0' }).errors.length > 0);
  assert.ok(parsePagination({ limit: '-5' }).errors.length > 0);
  assert.ok(parsePagination({ limit: '1.5' }).errors.length > 0);
  assert.ok(parsePagination({ limit: 'abc' }).errors.length > 0);
  assert.ok(parsePagination({ offset: '-1' }).errors.length > 0);
  assert.ok(parsePagination({ offset: '2.2' }).errors.length > 0);
  assert.ok(parsePagination({ offset: 'Infinity' }).errors.length > 0);
  assert.ok(parseListQuery({ project_id: '0' }).projectIdInvalid);
  assert.ok(parseListQuery({ project_id: 'abc' }).projectIdInvalid);
  const validation = validateListSearchQuery({ sort: 'nope', offset: '-3' });
  assert.ok(validation.errors.some((error) => /sort/.test(error)));
  assert.ok(validation.errors.some((error) => /offset/.test(error)));

  assert.deepEqual(buildPaginationMeta(0, 20, 0, 0), { limit: 20, offset: 0, total: 0, hasMore: false });
  assert.deepEqual(buildPaginationMeta(45, 20, 0, 20), { limit: 20, offset: 0, total: 45, hasMore: true });
  assert.deepEqual(buildPaginationMeta(45, 20, 40, 5), { limit: 20, offset: 40, total: 45, hasMore: false });

  assert.deepEqual(
    buildPrismaOrderBy('newest', { name: 'name' }, 'project_id'),
    [{ created_at: 'desc' }, { project_id: 'desc' }],
  );
  assert.deepEqual(
    buildPrismaOrderBy('title_asc', { title: 'name' }, 'vacancy_id'),
    [{ name: 'asc' }, { vacancy_id: 'asc' }],
  );
  assert.deepEqual(
    buildPrismaOrderBy('newest', { created_at: 'created_at' }, 'created_at'),
    [{ created_at: 'desc' }],
  );
});

test('tag normalization handles special technology names, duplicates and garbage input', () => {
  assert.equal(normalizeTagSlug('C++'), 'c++');
  assert.equal(normalizeTagSlug('C#'), 'c#');
  assert.equal(normalizeTagSlug('.NET'), '.net');
  assert.equal(normalizeTagSlug('Node.js'), 'node.js');
  assert.equal(normalizeTagSlug('TypeScript'), 'typescript');
  assert.equal(normalizeTagSlug('  React   Native  '), 'react-native');
  assert.equal(normalizeTagSlug('!!!'), '');
  assert.equal(normalizeTagDisplayName('  C++  20  '), 'C++ 20');

  const collected = collectTagInput(['C++', ' c++ ', 'C#', 'Node.js', 'nodejs']);
  assert.equal(collected.errors.length, 0);
  assert.deepEqual(collected.tags, [
    { slug: 'c++', displayName: 'C++' },
    { slug: 'c#', displayName: 'C#' },
    { slug: 'node.js', displayName: 'Node.js' },
    { slug: 'nodejs', displayName: 'nodejs' },
  ]);

  assert.ok(collectTagInput(['!!!']).errors.length > 0);
  assert.ok(collectTagInput([`a${'b'.repeat(61)}`]).errors.length > 0);
  assert.ok(collectTagInput(['x'.repeat(121)]).errors.length > 0);
  assert.equal(collectTagInput('').tags.length, 0);
});

test('tag catalog stores slug and display label in DB and formatTag uses DB labels with neutral fallback', async () => {
  assert.deepEqual(formatTag(makeTag(1, 'c++', 'c++', 'C++')), {
    tag_id: 1,
    name: 'c++',
    slug: 'c++',
    label: 'C++',
    display_name: 'C++',
  });
  assert.equal(formatTag({ tag_id: 2, name: 'custom-tag', slug: 'custom-tag' }).label, 'custom-tag');

  let created = null;
  prisma.tag.createMany = async ({ data }) => {
    created = data;
    return { count: data.length };
  };
  prisma.tag.findMany = async ({ where }) => {
    return where.slug.in.map((slug, index) => ({
      tag_id: index + 1,
      name: slug,
      slug,
      display_name: slug === 'c++' ? 'C++' : 'Node.js',
    }));
  };

  const tags = await tagService.resolveTags(['C++', ' c++ ', 'Node.js']);
  assert.deepEqual(created, [
    { name: 'c++', slug: 'c++', display_name: 'C++' },
    { name: 'node.js', slug: 'node.js', display_name: 'Node.js' },
  ]);
  assert.equal(tags.length, 2);
  assert.equal(formatTag(tags[0]).label, 'C++');
  assert.equal(formatTag(tags[1]).label, 'Node.js');
});

test('upload detection validates real image magic bytes and rejects fake/corrupted files', () => {
  const png = makePng();
  const jpeg = makeJpeg();
  const webp = makeWebp();

  assert.equal(isValidPng(png), true);
  assert.equal(isValidJpeg(jpeg), true);
  assert.equal(isValidWebp(webp), true);
  assert.deepEqual(detectImageTypeFromBuffer(png), { mime: 'image/png', extension: '.png' });
  assert.deepEqual(detectImageTypeFromBuffer(jpeg), { mime: 'image/jpeg', extension: '.jpg' });
  assert.deepEqual(detectImageTypeFromBuffer(webp), { mime: 'image/webp', extension: '.webp' });

  assert.equal(detectImageTypeFromBuffer(Buffer.from('plain text pretending to be an image')), null);
  assert.equal(detectImageTypeFromBuffer(Buffer.alloc(0)), null);

  const corruptedPng = Buffer.from(png);
  corruptedPng[corruptedPng.length - 4] ^= 0xff;
  assert.equal(detectImageTypeFromBuffer(corruptedPng), null);

  const truncatedJpeg = jpeg.subarray(0, jpeg.length - 2);
  assert.equal(detectImageTypeFromBuffer(truncatedJpeg), null);

  const badWebp = Buffer.from(webp);
  badWebp.writeUInt32LE(webp.length + 10, 4);
  assert.equal(detectImageTypeFromBuffer(badWebp), null);

  const filePath = path.join(uploadsDir, 'detect-fixture.png');
  fs.writeFileSync(filePath, png);
  assert.deepEqual(detectImageType(filePath), { mime: 'image/png', extension: '.png' });
  fs.writeFileSync(filePath, Buffer.from('not an image'));
  assert.equal(detectImageType(filePath), null);
  fs.unlinkSync(filePath);
});

function makeResultFixture({ applicationStatus = 'INTERVIEW_COMPLETED', recommendation = 'RECOMMENDED' } = {}) {
  const candidate = makeUser({ user_id: 50, email: 'candidate@example.test' });
  const interviewer = makeUser({ user_id: 30, role: 'INTERVIEWER', email: 'interviewer@example.test' });
  const application = {
    application_id: 2,
    user_id: 50,
    vacancy_id: 4,
    status: applicationStatus,
    user: candidate,
    vacancy: {
      vacancy_id: 4,
      title: 'Backend',
      status: 'OPEN',
      project_id: 9,
      project: { project_id: 9, owner_id: 99, name: 'Project' },
      tags: [],
      created_at: createdAt,
      updated_at: createdAt,
    },
    interviews: [],
    created_at: createdAt,
    updated_at: createdAt,
  };
  const result = {
    result_id: 5,
    interview_id: 1,
    score: 7,
    comment: 'fine',
    recommendation: 'RECOMMENDED',
    created_at: createdAt,
    updated_at: createdAt,
  };
  const interview = {
    interview_id: 1,
    application_id: 2,
    round_number: 1,
    interviewer_id: 30,
    date: createdAt,
    status: 'COMPLETED',
    interviewer,
    application,
    result,
    created_at: createdAt,
    updated_at: createdAt,
  };
  result.interview = interview;
  return { interview, interviewer, candidate, application, result, recommendation };
}

test('interview result can be created once and edited after completion with proper permissions and transaction', async () => {
  let txResult = null;
  let interviewStatusUpdate = null;
  let applicationStatusUpdate = null;
  let createCalled = false;

  function setupTransaction() {
    prisma.$transaction = async (callback) => {
      const tx = {
        interviewResult: {
          create: async ({ data }) => {
            createCalled = true;
            return {
              ...makeResultFixture().result,
              score: data.score,
              comment: data.comment,
              recommendation: data.recommendation,
              interview: fixture.interview,
            };
          },
          update: async ({ data }) => {
            txResult = data;
            return {
              ...fixture.result,
              ...data,
              interview: {
                ...fixture.interview,
                status: 'COMPLETED',
                result: null,
                application: {
                  ...fixture.application,
                  status: applicationStatusUpdate?.data?.status || fixture.application.status,
                },
              },
            };
          },
        },
        interview: {
          update: async ({ data }) => {
            interviewStatusUpdate = { data };
            return { ...fixture.interview, ...data };
          },
        },
        application: {
          update: async ({ data }) => {
            applicationStatusUpdate = { data };
            return { ...fixture.application, ...data };
          },
        },
        applicationEvent: {
          create: async ({ data }) => ({ event_id: 1, ...data }),
        },
      };
      return callback(tx);
    };
  }

  let fixture = makeResultFixture();
  setupTransaction();

  // create when AWAITING_EVALUATION
  prisma.interview.findUnique = async () => ({
    ...fixture.interview,
    status: 'AWAITING_EVALUATION',
    result: null,
  });
  const created = await interviewResultService.createResult(1, {
    score: 8,
    comment: 'good',
    recommendation: 'RECOMMENDED',
  }, fixture.interviewer);
  assert.equal(createCalled, true);
  assert.equal(created.score, 8);
  assert.equal(interviewStatusUpdate.data.status, 'COMPLETED');
  assert.equal(applicationStatusUpdate, null);

  // duplicate create is rejected even after the interview transitioned to COMPLETED
  createCalled = false;
  prisma.interview.findUnique = async () => ({
    ...fixture.interview,
    status: 'COMPLETED',
    result: fixture.result,
  });
  await assert.rejects(
    () => interviewResultService.createResult(1, {
      score: 8,
      comment: 'good',
      recommendation: 'RECOMMENDED',
    }, fixture.interviewer),
    (err) => err.statusCode === 409,
  );
  // create is also rejected if a result exists while status is still pending evaluation
  prisma.interview.findUnique = async () => ({
    ...fixture.interview,
    status: 'AWAITING_EVALUATION',
    result: fixture.result,
  });
  await assert.rejects(
    () => interviewResultService.createResult(1, {
      score: 8,
      comment: 'good',
      recommendation: 'RECOMMENDED',
    }, fixture.interviewer),
    (err) => err.statusCode === 409,
  );
  // create requires an interview in AWAITING_EVALUATION
  prisma.interview.findUnique = async () => ({
    ...fixture.interview,
    status: 'ASSIGNED',
    result: null,
  });
  await assert.rejects(
    () => interviewResultService.createResult(1, {
      score: 8,
      comment: 'good',
      recommendation: 'RECOMMENDED',
    }, fixture.interviewer),
    (err) => err.statusCode === 400,
  );
  assert.equal(createCalled, false);

  // update after completion succeeds for assigned interviewer
  fixture = makeResultFixture({ applicationStatus: 'INTERVIEW_COMPLETED' });
  setupTransaction();
  interviewStatusUpdate = null;
  applicationStatusUpdate = null;
  prisma.interview.findUnique = async () => fixture.interview;
  const updated = await interviewResultService.updateResult(1, {
    score: 9,
    comment: 'updated',
    recommendation: 'RECOMMENDED',
  }, fixture.interviewer);
  assert.equal(updated.score, 9);
  assert.equal(txResult.score, 9);
  assert.equal(interviewStatusUpdate.data.status, 'COMPLETED');
  assert.equal(applicationStatusUpdate, null);

  // different interviewer is forbidden
  await assert.rejects(
    () => interviewResultService.updateResult(1, {
      score: 9,
      comment: 'updated',
      recommendation: 'RECOMMENDED',
    }, makeUser({ user_id: 31, role: 'INTERVIEWER' })),
    (err) => err.statusCode === 403,
  );

  // missing result is 404
  prisma.interview.findUnique = async () => ({ ...fixture.interview, result: null });
  await assert.rejects(
    () => interviewResultService.updateResult(1, {
      score: 9,
      comment: 'updated',
      recommendation: 'RECOMMENDED',
    }, fixture.interviewer),
    (err) => err.statusCode === 404,
  );

  // awaiting evaluation cannot be updated
  prisma.interview.findUnique = async () => ({ ...fixture.interview, status: 'AWAITING_EVALUATION' });
  await assert.rejects(
    () => interviewResultService.updateResult(1, {
      score: 9,
      comment: 'updated',
      recommendation: 'RECOMMENDED',
    }, fixture.interviewer),
    (err) => err.statusCode === 400,
  );

  // recommendation change from ADDITIONAL_INTERVIEW to a final one restores app status
  fixture = makeResultFixture({ applicationStatus: 'ADDITIONAL_INTERVIEW_REQUIRED' });
  fixture.interview.result.recommendation = 'ADDITIONAL_INTERVIEW';
  setupTransaction();
  applicationStatusUpdate = null;
  prisma.interview.findUnique = async () => fixture.interview;
  await interviewResultService.updateResult(1, {
    score: 8,
    comment: 'ok',
    recommendation: 'RECOMMENDED',
  }, fixture.interviewer);
  assert.equal(applicationStatusUpdate.data.status, 'INTERVIEW_COMPLETED');

  // final application decision status is not overwritten
  fixture = makeResultFixture({ applicationStatus: 'ACCEPTED' });
  setupTransaction();
  applicationStatusUpdate = null;
  prisma.interview.findUnique = async () => fixture.interview;
  await interviewResultService.updateResult(1, {
    score: 8,
    comment: 'ok',
    recommendation: 'ADDITIONAL_INTERVIEW',
  }, fixture.interviewer);
  assert.equal(applicationStatusUpdate, null);
});

test('rating service treats ACCEPTED as project membership and uses fixed number of grouped queries (no N+1)', async () => {
  const projects = new Map();
  const baseCandidate = makeUser({ user_id: 1, role: 'CANDIDATE' });
  const acceptedApplication = {
    user_id: 1,
    status: 'ACCEPTED',
    vacancy: { title: 'Backend Developer', project: { project_id: 10, name: 'Alpha' } },
    interviews: [{
      status: 'COMPLETED',
      updated_at: createdAt,
      result: { score: 8, recommendation: 'RECOMMENDED' },
    }],
    created_at: createdAt,
  };

  let queryCalls = 0;
  prisma.application.findMany = async ({ where }) => {
    queryCalls += 1;
    const ids = where.user_id.in;
    if (ids.includes(1) && ids.length === 1) {
      return [acceptedApplication];
    }
    return [];
  };
  prisma.projectMember.findMany = async () => {
    queryCalls += 1;
    return [];
  };
  prisma.interview.findMany = async () => {
    queryCalls += 1;
    return [];
  };
  prisma.project.findMany = async () => {
    queryCalls += 1;
    return [];
  };

  const rating = await ratingService.calculateUserRating(baseCandidate);
  assert.equal(rating.statistics.accepted_applications, 1);
  assert.equal(rating.projects.length, 1);
  assert.equal(rating.projects[0].relationship, 'member');
  assert.equal(rating.projects[0].role_in_project, 'Backend Developer');
  assert.equal(rating.average_score, 8);
  projects.set(1, rating);

  queryCalls = 0;
  const fiveUsers = Array.from({ length: 5 }, (_, index) => makeUser({ user_id: 100 + index, role: 'CANDIDATE' }));
  await ratingService.calculateUserRatings(fiveUsers);
  const fiveCalls = queryCalls;

  queryCalls = 0;
  const fiftyUsers = Array.from({ length: 50 }, (_, index) => makeUser({ user_id: 200 + index, role: 'CANDIDATE' }));
  await ratingService.calculateUserRatings(fiftyUsers);
  const fiftyCalls = queryCalls;

  assert.equal(fiveCalls, 2);
  assert.equal(fiftyCalls, 2);
  assert.ok(fiftyCalls <= 4);

  queryCalls = 0;
  const mixedUsers = [
    makeUser({ user_id: 301, role: 'CANDIDATE' }),
    makeUser({ user_id: 302, role: 'INTERVIEWER' }),
    makeUser({ user_id: 303, role: 'PROJECT_MANAGER' }),
  ];
  const mixedRatings = await ratingService.calculateUserRatings(mixedUsers);
  assert.equal(queryCalls, 4);
  assert.equal(mixedRatings.size, 3);
});

test('nginx redirect, body limit, safe logging and migration files contain required changes', () => {
  const root = path.resolve(__dirname, '..', '..');
  const nginx = fs.readFileSync(path.join(root, 'nginx', 'nginx.conf'), 'utf8');
  assert.match(nginx, /return 301 https:\/\/\$host\$request_uri;/);
  assert.equal(nginx.includes(':5173'), false);
  assert.match(nginx, /client_max_body_size 8m;/);
  assert.match(nginx, /access_log \/var\/log\/nginx\/access\.log safe;/);
  assert.match(nginx, /log_format safe .*\$uri/);
  assert.doesNotMatch(nginx, /log_format safe[^\n]*\$request_uri/);

  const oauthMigration = fs.readFileSync(
    path.join(root, 'backend', 'prisma', 'migrations', '20261226120000_oauth_accounts_security', 'migration.sql'),
    'utf8',
  );
  assert.match(oauthMigration, /CREATE TABLE "oauth_accounts"/);
  assert.match(oauthMigration, /INSERT INTO "oauth_accounts"/);
  assert.match(oauthMigration, /ALTER TABLE "users" DROP COLUMN "oauth_provider"/);
  assert.match(oauthMigration, /ADD COLUMN "pending_email" TEXT/);
  assert.match(oauthMigration, /ADD VALUE IF NOT EXISTS 'email_change'/);
  assert.match(oauthMigration, /CREATE TABLE "oauth_states"/);
  assert.doesNotMatch(oauthMigration, /DROP TABLE "users"/);

  const tagMigration = fs.readFileSync(
    path.join(root, 'backend', 'prisma', 'migrations', '20261226121000_tag_catalog', 'migration.sql'),
    'utf8',
  );
  assert.match(tagMigration, /ADD COLUMN "slug" TEXT/);
  assert.match(tagMigration, /ADD COLUMN "display_name" TEXT/);
  assert.match(tagMigration, /CREATE TEMP TABLE "tag_canonical"/);
  assert.match(tagMigration, /WHEN 'c\+\+' THEN 'C\+\+'/);
  assert.match(tagMigration, /CREATE UNIQUE INDEX "tags_slug_key"/);

  const schema = fs.readFileSync(path.join(root, 'backend', 'prisma', 'schema.prisma'), 'utf8');
  assert.match(schema, /model OAuthAccount/);
  assert.match(schema, /@@unique\(\[provider, provider_account_id\]\)/);
  assert.match(schema, /pending_email\s+String\?\s+@unique/);
  assert.match(schema, /display_name\s+String/);
});
