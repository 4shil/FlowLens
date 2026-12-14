/* eslint-disable no-console */
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { isAbsolute, resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import chalk from 'chalk';
import { PrismaClient } from '../generated/prisma/client.js';

// SQLite 3.44+ is required for aggregate ORDER BY and modern JSON functions.
const MIN_VERSION_NUM = 3044000;

if (process.env.SKIP_DB_CHECK) {
  console.log('Skipping database check.');
  process.exit(0);
}

const url = process.env.DATABASE_URL || '';

function resolveSqlitePath(value) {
  if (value === ':memory:') {
    return value;
  }

  const rawPath = value.replace(/^file:/, '').split('?')[0];

  return isAbsolute(rawPath) ? rawPath : resolve(process.cwd(), rawPath);
}

const adapter = new PrismaBetterSqlite3({ url: resolveSqlitePath(url) });

const prisma = new PrismaClient({ adapter });

function success(msg) {
  console.log(chalk.greenBright(`✓ ${msg}`));
}

function error(msg) {
  console.log(chalk.redBright(`✗ ${msg}`));
}

async function checkEnv() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not defined.');
  } else {
    success('DATABASE_URL is defined.');
  }

  if (process.env.REDIS_URL) {
    success('REDIS_URL is defined.');
  }
}

async function checkConnection() {
  try {
    await prisma.$connect();

    success('Database connection successful.');
  } catch (e) {
    throw new Error(`Unable to connect to the database: ${e.message}`);
  }
}

async function checkDatabaseVersion() {
  const query = await prisma.$queryRawUnsafe(`select sqlite_version() as version`);
  const [major, minor, patch] = String(query[0]?.version || '')
    .split('.')
    .map(Number);
  const versionNum = (major || 0) * 1000000 + (minor || 0) * 1000 + (patch || 0);

  if (!Number.isFinite(versionNum) || versionNum < MIN_VERSION_NUM) {
    throw new Error(
      `Database version is not compatible. Please upgrade to SQLite 3.44 or greater.`,
    );
  }

  success('Database version check successful.');
}

async function applyMigration() {
  if (!process.env.SKIP_DB_MIGRATION) {
    const directUrl = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
    console.log(
      execSync('prisma migrate deploy', {
        env: { ...process.env, DATABASE_URL: directUrl },
      }).toString(),
    );

    success('Database is up to date.');
  }
}

async function seedAdminUser() {
  const existing = await prisma.user.findUnique({
    where: { username: 'admin' },
  });

  if (!existing) {
    await prisma.user.create({
      data: {
        id: '41e2b680-648e-4b09-bcd7-3e2b10c06264',
        username: 'admin',
        role: 'admin',
        // bcrypt hash of "umami" (same default credentials as the Postgres init migration)
        password: '$2b$10$BUli0c.muyCW1ErNJc3jL.vFRFtFJWrT8/GcR4A.sUdCznaXiqFXa',
      },
    });

    success('Default admin user seeded (admin / umami). Change the password after first login.');
  }
}

(async () => {
  let err = false;
  for (const fn of [
    checkEnv,
    checkConnection,
    checkDatabaseVersion,
    applyMigration,
    seedAdminUser,
  ]) {
    try {
      await fn();
    } catch (e) {
      error(e.message);
      err = true;
    } finally {
      if (err) {
        process.exit(1);
      }
    }
  }
})();
