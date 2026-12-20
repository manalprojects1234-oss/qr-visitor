import fs from 'node:fs';
import { config } from '../config.js';

/**
 * Deletes the SQLite file (and its WAL side-files) so the next start rebuilds
 * a clean database with fresh demonstration data.
 */
const targets = [config.databaseFile, `${config.databaseFile}-wal`, `${config.databaseFile}-shm`];

for (const file of targets) {
  if (fs.existsSync(file)) {
    fs.rmSync(file);
    console.log(`[reset] removed ${file}`);
  }
}

console.log('[reset] Done. Start the server to recreate and re-seed the database.');
