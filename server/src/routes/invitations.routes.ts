import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parsedQuery, validateBody, validateQuery } from '../middleware/validate.js';
import { recordActivity } from '../services/activityLog.service.js';
import {
  cancelInvitation,
  createInvitation,
  deleteInvitation,
  findInvitationById,
  listInvitations,
  listInvitationsForExport,
  type ListInvitationsQuery,
} from '../services/invitation.service.js';
import { toCsv } from '../utils/csv.js';
import { asyncHandler, badRequest, clientIp, notFound } from '../utils/http.js';
import { toInvitationDto } from '../utils/serialize.js';

export const invitationsRouter = Router();

invitationsRouter.use(requireAuth);

/* -------------------------------------------------------------------------- */
/* Validation schemas                                                          */
/* -------------------------------------------------------------------------- */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD');

const createSchema = z.object({
  visitorName: z.string().trim().min(2, 'Visitor name must be at least 2 characters').max(120),
  visitorPhone: z
    .string()
    .trim()
    .min(6, 'Enter a valid phone number')
    .max(24)
    .regex(/^[+0-9 ()-]+$/, 'Phone may only contain digits, spaces and + ( ) -'),
  visitorEmail: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  visitorOrganization: z.string().trim().max(120).optional().or(z.literal('')),
  purpose: z.string().trim().min(3, 'Describe the purpose of the visit').max(300),
  hostName: z.string().trim().max(120).optional().or(z.literal('')),
  department: z.string().trim().max(120).optional().or(z.literal('')),
  visitDate: isoDate,
  validFrom: z.string().trim().optional().or(z.literal('')),
  validUntil: z.string().trim().optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

const listSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z
    .enum(['all', 'pending', 'checked_in', 'checked_out', 'cancelled', 'expired'])
    .optional()
    .default('all'),
  from: isoDate.optional().or(z.literal('')),
  to: isoDate.optional().or(z.literal('')),
  sortBy: z
    .enum(['created_at', 'visit_date', 'visitor_name', 'status', 'check_in_time'])
    .optional()
    .default('created_at'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(10),
});

type ListQuery = z.infer<typeof listSchema>;

function toServiceQuery(query: ListQuery, onlyActive: boolean): ListInvitationsQuery {
  return {
    search: query.search || undefined,
    status: query.status,
    from: query.from || undefined,
    to: query.to || undefined,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    page: query.page,
    pageSize: query.pageSize,
    onlyActive,
  };
}

/* -------------------------------------------------------------------------- */
/* Routes                                                                      */
/* -------------------------------------------------------------------------- */

/** Visitors & Logs listing. Security Personnel are scoped to active visits. */
invitationsRouter.get(
  '/',
  validateQuery(listSchema),
  asyncHandler(async (req, res) => {
    const query = parsedQuery<ListQuery>(req);
    const onlyActive = req.user!.role === 'security';
    const result = listInvitations(toServiceQuery(query, onlyActive));
    res.json({
      items: result.items.map(toInvitationDto),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      totalPages: result.totalPages,
      scopedToActive: onlyActive,
    });
  }),
);

/** CSV export — Administrator only, honours the current search + filters. */
invitationsRouter.get(
  '/export.csv',
  requireRole('admin'),
  validateQuery(listSchema),
  asyncHandler(async (req, res) => {
    const query = parsedQuery<ListQuery>(req);
    const rows = listInvitationsForExport(toServiceQuery(query, false));

    const csv = toCsv(rows, [
      { header: 'Invitation ID', value: (r) => r.id },
      { header: 'Visitor Name', value: (r) => r.visitor_name },
      { header: 'Phone', value: (r) => r.visitor_phone },
      { header: 'Email', value: (r) => r.visitor_email },
      { header: 'Organization', value: (r) => r.visitor_organization },
      { header: 'Purpose', value: (r) => r.purpose },
      { header: 'Host', value: (r) => r.host_name },
      { header: 'Department', value: (r) => r.department },
      { header: 'Visit Date', value: (r) => r.visit_date },
      { header: 'Status', value: (r) => r.status },
      { header: 'Check-In Time', value: (r) => r.check_in_time },
      { header: 'Check-Out Time', value: (r) => r.check_out_time },
      { header: 'Checked In By', value: (r) => r.checked_in_by_name },
      { header: 'Checked Out By', value: (r) => r.checked_out_by_name },
      { header: 'Created By', value: (r) => r.created_by_name },
      { header: 'Created At', value: (r) => r.created_at },
    ]);

    recordActivity({
      user: req.user,
      action: 'CSV_EXPORT',
      entity: 'invitation',
      details: `Exported ${rows.length} visitor record(s)`,
      ip: clientIp(req),
    });

    const filename = `visitor-records-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }),
);

/** Create Invitation — Administrator only. */
invitationsRouter.post(
  '/',
  requireRole('admin'),
  validateBody(createSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createSchema>;

    const invitation = createInvitation(
      {
        visitorName: body.visitorName,
        visitorPhone: body.visitorPhone,
        visitorEmail: body.visitorEmail || null,
        visitorOrganization: body.visitorOrganization || null,
        purpose: body.purpose,
        hostName: body.hostName || null,
        department: body.department || null,
        visitDate: body.visitDate,
        validFrom: body.validFrom || null,
        validUntil: body.validUntil || null,
        notes: body.notes || null,
      },
      req.user!,
    );

    recordActivity({
      user: req.user,
      action: 'INVITATION_CREATED',
      entity: 'invitation',
      entityId: invitation.id,
      details: `Invitation for ${invitation.visitor_name} on ${invitation.visit_date}`,
      ip: clientIp(req),
    });

    res.status(201).json({ invitation: toInvitationDto(invitation) });
  }),
);

invitationsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid invitation id');

    const invitation = findInvitationById(id);
    if (!invitation) throw notFound('Invitation not found');

    res.json({ invitation: toInvitationDto(invitation) });
  }),
);

invitationsRouter.post(
  '/:id/cancel',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid invitation id');

    const invitation = cancelInvitation(id);
    recordActivity({
      user: req.user,
      action: 'INVITATION_CANCELLED',
      entity: 'invitation',
      entityId: id,
      details: `Cancelled invitation for ${invitation.visitor_name}`,
      ip: clientIp(req),
    });

    res.json({ invitation: toInvitationDto(invitation) });
  }),
);

invitationsRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw badRequest('Invalid invitation id');

    const existing = findInvitationById(id);
    deleteInvitation(id);

    recordActivity({
      user: req.user,
      action: 'INVITATION_DELETED',
      entity: 'invitation',
      entityId: id,
      details: existing ? `Deleted invitation for ${existing.visitor_name}` : undefined,
      ip: clientIp(req),
    });

    res.json({ ok: true });
  }),
);
