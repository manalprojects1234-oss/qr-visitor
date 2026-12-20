import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDashboardStats } from '../services/dashboard.service.js';
import { asyncHandler } from '../utils/http.js';

export const dashboardRouter = Router();

/** Dashboard statistics and reporting are an Administrator responsibility. */
dashboardRouter.get(
  '/stats',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    res.json({ stats: getDashboardStats() });
  }),
);
