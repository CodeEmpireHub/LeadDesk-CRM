import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { getLeadInScope } from '../leads/leads.service.js';
import { Activity } from '../../models/Activity.js';

const router = Router();
router.use(requireAuth);

// Scoped, newest-first history for one lead. There is intentionally no
// POST/PATCH/DELETE for activity: the trail is append-only and server-made.
router.get('/:id/activity', asyncHandler(async (req, res) => {
  const lead = await getLeadInScope(req.user, await getScopeUserIds(req.user), req.params.id);
  const items = await Activity.find({ leadId: lead._id })
    .populate('actorId', 'name role')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  const data = items.map((a) => ({
    ...a,
    id: String(a._id),
    leadId: a.leadId ? String(a.leadId) : null,
    actorId: a.actorId ? String(a.actorId._id) : null,
    actor: a.actorId ? { id: String(a.actorId._id), name: a.actorId.name, role: a.actorId.role } : null,
  }));
  return res.json({ data });
}));

export default router;
