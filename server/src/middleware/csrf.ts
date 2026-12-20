import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config, CSRF_COOKIE, CSRF_HEADER } from '../config.js';
import { HttpError } from '../utils/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(res: Response): string {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // must be readable by the SPA so it can echo it back
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: config.sessionHours * 60 * 60 * 1000,
  });
  return token;
}

/**
 * Double-submit-cookie CSRF protection, as recommended by the OWASP
 * Cross-Site Request Forgery Prevention Cheat Sheet: because the session lives
 * in a cookie, every state-changing request must also prove it can *read* a
 * second cookie — something a cross-site attacker cannot do.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) return next();

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get(CSRF_HEADER);

  if (!cookieToken || !headerToken) {
    return next(new HttpError(403, 'Missing CSRF token', 'csrf_missing'));
  }

  const a = Buffer.from(String(cookieToken));
  const b = Buffer.from(String(headerToken));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(new HttpError(403, 'Invalid CSRF token', 'csrf_invalid'));
  }

  next();
}
