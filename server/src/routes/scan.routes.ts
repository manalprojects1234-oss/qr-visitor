import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordActivity } from '../services/activityLog.service.js';
import { checkIn, checkOut, verifyToken } from '../services/invitation.service.js';
import { asyncHandler, badRequest, clientIp } from '../utils/http.js';
import { toInvitationDto } from '../utils/serialize.js';

export const scanRouter = Router();

// Scanning is an operational duty: Security Personnel, plus Administrators so
// a single-staffed reception is never blocked.
scanRouter.use(requireAuth, requireRole('security', 'admin'));

const verifySchema = z.object({
  code: z.string().trim().min(4, 'The scanned code is too short to be an invitation'),
});

const actionSchema = z.object({
  invitationId: z.coerce.number().int().min(1, 'A valid invitation is required'),
});

/** Step 1 of the scanner workflow: resolve the QR payload to an invitation. */
scanRouter.post(
  '/verify',
  validateBody(verifySchema),
  asyncHandler(async (req, res) => {
    const { code } = req.body as z.infer<typeof verifySchema>;
    const result = verifyToken(code);

    recordActivity({
      user: req.user,
      action: 'QR_SCAN',
      entity: 'invitation',
      entityId: result.invitation?.id,
      details: `Scan outcome: ${result.outcome}`,
      ip: clientIp(req),
    });

    res.json({
      outcome: result.outcome,
      message: result.message,
      invitation: result.invitation ? toInvitationDto(result.invitation) : null,
    });
  }),
);

/** Step 2a: record the arrival. */
scanRouter.post(
  '/check-in',
  validateBody(actionSchema),
  asyncHandler(async (req, res) => {
    const { invitationId } = req.body as z.infer<typeof actionSchema>;
    if (!Number.isInteger(invitationId)) throw badRequest('Invalid invitation id');

    const invitation = checkIn(invitationId, req.user!);

    recordActivity({
      user: req.user,
      action: 'CHECK_IN',
      entity: 'invitation',
      entityId: invitationId,
      details: `${invitation.visitor_name} checked in`,
      ip: clientIp(req),
    });

    res.json({
      invitation: toInvitationDto(invitation),
      message: `${invitation.visitor_name} has been checked in.`,
    });
  }),
);

/** Step 2b: record the departure. */
scanRouter.post(
  '/check-out',
  validateBody(actionSchema),
  asyncHandler(async (req, res) => {
    const { invitationId } = req.body as z.infer<typeof actionSchema>;
    if (!Number.isInteger(invitationId)) throw badRequest('Invalid invitation id');

    const invitation = checkOut(invitationId, req.user!);

    recordActivity({
      user: req.user,
      action: 'CHECK_OUT',
      entity: 'invitation',
      entityId: invitationId,
      details: `${invitation.visitor_name} checked out`,
      ip: clientIp(req),
    });

    res.json({
      invitation: toInvitationDto(invitation),
      message: `${invitation.visitor_name} has been checked out.`,
    });
  }),
);
