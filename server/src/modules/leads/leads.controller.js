import { asyncHandler } from '../../middleware/errorHandler.js';
import { getScopeUserIds } from '../../utils/scope.js';
import {
  listLeads, getLeadDetail, createLead, updateLead, assignLead, setArchived, transitionLead,
} from './leads.service.js';

async function scope(req) {
  return getScopeUserIds(req.user);
}

export const list = asyncHandler(async (req, res) => {
  const result = await listLeads(req.user, await scope(req), req.query);
  return res.json({ data: result.data, meta: result.meta });
});

export const create = asyncHandler(async (req, res) => {
  const lead = await createLead(req.user, await scope(req), req.validated);
  return res.status(201).json({ data: lead });
});

export const detail = asyncHandler(async (req, res) => {
  const lead = await getLeadDetail(req.user, await scope(req), req.params.id);
  return res.json({ data: lead });
});

export const update = asyncHandler(async (req, res) => {
  const lead = await updateLead(req.user, await scope(req), req.params.id, req.validated);
  return res.json({ data: lead });
});

export const assign = asyncHandler(async (req, res) => {
  const lead = await assignLead(req.user, await scope(req), req.params.id, req.validated.ownerId);
  return res.json({ data: lead });
});

export const archive = asyncHandler(async (req, res) => {
  const lead = await setArchived(req.user, await scope(req), req.params.id, req.validated.archived);
  return res.json({ data: lead });
});

export const changeStatus = asyncHandler(async (req, res) => {
  const lead = await transitionLead(req.user, await scope(req), req.params.id, req.validated);
  return res.json({ data: lead });
});
