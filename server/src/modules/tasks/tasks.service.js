import mongoose from 'mongoose';
import { Task } from '../../models/Task.js';
import { Lead } from '../../models/Lead.js';
import { logActivity } from '../activity/activity.service.js';
import { getLeadInScope } from '../leads/leads.service.js';
import { endOfIstDay, parsePagination, startOfIstDay } from '../../utils/helpers.js';
import { canAccessOwner } from '../../utils/scope.js';
import { conflict, notFound, unprocessable } from '../../utils/AppError.js';

function serialize(task) {
  const lead = task.leadId && typeof task.leadId === 'object' ? task.leadId : null;
  const owner = task.ownerId && typeof task.ownerId === 'object' ? task.ownerId : null;
  return {
    ...task,
    id: String(task._id),
    leadId: lead ? String(lead._id) : String(task.leadId),
    lead: lead ? { id: String(lead._id), name: lead.name, company: lead.company, status: lead.status } : null,
    ownerId: owner ? String(owner._id) : String(task.ownerId),
    owner: owner ? { id: String(owner._id), name: owner.name } : null,
    createdBy: task.createdBy ? String(task.createdBy._id || task.createdBy) : null,
  };
}

function populate(query) {
  return query.populate('leadId', 'name company status archivedAt').populate('ownerId', 'name');
}

async function assertFuture(dueAt) {
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) {
    throw unprocessable('VALIDATION_ERROR', 'Invalid due date.', [{ field: 'dueAt', message: 'Invalid date' }]);
  }
  if (due.getTime() <= Date.now()) {
    throw unprocessable('DUE_IN_PAST', 'Choose a future date and time for this follow-up.', [
      { field: 'dueAt', message: 'Due date must be in the future' },
    ]);
  }
  return due;
}

export async function createTask(user, scopeIds, body) {
  const lead = await getLeadInScope(user, scopeIds, body.leadId);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before scheduling a follow-up.');
  const dueAt = await assertFuture(body.dueAt);
  const task = await Task.create({
    leadId: lead._id,
    ownerId: lead.ownerId, // derived from lead, never from client
    createdBy: user._id,
    title: body.title.trim(),
    dueAt,
    status: 'PENDING',
  });
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'TASK_CREATED',
    summary: `Follow-up scheduled: ${task.title}`,
    meta: { taskId: String(task._id), dueAt: task.dueAt.toISOString() },
  });
  return serialize(await populate(Task.findById(task._id)).lean());
}

export async function listTasks(user, scopeIds, query) {
  const pg = parsePagination(query);
  const conditions = [];
  // Access derived from each task's lead's CURRENT owner.
  const leadQuery = scopeIds ? { ownerId: { $in: scopeIds } } : {};
  const leads = await Lead.find(leadQuery).select('_id archivedAt').lean();
  const view = query.view || 'ALL';
  // Historical completed follow-ups stay visible even if their lead was later
  // archived; active views only include non-archived leads.
  const visibleLeads = view === 'COMPLETED' ? leads : leads.filter((l) => !l.archivedAt);
  const leadIds = visibleLeads.map((l) => l._id);
  const archivedLeadIds = new Set(leads.filter((l) => l.archivedAt).map((l) => String(l._id)));
  conditions.push({ leadId: { $in: leadIds } });

  const now = new Date();
  if (view === 'OVERDUE') conditions.push({ status: 'PENDING', dueAt: { $lt: now } });
  else if (view === 'TODAY') conditions.push({ status: 'PENDING', dueAt: { $gte: startOfIstDay(now), $lt: endOfIstDay(now) } });
  else if (view === 'UPCOMING') conditions.push({ status: 'PENDING', dueAt: { $gte: startOfIstDay(now) } });
  else if (view === 'COMPLETED') conditions.push({ status: 'COMPLETED' });
  else if (view !== 'ALL') throw unprocessable('INVALID_FILTER', 'Invalid task view.');

  if (query.status) conditions.push({ status: query.status });
  if (query.leadId) conditions.push({ leadId: query.leadId });

  const filter = { $and: conditions };
  const [tasks, total] = await Promise.all([
    populate(Task.find(filter).sort({ dueAt: 1, createdAt: -1 }).skip(pg.skip).limit(pg.limit)).lean(),
    Task.countDocuments(filter),
  ]);
  const data = tasks
    .map(serialize)
    .filter((t) => !(t.lead && t.lead.archivedAt) || view === 'COMPLETED' || view === 'ALL')
    .map((t) => {
      // Derived bucket for the UI (Asia/Kolkata business day).
      let bucket = 'UPCOMING';
      if (t.status === 'COMPLETED') bucket = 'COMPLETED';
      else if (new Date(t.dueAt) < now) bucket = 'OVERDUE';
      else if (new Date(t.dueAt) < endOfIstDay(now)) bucket = 'TODAY';
      return { ...t, bucket, leadArchived: Boolean(archivedLeadIds.has(String(t.leadId))) };
    });
  return { data, meta: { ...pg, total, totalPages: Math.max(1, Math.ceil(total / pg.limit)) } };
}

