import { Router } from 'express';
import { z } from 'zod';
import { all, get } from '../db/connection.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parsedQuery, validateQuery } from '../middleware/validate.js';
import { expireOverdueInvitations } from '../services/invitation.service.js';
import type { InvitationDetailRow } from '../types/domain.js';
import { asyncHandler, badRequest, notFound } from '../utils/http.js';
import { toInvitationDto } from '../utils/serialize.js';

export const visitorsRouter = Router();

visitorsRouter.use(requireAuth, requireRole('admin'));

const listSchema = z.object({
  search: z.string().trim().max(120).optional(),
});

interface VisitorSummaryRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  organization: string | null;
  created_at: string;
  total_invitations: number;
  completed_visits: number;
  last_visit: string | null;
  currently_inside: number;
}

/** Directory of every person who has ever been invited. */
visitorsRouter.get(
  '/',
  validateQuery(listSchema),
  asyncHandler(async (req, res) => {
    expireOverdueInvitations();
    const { search } = parsedQuery<z.infer<typeof listSchema>>(req);

    const where = search
      ? 'WHERE v.name LIKE ? OR v.phone LIKE ? OR v.email LIKE ? OR v.organization LIKE ?'
      : '';
    const like = `%${search ?? ''}%`;
    const params = search ? [like, like, like, like] : [];

    const rows = all<VisitorSummaryRow>(
      `SELECT v.*,
              COUNT(i.id) AS total_invitations,
              SUM(CASE WHEN i.status = 'checked_out' THEN 1 ELSE 0 END) AS completed_visits,
              SUM(CASE WHEN i.status = 'checked_in'  THEN 1 ELSE 0 END) AS currently_inside,
              MAX(l.check_in_time) AS last_visit
         FROM visitors v
         LEFT JOIN invitations i ON i.visitor_id = v.id
         LEFT JOIN visit_logs  l ON l.visitor_id = v.id
         ${where}
        GROUP BY v.id
        ORDER BY v.name COLLATE NOCASE ASC`,
      params,
    );

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        organization: r.organization,
        createdAt: r.created_at,
        totalInvitations: r.total_invitations ?? 0,
        completedVisits: r.completed_visits ?? 0,
        currentlyInside: (r.currently_inside ?? 0) > 0,
        lastVisit: r.last_visit,
      })),
      total: rows.length,
    });
  }),
);

/** A single visitor with the full history of their visits. */
visitorsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid visitor id');

    const visitor = get<{
      id: number;
      name: string;
      phone: string;
      email: string | null;
      organization: string | null;
      created_at: string;
    }>('SELECT * FROM visitors WHERE id = ?', [id]);

    if (!visitor) throw notFound('Visitor not found');

    const history = all<InvitationDetailRow>(
      `SELECT i.*,
              v.name AS visitor_name, v.phone AS visitor_phone,
              v.email AS visitor_email, v.organization AS visitor_organization,
              u.name AS created_by_name,
              l.check_in_time, l.check_out_time,
              ci.name AS checked_in_by_name, co.name AS checked_out_by_name
         FROM invitations i
         JOIN visitors v ON v.id = i.visitor_id
         JOIN users    u ON u.id = i.created_by
         LEFT JOIN visit_logs l
                ON l.id = (SELECT id FROM visit_logs WHERE invitation_id = i.id ORDER BY id DESC LIMIT 1)
         LEFT JOIN users ci ON ci.id = l.checked_in_by
         LEFT JOIN users co ON co.id = l.checked_out_by
        WHERE i.visitor_id = ?
        ORDER BY i.id DESC`,
      [id],
    );

    res.json({
      visitor: {
        id: visitor.id,
        name: visitor.name,
        phone: visitor.phone,
        email: visitor.email,
        organization: visitor.organization,
        createdAt: visitor.created_at,
      },
      history: history.map(toInvitationDto),
    });
  }),
);
