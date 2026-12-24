import { User } from '../models/User.js';

/**
 * Authorization scope — the heart of LeadDesk security.
 * - ADMIN: every record.
 * - MANAGER: self + direct reports (User.managerId === manager).
 * - EMPLOYEE: only their own records.
 * Scope is ALWAYS enforced on the server by deriving ids from the verified
 * session. Hiding a button in the UI is never treated as security.
 */
export async function getScopeUserIds(user) {
  if (!user) return [];
  if (user.role === 'ADMIN') return null; // null means "no restriction"
  const selfId = String(user._id);
  if (user.role === 'EMPLOYEE') return [selfId];
  // MANAGER
  const reports = await User.find({ managerId: user._id, role: 'EMPLOYEE' })
    .select('_id')
    .lean();
  return [selfId, ...reports.map((r) => String(r._id))];
}

export function canAccessOwner(user, scopeIds, ownerId) {
  if (!scopeIds) return true;
  return scopeIds.includes(String(ownerId));
}

// Mongo filter for "records I may see". Admin gets an empty filter (all).
export function scopeFilter(scopeIds, field = 'ownerId') {
  if (!scopeIds) return {};
  return { [field]: { $in: scopeIds } };
}

export async function getAssignableUsers(user, scopeIds) {
  const query = { active: true };
  if (user.role === 'MANAGER') {
    query._id = { $in: scopeIds };
  } else if (user.role === 'EMPLOYEE') {
    query._id = user._id;
  }
  // ADMIN: all active staff.
  return User.find(query).select('name email role managerId active').sort({ name: 1 }).lean();
}

export async function validateAssignableOwner(actor, scopeIds, candidateId) {
  if (!candidateId) return null;
  const candidate = await User.findById(candidateId);
  if (!candidate || !candidate.active) return null;
  if (actor.role === 'ADMIN') return candidate;
  if (scopeIds && scopeIds.includes(String(candidate._id))) return candidate;
  return null;
}
