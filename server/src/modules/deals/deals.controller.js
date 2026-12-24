import { asyncHandler } from '../../middleware/errorHandler.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { listDealsForLead, createDeal, listDeals, updateDeal } from './deals.service.js';

export const listForLead = asyncHandler(async (req, res) => {
  const data = await listDealsForLead(req.user, await getScopeUserIds(req.user), req.params.id);
  return res.json({ data });
});

export const createForLead = asyncHandler(async (req, res) => {
  const data = await createDeal(req.user, await getScopeUserIds(req.user), req.params.id, req.validated);
  return res.status(201).json({ data });
});

export const list = asyncHandler(async (req, res) => {
  const result = await listDeals(req.user, await getScopeUserIds(req.user), req.query);
  return res.json({ data: result.data, meta: result.meta });
});

export const update = asyncHandler(async (req, res) => {
  const data = await updateDeal(req.user, await getScopeUserIds(req.user), req.params.id, req.validated);
  return res.json({ data });
});
