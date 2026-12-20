import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config, SESSION_COOKIE } from '../config.js';
import { get } from '../db/connection.js';
import { requireAuth, signSessionToken } from '../middleware/auth.js';
import { issueCsrfToken } from '../middleware/csrf.js';
import { validateBody } from '../middleware/validate.js';
import { recordActivity } from '../services/activityLog.service.js';
import type { UserRow } from '../types/domain.js';
import { asyncHandler, clientIp, unauthorized } from '../utils/http.js';

export const authRouter = Router();

/** Blunts credential-stuffing: 10 login attempts per IP every 15 minutes. */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'rate_limited', message: 'Too many login attempts. Please try again later.' },
});

/**
 * Bootstrap endpoint. Because `/login` is itself CSRF-protected, a fresh client
 * must first obtain a *pre-session* token — the pattern OWASP recommends for
 * defending against login CSRF. The SPA calls this (or `/me`) before signing in.
 */
authRouter.get('/csrf', (_req, res) => {
  res.json({ csrfToken: issueCsrfToken(res) });
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

authRouter.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const row = get<UserRow>('SELECT * FROM users WHERE email = ? COLLATE NOCASE', [email]);
    const passwordOk = row ? await bcrypt.compare(password, row.password_hash) : false;

    if (!row || !passwordOk || row.is_active !== 1) {
      recordActivity({
        actorLabel: email,
        action: 'LOGIN_FAILED',
        entity: 'user',
        details: 'Invalid credentials or inactive account',
        ip: clientIp(req),
      });
      // Same message for both cases so the endpoint cannot enumerate accounts.
      throw unauthorized('Incorrect username or password.');
    }

    const user = { id: row.id, name: row.name, email: row.email, role: row.role };

    res.cookie(SESSION_COOKIE, signSessionToken(user), {
      httpOnly: true, // OWASP: keeps the token out of reach of page JavaScript
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
      maxAge: config.sessionHours * 60 * 60 * 1000,
    });
    const csrfToken = issueCsrfToken(res);

    recordActivity({ user, action: 'LOGIN_SUCCESS', entity: 'user', entityId: user.id, ip: clientIp(req) });

    res.json({ user, csrfToken });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    if (req.user) {
      recordActivity({ user: req.user, action: 'LOGOUT', entity: 'user', entityId: req.user.id, ip: clientIp(req) });
    }
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  }),
);

/** Called on app boot to restore the session and refresh the CSRF token. */
authRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    if (!req.user) {
      res.json({ user: null, csrfToken: issueCsrfToken(res) });
      return;
    }
    res.json({ user: req.user, csrfToken: issueCsrfToken(res) });
  }),
);

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(8, 'The new password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match',
  });

authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(passwordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as z.infer<typeof passwordSchema>;
    const row = get<UserRow>('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      throw unauthorized('Your current password is incorrect.');
    }

    const hash = await bcrypt.hash(newPassword, 12);
    const { run } = await import('../db/connection.js');
    run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user!.id]);

    recordActivity({
      user: req.user,
      action: 'PASSWORD_CHANGED',
      entity: 'user',
      entityId: req.user!.id,
      ip: clientIp(req),
    });

    res.json({ ok: true });
  }),
);
