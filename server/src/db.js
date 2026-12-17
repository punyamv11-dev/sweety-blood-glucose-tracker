import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

// Resolve the project-root .env relative to this file, so workspace startup
// works whether npm's current directory is the repository or server folder.
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const { Pool } = pg;
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS readings (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date DATE NOT NULL, slot TEXT NOT NULL CHECK (slot IN ('Morning (fasting)','After breakfast','After lunch','After dinner')),
    value INTEGER NOT NULL CHECK (value BETWEEN 40 AND 600), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, reading_date, slot)
  );`);
}
