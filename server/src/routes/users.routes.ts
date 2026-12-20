import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { all, get, nowIso, run } from '../db/connection.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { listActivity, recordActivity } from '../services/activityLog.service.js';
import type { PublicUser } from '../types/domain.js';
import { asyncHandler, badRequest, clientIp, conflict, forbidden } from '../utils/http.js';

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole('admin'));

usersRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const rows = all<{
      id: number;
      name: string;
      email: string;
      role: 'admin' | 'security';
      is_active: number;
      created_at: string;
    }>('SELECT id, name, email, role, is_active, created_at FROM users ORDER BY role, name');

    res.json({
      items: rows.map(
        (r): PublicUser & { isActive: boolean } => ({
          id: r.id,
          name: r.name,
          email: r.email,
          role: r.role,
          createdAt: r.created_at,
          isActive: r.is_active === 1,
        }),
      ),
    });
  }),
);

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  role: z.enum(['admin', 'security']),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/[0-9]/, 'Include at least one number'),
});

usersRouter.post(
  '/',
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createUserSchema>;

    if (get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', [body.email])) {
      throw conflict('An account with that email already exists.');
    }

    const hash = await bcrypt.hash(body.password, 12);
    const created = run(
      'INSERT INTO users (name, email, password_hash, role, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      [body.name, body.email.toLowerCase(), hash, body.role, nowIso()],
    );

    recordActivity({
      user: req.user,
      action: 'USER_CREATED',
      entity: 'user',
      entityId: created.lastInsertRowid,
      details: `${body.role} account for ${body.email}`,
      ip: clientIp(req),
    });

    res.status(201).json({
      user: {
        id: created.lastInsertRowid,
        name: body.name,
        email: body.email.toLowerCase(),
        role: body.role,
        isActive: true,
      },
    });
  }),
);

usersRouter.post(
  '/:id/toggle-active',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid user id');
    if (id === req.user!.id) throw forbidden('You cannot deactivate your own account.');

    const user = get<{ id: number; is_active: number; email: string }>(
      'SELECT id, is_active, email FROM users WHERE id = ?',
      [id],
    );
    if (!user) throw badRequest('User not found');

    const nextState = user.is_active === 1 ? 0 : 1;
    run('UPDATE users SET is_active = ? WHERE id = ?', [nextState, id]);

    recordActivity({
      user: req.user,
      action: nextState === 1 ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entity: 'user',
      entityId: id,
      details: user.email,
      ip: clientIp(req),
    });

    res.json({ ok: true, isActive: nextState === 1 });
  }),
);

/** Audit trail — logins, scans, check-in/out, exports. */
usersRouter.get(
  '/activity/log',
  asyncHandler(async (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 100)));
    res.json({
      items: listActivity(limit).map((row) => ({
        id: row.id,
        actor: row.actor,
        userId: row.user_id,
        action: row.action,
        entity: row.entity,
        entityId: row.entity_id,
        details: row.details,
        ipAddress: row.ip_address,
        createdAt: row.created_at,
      })),
    });
  }),
);
