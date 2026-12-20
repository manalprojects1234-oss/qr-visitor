import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import { SCHEMA_SQL } from './schema.js';

/**
 * Single shared SQLite connection.
 *
 * `node:sqlite` ships with Node itself, so the database needs no native
 * compilation step and no external server — the whole portal runs from
 * `npm install` on any machine that has Node 22+.
 */
fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true });

export const db = new DatabaseSync(config.databaseFile);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(SCHEMA_SQL);

/** ISO-8601 timestamp used consistently for every stored date/time value. */
export function nowIso(): string {
  return new Date().toISOString();
}

type Params = ReadonlyArray<string | number | null | bigint | Uint8Array>;

/** Run a statement and return the new row id (already coerced to a number). */
export function run(sql: string, params: Params = []): { changes: number; lastInsertRowid: number } {
  const result = db.prepare(sql).run(...params);
  return {
    changes: Number(result.changes),
    lastInsertRowid: Number(result.lastInsertRowid),
  };
}

/** Fetch a single row, or `undefined` when nothing matches. */
export function get<T>(sql: string, params: Params = []): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

/** Fetch every matching row. */
export function all<T>(sql: string, params: Params = []): T[] {
  return db.prepare(sql).all(...params) as T[];
}

/** Wrap a unit of work in a transaction so partial writes never persist. */
export function transaction<T>(work: () => T): T {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function closeDatabase(): void {
  try {
    db.close();
  } catch {
    /* already closed */
  }
}
