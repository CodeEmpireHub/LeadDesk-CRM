import { withRequiredTransaction } from '../../utils/dbTransaction.js';
import { Task } from '../../models/Task.js';
import { Deal } from '../../models/Deal.js';
import { Customer } from '../../models/Customer.js';
import { User } from '../../models/User.js';
import { Lead } from '../../models/Lead.js';
import { normalizeEmail } from '../../utils/helpers.js';
import { conflict, forbidden, notFound, unprocessable } from '../../utils/AppError.js';
import { logActivity } from '../activity/activity.service.js';

async function assertManagerRelationship(role, managerId, session = null) {
  if (role === 'EMPLOYEE') {
    if (!managerId) {
      throw unprocessable('MANAGER_REQUIRED', 'Employees must report to a manager. Select a manager.');
    }
    const manager = await User.findById(managerId).session(session);
    if (!manager || manager.role !== 'MANAGER' || !manager.active) {
      throw unprocessable('INVALID_MANAGER', 'The selected manager is not an active manager.');
    }
    return managerId;
  }
  // Admins/Managers have no manager in v1.
  return null;
}

export async function createUser(actor, body) {
  const email = normalizeEmail(body.email);
  const existing = await User.findOne({ email });
  if (existing) throw conflict('DUPLICATE_EMAIL', 'A user with this email already exists.');
  const managerId = await assertManagerRelationship(body.role, body.managerId || null);
  const passwordHash = await User.hashPassword(body.password);
  const user = await User.create({
    name: body.name.trim(),
    email,
    passwordHash,
    role: body.role,
    managerId,
    active: true,
  });
  return user;
}

export async function updateUser(actor, targetId, body) {
  const passwordHash = body.password ? await User.hashPassword(body.password) : null;
  return withRequiredTransaction(async (session) => {
    const target = await User.findById(targetId).session(session);
    if (!target) throw notFound('User not found.');
    const isSelf = String(actor._id) === String(target._id);
    if (isSelf && (body.active === false || (body.role && body.role !== target.role))) {
      throw forbidden('You cannot deactivate your own account or change your own role.');
    }
    const nextRole = body.role || target.role;
    const nextActive = body.active !== undefined ? body.active : target.active;
    let nextManagerId = target.managerId;
    if (body.role !== undefined || body.managerId !== undefined || (nextRole === 'EMPLOYEE' && nextActive && !target.active)) {
      if (nextRole === 'EMPLOYEE') {
        const wanted = body.managerId !== undefined ? body.managerId : target.managerId;
        nextManagerId = await assertManagerRelationship('EMPLOYEE', wanted ? String(wanted) : null, session);
      } else {
        nextManagerId = null;
      }
    }
    if (target.role === 'ADMIN' && target.active && (nextRole !== 'ADMIN' || !nextActive)) {
      const activeAdmins = await User.countDocuments({ role: 'ADMIN', active: true }).session(session);
      if (activeAdmins <= 1) throw conflict('LAST_ADMIN', 'You cannot deactivate or demote the last active administrator.');
    }
    if (target.role === 'MANAGER' && (nextRole !== 'MANAGER' || !nextActive)) {
      const reports = await User.countDocuments({ managerId: target._id, active: true }).session(session);
      if (reports > 0) throw conflict('MANAGER_HAS_REPORTS', 'Reassign this manager\'s reports to another active manager first.');
    }
    const leadFilter = { ownerId: target._id, archivedAt: null, status: { $nin: ['WON', 'LOST'] } };
    const ownedActiveLeads = target.active && !nextActive ? await Lead.countDocuments(leadFilter).session(session) : 0;
    let reassignmentTarget = null;
    if (ownedActiveLeads > 0) {
      if (!body.reassignToId) {
        throw conflict('REASSIGNMENT_REQUIRED', 'This user owns active leads. Reassign them to another active user before deactivating.', [
          { field: 'reassignToId', message: ownedActiveLeads + ' active lead(s) need a new owner.' },
        ]);
      }
      reassignmentTarget = await User.findById(body.reassignToId).session(session);
      if (!reassignmentTarget || !reassignmentTarget.active || String(reassignmentTarget._id) === String(target._id)) {
        throw unprocessable('INVALID_REASSIGNEE', 'Choose another active user to receive the leads.');
      }
    }

    if (body.name !== undefined) target.name = body.name.trim();
    target.role = nextRole;
    target.managerId = nextManagerId;
    target.active = nextActive;
    if (passwordHash) target.passwordHash = passwordHash;
    if (body.active === false || passwordHash) target.tokenVersion = (target.tokenVersion || 0) + 1;
    const saved = await target.save({ session });

    if (reassignmentTarget) {
      const leads = await Lead.find(leadFilter).session(session);
      for (const lead of leads) {
        const before = String(lead.ownerId);
        lead.ownerId = reassignmentTarget._id;
        await lead.save({ session });
        await Task.updateMany({ leadId: lead._id }, { ownerId: reassignmentTarget._id }, { session });
        await Deal.updateMany({ leadId: lead._id }, { ownerId: reassignmentTarget._id }, { session });
        await Customer.updateMany({ leadId: lead._id }, { ownerId: reassignmentTarget._id }, { session });
        await logActivity({
          leadId: lead._id, actorId: actor._id, type: 'LEAD_ASSIGNED',
          summary: 'Lead reassigned from ' + target.name + ' to ' + reassignmentTarget.name + ' because the previous owner was deactivated.',
          meta: { ownerId: { before, after: String(reassignmentTarget._id) } },
        }, session);
      }
    }
    return saved;
  });
}

export async function listUsers({ limit, skip }) {
  const [users, total] = await Promise.all([
    User.find().sort({ name: 1 }).skip(skip).limit(limit),
    User.countDocuments(),
  ]);
  return { users, total };
}

export async function getTeam(user, scopeIds) {
  if (user.role === 'ADMIN') {
    return User.find().sort({ role: 1, name: 1 }).lean();
  }
  // MANAGER: self + direct reports, safe fields only.
  return User.find({ _id: { $in: scopeIds } }).sort({ role: 1, name: 1 }).lean();
}
