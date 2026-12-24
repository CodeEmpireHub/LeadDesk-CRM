import { asyncHandler } from '../../middleware/errorHandler.js';
import { parsePagination, paginatedResponse } from '../../utils/helpers.js';
import { getScopeUserIds, getAssignableUsers } from '../../utils/scope.js';
import { createUser, updateUser, listUsers, getTeam } from './users.service.js';
import { isValidObjectId } from '../../utils/helpers.js';
import { notFound } from '../../utils/AppError.js';

function safe(user) {
  const o = typeof user.toJSON === 'function' ? user.toJSON() : { ...user };
  return {
    id: String(o._id || o.id),
    name: o.name,
    email: o.email,
    role: o.role,
    managerId: o.managerId ? String(o.managerId) : null,
    active: o.active,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

export const list = asyncHandler(async (req, res) => {
  const pg = parsePagination(req.query);
  const { users, total } = await listUsers(pg);
  return paginatedResponse(res, users.map(safe), { ...pg, total });
});

export const create = asyncHandler(async (req, res) => {
  const user = await createUser(req.user, req.validated);
  return res.status(201).json({ data: safe(user) });
});

export const update = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('User not found.');
  const user = await updateUser(req.user, req.params.id, req.validated);
  return res.json({ data: safe(user) });
});

export const team = asyncHandler(async (req, res) => {
  const scopeIds = await getScopeUserIds(req.user);
  const users = await getTeam(req.user, scopeIds);
  return res.json({ data: users.map(safe) });
});

export const assignable = asyncHandler(async (req, res) => {
  const scopeIds = await getScopeUserIds(req.user);
  const users = await getAssignableUsers(req.user, scopeIds);
  return res.json({ data: users.map(safe) });
});
