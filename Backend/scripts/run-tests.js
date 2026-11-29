// `npm test`: runs the whole test suite on a SEPARATE throwaway database ("<yourdb>_test").
// Your real database is never touched. The test database is dropped-and-recreated (schema + seed) every run.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const base = new URL(process.env.DATABASE_URL ?? 'postgres://nexora:nexora@localhost:5432/nexora');
const name = base.pathname.slice(1);
const testName = name.endsWith('_test') ? name : `${name}_test`;
if (!/^[A-Za-z0-9_]+$/.test(testName)) { console.error('Database name must contain only letters, digits and _'); process.exit(1); }

const admin = new URL(base); admin.pathname = '/postgres';
const c = new pg.Client({ connectionString: admin.toString() });
try {
  await c.connect();
  const { rows } = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [testName]);
  if (!rows.length) await c.query(`CREATE DATABASE "${testName}"`);
  await c.end();
} catch (e) {
  console.error(`Cannot create the test database "${testName}": ${e.message}\n` +
    `Create it yourself (CREATE DATABASE ${testName};) or run the tests directly with: npm run test:raw (uses DATABASE_URL as is).`);
  process.exit(1);
}
const testUrl = new URL(base); testUrl.pathname = `/${testName}`;
const env = { ...process.env, DATABASE_URL: testUrl.toString(), NODE_ENV: 'test', SIMULATOR_ENABLED: 'false', AUTOMATION_ENABLED: 'false' };
console.log(`Test database: "${testName}"  (your real database "${name}" is not touched)\n`);

let r = spawnSync(process.execPath, ['scripts/db-setup.js', '--reset'], { env, stdio: 'inherit' });
if (r.status) process.exit(r.status);
r = spawnSync(process.execPath, ['--test', '--test-concurrency=1'], { env, stdio: 'inherit' });
process.exit(r.status ?? 1);
