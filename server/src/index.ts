import { createApp } from './app.js';
import { config } from './config.js';
import { closeDatabase } from './db/connection.js';
import { ensureSeeded } from './db/seed.js';

// A brand-new database is seeded automatically so `npm run dev` always lands
// on a working login screen.
ensureSeeded();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log('');
  console.log('  QR Code Visitor Invitation Portal — API');
  console.log('  --------------------------------------');
  console.log(`  Environment : ${config.env}`);
  console.log(`  Listening   : http://localhost:${config.port}`);
  console.log(`  SPA origin  : ${config.clientOrigin}`);
  console.log(`  Database    : ${config.databaseFile}`);
  console.log('');
});

function shutdown(signal: string) {
  console.log(`\n[server] ${signal} received — shutting down.`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  // Do not hang forever if a socket refuses to close.
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
