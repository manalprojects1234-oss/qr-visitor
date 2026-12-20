import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path of the `server/` folder, no matter if we run from src/ or dist/. */
export const SERVER_ROOT = path.resolve(here, '..');

function required(name: string, fallback: string): string {
  const value = process.env[name];
  if (value && value.trim().length > 0) return value.trim();
  return fallback;
}

export const config = {
  env: required('NODE_ENV', 'development'),
  port: Number(required('PORT', '4000')),
  clientOrigin: required('CLIENT_ORIGIN', 'http://localhost:5173'),
  jwtSecret: required('JWT_SECRET', 'dev-only-insecure-secret-change-me'),
  sessionHours: Number(required('SESSION_HOURS', '8')),
  databaseFile: path.resolve(SERVER_ROOT, required('DATABASE_FILE', 'data/visitor-portal.db')),
  cookieSecure: required('COOKIE_SECURE', 'false') === 'true',
} as const;

export const IS_PROD = config.env === 'production';

/** Name of the HttpOnly cookie that carries the signed session token. */
export const SESSION_COOKIE = 'vp_session';

/** Name of the readable cookie used for double-submit CSRF protection. */
export const CSRF_COOKIE = 'vp_csrf';

/** Header the SPA must echo the CSRF token back in. */
export const CSRF_HEADER = 'x-csrf-token';

if (IS_PROD && config.jwtSecret.startsWith('dev-only')) {
  // Fail fast rather than silently running production with a known secret.
  throw new Error('JWT_SECRET must be set to a strong random value when NODE_ENV=production');
}
