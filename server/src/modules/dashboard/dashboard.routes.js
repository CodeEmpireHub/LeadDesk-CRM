import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { getDashboardSummary, getTeamPerformance, parseRange, exportLeadsCsv } from './dashboard.service.js';

const router = Router();
router.use(requireAuth);

router.get('/summary', asyncHandler(async (req, res) => {
  const data = await getDashboardSummary(req.user, await getScopeUserIds(req.user), req.query);
  return res.json({ data });
}));

router.get('/team', requireRole('ADMIN', 'MANAGER'), asyncHandler(async (req, res) => {
  const range = parseRange(req.query);
  const data = await getTeamPerformance(req.user, await getScopeUserIds(req.user), range);
  return res.json({ data, range: { from: range.from.toISOString(), to: range.to.toISOString() } });
}));

router.get('/leads.csv', requireRole('ADMIN', 'MANAGER'), asyncHandler(async (req, res) => {
  const csv = await exportLeadsCsv(req.user, await getScopeUserIds(req.user), req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="leaddesk-leads.csv"');
  return res.send(csv);
}));

export default router;
