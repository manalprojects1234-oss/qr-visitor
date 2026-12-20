import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config, SESSION_COOKIE } from '../config.js';
import { get } from '../db/connection.js';
import type { SessionUser, UserRole, UserRow } from '../types/domain.js';
import { forbidden, unauthorized } from '../utils/http.js';

interface TokenPayload {
  sub: number;
  role: UserRole;
}

export function signSessionToken(user: SessionUser): string {
  return jwt.sign({ sub: user.id, role: user.role } satisfies TokenPayload, config.jwtSecret, {
    expiresIn: `${config.sessionHours}h`,
    issuer: 'qr-visitor-portal',
  });
}

/**
 * Reads the HttpOnly session cookie and hydrates `req.user`.
 * Never rejects — `requireAuth` is what turns a missing user into a 401,
 * which lets a few routes (e.g. the public invitation view) stay open.
 */
export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();

  try {
    const payload = jwt.verify(token, config.jwtSecret, {
      issuer: 'qr-visitor-portal',
    }) as unknown as TokenPayload;
    const row = get<UserRow>('SELECT * FROM users WHERE id = ? AND is_active = 1', [payload.sub]);
    if (row) {
      req.user = { id: row.id, name: row.name, email: row.email, role: row.role };
    }
  } catch {
    /* expired or tampered token -> treated as anonymous */
  }
  next();
}

/** Blocks the request unless a valid session is present. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(unauthorized());
  next();
}

/**
 * Role-Based Access Control (Sandhu, Ferraiolo & Kuhn, 2000).
 * Administrator and Security Personnel receive strictly separate permissions.
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(forbidden(`This action requires the ${roles.join(' or ')} role`));
    }
    next();
  };
}
