// Usage: npm run db:setup            -> create tables + seed (only if the DB is empty)
//        npm run db:setup -- --reset -> DROP everything and recreate (development only!)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [process.env.DB_DIR, path.resolve(here, '../db'), path.resolve(here, '../../03_Database'), path.resolve(here, '../../02_Database')].filter(Boolean);
const dir = candidates.find((d) => fs.existsSync(path.join(d, 'schema.sql')));
if (!dir) { console.error('schema.sql not found. Set DB_DIR to the folder that contains schema.sql and seed.sql'); process.exit(1); }
const reset = process.argv.includes('--reset');

const { rows } = await pool.query(`SELECT to_regclass('public.rooms') AS t`);
if (rows[0].t && !reset) {
  console.log('Database already initialised. Use --reset to recreate it (this deletes all data).');
} else {
  if (reset) await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  for (const f of ['schema.sql', 'seed.sql']) {
    await pool.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log('applied', f);
  }
}
await pool.end();
