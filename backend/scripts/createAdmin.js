#!/usr/bin/env node
'use strict';

require('dotenv/config');

const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { PASSWORD_MIN_LENGTH, PASSWORD_MIN_ERROR } = require('../utils/passwordPolicy');
const { normalizeEmail } = require('../utils/validators');

function printUsage() {
  console.log([
    'Create an initial administrator account.',
    '',
    'Usage:',
    '  npm run create-admin -- --email <email> --name <name> --password <password> [--promote]',
    '',
    'Environment variable alternatives:',
    '  ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD',
    '',
    'Options:',
    '  --promote   Promote an existing user with the given email to administrator',
    '              instead of creating a new account.',
    '',
    'Credentials are never written to logs. Passwords must be at least 8 characters.',
  ].join('\n'));
}

function parseCliArgs(argv = []) {
  const args = {
    email: process.env.ADMIN_EMAIL || '',
    name: process.env.ADMIN_NAME || '',
    password: process.env.ADMIN_PASSWORD || '',
    promote: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index];

    if (raw === '--help' || raw === '-h') {
      args.help = true;
      continue;
    }

    if (raw === '--promote') {
      args.promote = true;
      continue;
    }

    if (!raw.startsWith('--')) {
      throw new Error(`Unexpected argument: ${raw}`);
    }

    const equalsIndex = raw.indexOf('=');
    const key = equalsIndex === -1 ? raw.slice(2) : raw.slice(2, equalsIndex);
    let value;

    if (equalsIndex === -1) {
      value = argv[index + 1];
      index += 1;
    } else {
      value = raw.slice(equalsIndex + 1);
    }

    if (value === undefined || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}`);
    }

    if (key === 'email') {
      args.email = value;
    } else if (key === 'name') {
      args.name = value;
    } else if (key === 'password') {
      args.password = value;
    } else {
      throw new Error(`Unknown option: --${key}`);
    }
  }

  return args;
}

function validateAdminInput(input) {
  const errors = [];
  const name = String(input?.name || '').trim();
  const email = normalizeEmail(input?.email);
  const password = String(input?.password || '');

  if (!name) {
    errors.push('name is required');
  }

  if (!email || !email.includes('@')) {
    errors.push('valid email is required');
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(PASSWORD_MIN_ERROR);
  }

  return {
    errors,
    value: { name, email, password },
  };
}

async function createAdministrator(input, options = {}) {
  const client = options.prisma || prisma;
  const hashPassword = options.hashPassword || ((value) => bcrypt.hash(value, 10));
  const email = normalizeEmail(input?.email);

  if (!email || !email.includes('@')) {
    const err = new Error('Invalid administrator input: valid email is required');
    err.validationErrors = ['valid email is required'];
    throw err;
  }

  const existing = await client.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: 'insensitive',
      },
    },
  });

  if (existing) {
    if (!options.promote) {
      const err = new Error(
        `A user with email ${email} already exists. Use --promote to grant administrator access.`,
      );
      err.code = 'USER_EXISTS';
      throw err;
    }

    const promoted = await client.user.update({
      where: { user_id: existing.user_id },
      data: {
        role: 'ADMIN',
        email_verified: true,
        onboarding_completed: true,
        is_active: true,
        blocked_at: null,
        blocked_reason: null,
      },
    });

    return {
      created: false,
      promoted: true,
      user: {
        user_id: promoted.user_id,
        email: promoted.email,
        name: promoted.name,
        role: promoted.role,
      },
    };
  }

  const { errors, value } = validateAdminInput({
    ...input,
    email,
  });

  if (errors.length) {
    const err = new Error(`Invalid administrator input: ${errors.join('; ')}`);
    err.validationErrors = errors;
    throw err;
  }

  const passwordHash = await hashPassword(value.password);

  let user;

  try {
    user = await client.user.create({
      data: {
        name: value.name,
        email: value.email,
        password_hash: passwordHash,
        role: 'ADMIN',
        email_verified: true,
        onboarding_completed: true,
        is_active: true,
      },
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      const conflict = new Error(
        `A user with email ${value.email} already exists. Use --promote to grant administrator access.`,
      );
      conflict.code = 'USER_EXISTS';
      throw conflict;
    }

    throw err;
  }

  return {
    created: true,
    promoted: false,
    user: {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  };
}

async function main(argv = process.argv.slice(2)) {
  let args;

  try {
    args = parseCliArgs(argv);
  } catch (err) {
    console.error(err.message);
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (args.help) {
    printUsage();
    return;
  }

  try {
    const result = await createAdministrator(args, { promote: args.promote });
    const action = result.created ? 'created' : 'promoted';
    console.log(
      `Administrator ${action}: ${result.user.email} (user_id=${result.user.user_id})`,
    );
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    if (typeof prisma.$disconnect === 'function') {
      await prisma.$disconnect().catch(() => {});
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  parseCliArgs,
  validateAdminInput,
  createAdministrator,
  main,
};