export async function updateTask(user, scopeIds, taskId, body) {
  if (!mongoose.Types.ObjectId.isValid(taskId)) throw notFound('Task not found.');
  const task = await Task.findById(taskId);
  if (!task) throw notFound('Task not found.');
  const lead = await Lead.findById(task.leadId);
  if (!lead || !canAccessOwner(user, scopeIds, lead.ownerId)) throw notFound('Task not found.');
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before editing a follow-up.');

  if (task.status === 'COMPLETED') {
    throw conflict('TASK_COMPLETED', 'Completed follow-ups cannot be edited or rescheduled in LeadDesk v1.');
  }

  const completing = body.status === 'COMPLETED';
  if (body.status === 'PENDING') {
    // Reopening is not part of MVP (and completed tasks are blocked above).
    throw unprocessable('VALIDATION_ERROR', 'Pending status cannot be set directly.', [
      { field: 'status', message: 'Use complete to finish a task' },
    ]);
  }

  const diff = {};
  if (body.title !== undefined && body.title.trim() !== task.title) {
    diff.title = { before: task.title, after: body.title.trim() };
  }
  if (body.dueAt !== undefined) {
    const dueAt = await assertFuture(body.dueAt);
    if (dueAt.getTime() !== new Date(task.dueAt).getTime()) {
      diff.dueAt = { before: new Date(task.dueAt).toISOString(), after: dueAt.toISOString() };
      task.dueAt = dueAt;
    }
  }
  if (completing) {
    task.status = 'COMPLETED';
    task.completedAt = new Date();
  }
  if (diff.title) task.title = diff.title.after;
  if (!completing && !Object.keys(diff).length) {
    return serialize(await populate(Task.findById(task._id)).lean());
  }
  await task.save();

  if (completing) {
    await logActivity({
      leadId: lead._id, actorId: user._id, type: 'TASK_COMPLETED',
      summary: `Follow-up completed: ${task.title}`,
      meta: { taskId: String(task._id), ...(diff.dueAt ? { rescheduledFrom: diff.dueAt.before } : {}) },
    });
  } else if (diff.dueAt) {
    await logActivity({
      leadId: lead._id, actorId: user._id, type: 'TASK_RESCHEDULED',
      summary: `Follow-up rescheduled: ${task.title}`,
      meta: { taskId: String(task._id), dueAt: diff.dueAt },
    });
  } else {
    await logActivity({
      leadId: lead._id, actorId: user._id, type: 'TASK_UPDATED',
      summary: `Follow-up updated: ${task.title}`, meta: { taskId: String(task._id), ...diff },
    });
  }
  return serialize(await populate(Task.findById(task._id)).lean());
}

export async function listTasksForLead(user, scopeIds, leadId) {
  const lead = await getLeadInScope(user, scopeIds, leadId);
  const tasks = await populate(Task.find({ leadId: lead._id }).sort({ dueAt: 1 })).lean();
  return tasks.map(serialize);
}
