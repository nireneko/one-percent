import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import schemaSql from './schema.sql?raw';

let dbInstance: Database.Database | null = null;
let currentDbPath: string | null = null;

function resolveDbPath(): string {
  return process.env.ONE_PERCENT_DB_PATH || path.resolve(process.cwd(), 'data', 'onepercent.db');
}

export function getDb(): Database.Database {
  const targetPath = resolveDbPath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const db = new Database(targetPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.exec(schemaSql);

  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}

export function getServerSecret(): string {
  return process.env.ONE_PERCENT_SECRET || 'one-percent-dev-secret-local';
}
