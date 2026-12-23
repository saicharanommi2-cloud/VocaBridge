import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbPath = process.env.VERCEL
  ? '/tmp/vocabridge.db'
  : path.resolve(__dirname, '../data/vocabridge.db');
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : defaultDbPath;

const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

const schemaSql = fs.readFileSync(path.resolve(__dirname, 'schema.sql'), 'utf8');
db.exec(schemaSql);

// Safe idempotent column migrations for existing local vocabridge.db files
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('emergency_contacts', 'email', "TEXT DEFAULT ''");
ensureColumn('emergency_contacts', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('emergency_contacts', 'email_verify_token_hash', 'TEXT');
ensureColumn('emergency_contacts', 'email_verify_expires_at', 'TEXT');
ensureColumn('emergency_alerts', 'caller_email', "TEXT DEFAULT ''");
ensureColumn('emergency_alerts', 'caretaker_email', "TEXT DEFAULT ''");
ensureColumn('emergency_alerts', 'email_status', "TEXT NOT NULL DEFAULT 'not_configured'");

export function getDbPath() {
  return dbPath;
}

export function nowIso() {
  return new Date().toISOString();
}

export function runTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
