import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { expireOverdueInvitations, findInvitationByToken } from '../services/invitation.service.js';
import { asyncHandler, notFound } from '../utils/http.js';
import { toPublicPassDto } from '../utils/serialize.js';

export const publicRouter = Router();

/** Tokens are 128-bit random, but rate limiting removes any brute-force margin. */
const passLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'rate_limited', message: 'Too many requests. Please slow down.' },
});

/**
 * The visitor's own pass. No login is required — the visitor is not a system
 * user — so the payload is deliberately reduced to badge-level information.
 */
publicRouter.get(
  '/pass/:token',
  passLimiter,
  asyncHandler(async (req, res) => {
    expireOverdueInvitations();

    const token = String(req.params.token ?? '').trim();
    if (!/^[a-f0-9]{32}$/i.test(token)) throw notFound('This invitation link is not valid.');

    const invitation = findInvitationByToken(token.toLowerCase());
    if (!invitation) throw notFound('This invitation link is not valid.');

    res.json({ pass: toPublicPassDto(invitation) });
  }),
);
