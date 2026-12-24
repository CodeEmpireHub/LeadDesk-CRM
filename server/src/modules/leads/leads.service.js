import mongoose from 'mongoose';
import { Lead, LEAD_STATUSES, TERMINAL_STATUSES } from '../../models/Lead.js';
import { Deal } from '../../models/Deal.js';
import { Customer } from '../../models/Customer.js';
import { Task } from '../../models/Task.js';
import { User } from '../../models/User.js';
import { logActivity } from '../activity/activity.service.js';
import { escapeRegExp, normalizeEmail, parsePagination, parseSort } from '../../utils/helpers.js';
import { canAccessOwner, validateAssignableOwner } from '../../utils/scope.js';
import { conflict, forbidden, notFound, unprocessable } from '../../utils/AppError.js';
import { withRequiredTransaction } from '../../utils/dbTransaction.js';

const STATUS_ORDER = { NEW: 0, CONTACTED: 1, QUALIFIED: 2, PROPOSAL: 3, WON: 4, LOST: 5 };
const SORTABLE = ['createdAt', 'updatedAt', 'estimatedValuePaise', 'name', 'status', 'priority'];

// ---------- helpers ----------

export async function getLeadInScope(user, scopeIds, id) {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) throw notFound('Lead not found.');
  const lead = await Lead.findById(id);
  if (!lead) throw notFound('Lead not found.');
  if (!canAccessOwner(user, scopeIds, lead.ownerId)) throw notFound('Lead not found.');
  return lead;
}

function assertValidEnumFilter(value, allowed, field) {
  if (value !== undefined && !allowed.includes(value)) {
    throw unprocessable('INVALID_FILTER', `Invalid ${field} filter.`, [{ field, message: 'Unsupported value' }]);
  }
}

export function buildLeadFilter(user, scopeIds, query) {
  assertValidEnumFilter(query.status, LEAD_STATUSES, 'status');
  assertValidEnumFilter(query.priority, ['LOW', 'MEDIUM', 'HIGH'], 'priority');
  assertValidEnumFilter(query.source, ['WEBSITE', 'REFERRAL', 'EMAIL', 'PHONE', 'OTHER'], 'source');

  const conditions = [];
  if (scopeIds) conditions.push({ ownerId: { $in: scopeIds } });
  if (query.ownerId) {
    if (scopeIds && !scopeIds.includes(String(query.ownerId))) {
      conditions.push({ _id: { $exists: false } }); // out-of-scope filter -> empty result
    } else {
      conditions.push({ ownerId: query.ownerId });
    }
  }
  if (query.status) conditions.push({ status: query.status });
  if (query.priority) conditions.push({ priority: query.priority });
  if (query.source) conditions.push({ source: query.source });
  if (query.search) {
    const rx = new RegExp(escapeRegExp(query.search.slice(0, 100)), 'i');
    conditions.push({ $or: [{ name: rx }, { company: rx }, { email: rx }] });
  }
  if (query.archived === 'true') {
    if (!['ADMIN', 'MANAGER'].includes(user.role)) throw forbidden('Only admins and managers can view archived leads.');
    conditions.push({ archivedAt: { $ne: null } });
  } else {
    conditions.push({ archivedAt: null });
  }
  if (query.from || query.to) {
    const range = {};
    if (query.from) range.$gte = new Date(query.from);
    if (query.to) range.$lte = new Date(query.to);
    if (range.$gte && Number.isNaN(range.$gte.getTime())) throw unprocessable('INVALID_FILTER', 'Invalid from date.');
    if (range.$lte && Number.isNaN(range.$lte.getTime())) throw unprocessable('INVALID_FILTER', 'Invalid to date.');
    conditions.push({ createdAt: range });
  }
  return conditions.length ? { $and: conditions } : {};
}

export async function enrichLeads(leads) {
  const ids = leads.map((l) => l._id);
  if (!ids.length) return leads;
  const [tasks, deals] = await Promise.all([
    Task.find({ leadId: { $in: ids }, status: 'PENDING' }).sort({ dueAt: 1 }).select('leadId dueAt').lean(),
    Deal.find({ leadId: { $in: ids } }).select('leadId amountPaise stage title').lean(),
  ]);
  const nextByLead = new Map();
  for (const t of tasks) {
    const k = String(t.leadId);
    if (!nextByLead.has(k)) nextByLead.set(k, t.dueAt);
  }
  const dealByLead = new Map(deals.map((d) => [String(d.leadId), d]));
  return leads.map((lead) => {
    const owner = lead.ownerId && typeof lead.ownerId === 'object' ? lead.ownerId : null;
    const deal = dealByLead.get(String(lead._id)) || null;
    return {
      ...lead,
      id: String(lead._id),
      ownerId: owner ? String(owner._id) : String(lead.ownerId),
      owner: owner ? { id: String(owner._id), name: owner.name, email: owner.email, role: owner.role } : null,
      createdBy: lead.createdBy ? String(lead.createdBy._id || lead.createdBy) : null,
      nextFollowUpAt: nextByLead.get(String(lead._id)) || null,
      deal: deal ? { id: String(deal._id), title: deal.title, amountPaise: deal.amountPaise, stage: deal.stage } : null,
    };
  });
}

export async function listLeads(user, scopeIds, query) {
  const pg = parsePagination(query);
  const filter = buildLeadFilter(user, scopeIds, query);
  const sort = parseSort(query, SORTABLE, { createdAt: -1 });
  const [leads, total] = await Promise.all([
    Lead.find(filter).populate('ownerId', 'name email role').sort(sort).skip(pg.skip).limit(pg.limit).lean(),
    Lead.countDocuments(filter),
  ]);
  return { data: await enrichLeads(leads), meta: { ...pg, total, totalPages: Math.max(1, Math.ceil(total / pg.limit)) } };
}

export async function getLeadDetail(user, scopeIds, id) {
  const lead = await getLeadInScope(user, scopeIds, id);
  const [populated] = await enrichLeads([
    await Lead.findById(lead._id).populate('ownerId', 'name email role').lean(),
  ]);
  return populated;
}

async function assertEmailAvailable(email, exceptLeadId = null) {
  if (!email) return;
  const existing = await Lead.findOne({ email }).select('_id archivedAt');
  if (existing && String(existing._id) !== String(exceptLeadId || '')) {
    const archived = Boolean(existing.archivedAt);
    throw conflict(
      'DUPLICATE_EMAIL',
      archived
        ? 'An archived lead with this email already exists. Ask an admin or manager to restore it instead of creating a duplicate.'
        : 'A lead with this email already exists.',
      [{ field: 'email', message: archived ? 'Archived lead exists — restore it instead.' : 'Duplicate email.' }]
    );
  }
}

// ---------- create / update ----------

export async function createLead(user, scopeIds, body) {
  const email = normalizeEmail(body.email || '');
  const phone = (body.phone || '').trim();
  if (!email && !phone) {
    throw unprocessable('CONTACT_REQUIRED', 'Provide at least an email or a phone number.', [
      { field: 'email', message: 'Email or phone is required' },
    ]);
  }
  await assertEmailAvailable(email);

  let ownerId = user._id;
  if (body.ownerId) {
    if (user.role === 'EMPLOYEE' && String(body.ownerId) !== String(user._id)) {
      throw forbidden('Employees can only create leads assigned to themselves.');
    }
    const candidate = await validateAssignableOwner(user, scopeIds, body.ownerId);
    if (!candidate) throw unprocessable('INVALID_OWNER', 'The selected owner is not available for assignment.', [
      { field: 'ownerId', message: 'Owner is inactive or outside your team' },
    ]);
    ownerId = candidate._id;
  }

  let lead;
  try {
    lead = await Lead.create({
      name: body.name.trim(),
      company: (body.company || '').trim(),
      ...(email ? { email } : {}),
      phone,
      source: body.source || 'OTHER',
      priority: body.priority || 'MEDIUM',
      estimatedValuePaise: body.estimatedValuePaise ?? 0,
      ownerId,
      createdBy: user._id,
      status: 'NEW',
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw conflict('DUPLICATE_EMAIL', 'A lead with this email already exists.');
    }
    throw err;
  }
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'LEAD_CREATED',
    summary: `Lead created by ${user.name}`,
    meta: { status: 'NEW', ownerId: String(ownerId) },
  });
  return getLeadDetail(user, await ownerScopeFor(user, ownerId), lead._id).catch(() => enrichOne(lead));
}

// After creation the creator may not be in scope of a lead owned by someone
// else (e.g. admin creates for an employee -> still in scope). Helper kept
// simple: try scoped detail, fall back to the raw enriched record.
async function ownerScopeFor(user, ownerId) {
  if (user.role === 'ADMIN') return null;
  return [String(user._id), String(ownerId)];
}
async function enrichOne(lead) {
  const [one] = await enrichLeads([lead.toObject ? lead.toObject() : lead]);
  return one;
}

export async function updateLead(user, scopeIds, id, body) {
  const lead = await getLeadInScope(user, scopeIds, id);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before editing it.');
  const next = {
    name: body.name !== undefined ? body.name.trim() : lead.name,
    company: body.company !== undefined ? body.company.trim() : lead.company,
    email: body.email !== undefined ? normalizeEmail(body.email) : (lead.email || ''),
    phone: body.phone !== undefined ? body.phone.trim() : lead.phone,
    source: body.source !== undefined ? body.source : lead.source,
    priority: body.priority !== undefined ? body.priority : lead.priority,
    estimatedValuePaise:
      body.estimatedValuePaise !== undefined ? body.estimatedValuePaise : lead.estimatedValuePaise,
  };
  if (!next.email && !next.phone) {
    throw unprocessable('CONTACT_REQUIRED', 'A lead needs at least an email or a phone number.', [
      { field: 'email', message: 'Email or phone is required' },
    ]);
  }
  if (next.email !== (lead.email || '')) await assertEmailAvailable(next.email, lead._id);

  const diff = {};
  for (const key of Object.keys(next)) {
    if (String(next[key] ?? '') !== String(lead[key] ?? '')) {
      diff[key] = { before: lead[key] ?? '', after: next[key] };
    }
  }
  if (!Object.keys(diff).length) return getLeadDetail(user, scopeIds, lead._id);

  Object.assign(lead, next);
  if (!next.email) lead.email = undefined;
  try {
    await lead.save();
  } catch (err) {
    if (err && err.code === 11000) throw conflict('DUPLICATE_EMAIL', 'A lead with this email already exists.');
    throw err;
  }
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'LEAD_UPDATED',
    summary: `Lead updated: ${Object.keys(diff).join(', ')}`,
    meta: diff,
  });
  return getLeadDetail(user, scopeIds, lead._id);
}

// ---------- assignment / archive ----------

export async function assignLead(user, scopeIds, id, ownerId) {
  if (user.role === 'EMPLOYEE') throw forbidden('Employees cannot reassign leads.');
  const lead = await getLeadInScope(user, scopeIds, id);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before reassigning it.');
  if (String(lead.ownerId) === String(ownerId)) {
    throw conflict('ALREADY_ASSIGNED', 'This lead already belongs to that owner.');
  }
  const candidate = await validateAssignableOwner(user, scopeIds, ownerId);
  if (!candidate) {
    throw unprocessable('INVALID_OWNER', 'The selected owner is inactive or outside your team.', [
      { field: 'ownerId', message: 'Choose an active user in your team' },
    ]);
  }
  const before = String(lead.ownerId);
  const beforeUser = await User.findById(before).select('name').lean();
  await withRequiredTransaction(async (session) => {
    const updated = await Lead.findOneAndUpdate(
      { _id: lead._id, ownerId: lead.ownerId, archivedAt: null },
      { $set: { ownerId: candidate._id } }, { session, new: true }
    );
    if (!updated) throw conflict('LEAD_CHANGED', 'This lead changed while you were editing it. Refresh and try again.');
    // Sequential inside a transaction; parallel operations on one session are unsupported.
    await Task.updateMany({ leadId: lead._id }, { ownerId: candidate._id }, { session });
    await Deal.updateMany({ leadId: lead._id }, { ownerId: candidate._id }, { session });
    await Customer.updateMany({ leadId: lead._id }, { ownerId: candidate._id }, { session });
    await logActivity({
      leadId: lead._id, actorId: user._id, type: 'LEAD_ASSIGNED',
      summary: `Lead assigned from ${beforeUser?.name || 'previous owner'} to ${candidate.name}`,
      meta: { ownerId: { before, after: String(candidate._id) } },
    }, session);
  });
  // The actor (manager/admin) remains in scope; for managers scope is
  // recomputed from team membership, which now includes the new owner.
  const freshScope = user.role === 'ADMIN' ? null : scopeIds;
  return getLeadDetail(user, freshScope, lead._id);
}

export async function setArchived(user, scopeIds, id, archived) {
  if (user.role === 'EMPLOYEE') throw forbidden('Only admins and managers can archive or restore leads.');
  const lead = await getLeadInScope(user, scopeIds, id);
  if (archived && lead.archivedAt) throw conflict('ALREADY_ARCHIVED', 'This lead is already archived.');
  if (!archived && !lead.archivedAt) throw conflict('NOT_ARCHIVED', 'This lead is not archived.');
  lead.archivedAt = archived ? new Date() : null;
  await lead.save();
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: archived ? 'LEAD_ARCHIVED' : 'LEAD_RESTORED',
    summary: archived ? `Lead archived by ${user.name}` : `Lead restored by ${user.name}`,
    meta: {},
  });
  return getLeadDetail(user, scopeIds, lead._id);
}

// ---------- pipeline transitions ----------

export function assertTransitionAllowed(user, lead, nextStatus, reason) {
  const current = lead.status;
  const cleanReason = (reason || '').trim();
  if (current === nextStatus) {
    throw conflict('INVALID_TRANSITION', `Lead is already ${current}.`);
  }
  if (TERMINAL_STATUSES.includes(current)) {
    throw conflict('INVALID_TRANSITION', `A ${current} lead cannot be moved. Terminal leads cannot be reopened in LeadDesk v1.`);
  }
  if (nextStatus === 'LOST') {
    if (cleanReason.length < 3) {
      throw unprocessable('LOSS_REASON_REQUIRED', 'Provide a short reason when marking a lead as lost.', [
        { field: 'reason', message: 'Loss reason is required' },
      ]);
    }
    return;
  }
  if (nextStatus === 'WON') {
    if (current !== 'PROPOSAL') {
      throw conflict('INVALID_TRANSITION', 'Only a PROPOSAL lead can be won. Move the lead through QUALIFIED → PROPOSAL first.');
    }
    return; // deal checks happen inside the conversion transaction
  }
  const diff = STATUS_ORDER[nextStatus] - STATUS_ORDER[current];
  if (diff === 1) return; // normal forward step (any in-scope role)
  if (diff === -1 && !TERMINAL_STATUSES.includes(nextStatus)) {
    if (!['ADMIN', 'MANAGER'].includes(user.role)) {
      throw forbidden('Only admins and managers can move a lead backwards, with a reason.');
    }
    if (cleanReason.length < 3) {
      throw unprocessable('REASON_REQUIRED', 'Provide a reason when moving a lead backwards.', [
        { field: 'reason', message: 'Backward movement requires a reason' },
      ]);
    }
    return;
  }
  throw conflict('INVALID_TRANSITION', `Cannot move a lead from ${current} to ${nextStatus}. Stages must move one step at a time.`);
}

export async function transitionLead(user, scopeIds, id, { status: nextStatus, reason }) {
  const lead = await getLeadInScope(user, scopeIds, id);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before changing its stage.');
  assertTransitionAllowed(user, lead, nextStatus, reason);
  const cleanReason = (reason || '').trim();

  if (nextStatus === 'WON') return winLead(user, lead);
  if (nextStatus === 'LOST') return loseLead(user, lead, cleanReason);

  const before = lead.status;
  const updated = await Lead.findOneAndUpdate(
    { _id: lead._id, status: before, ownerId: lead.ownerId, archivedAt: null },
    { $set: { status: nextStatus } }, { new: true }
  );
  if (!updated) throw conflict('LEAD_CHANGED', 'This lead changed while you were editing it. Refresh and try again.');
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'STATUS_CHANGED',
    summary: `Status changed from ${before} to ${nextStatus}${cleanReason ? ` — ${cleanReason}` : ''}`,
    meta: { status: { before, after: nextStatus }, ...(cleanReason ? { reason: cleanReason } : {}) },
  });
  return getLeadDetail(user, scopeIds, lead._id);
}

async function loseLead(user, lead, reason) {
  const before = lead.status;
  await withRequiredTransaction(async (session) => {
    const fresh = await Lead.findById(lead._id).session(session);
    if (!fresh || fresh.archivedAt || String(fresh.ownerId) !== String(lead.ownerId) || fresh.status !== before || TERMINAL_STATUSES.includes(fresh.status)) {
      throw conflict('INVALID_TRANSITION', 'This lead changed or is already closed. Refresh and try again.');
    }
    fresh.status = 'LOST';
    fresh.lostReason = reason;
    fresh.closedAt = new Date();
    await fresh.save({ session });
    const deal = await Deal.findOne({ leadId: fresh._id }).session(session);
    if (deal && deal.stage === 'OPEN') {
      deal.stage = 'LOST';
      deal.lostReason = reason;
      await deal.save({ session });
      await logActivity(
        { leadId: fresh._id, actorId: user._id, type: 'DEAL_LOST', summary: `Deal marked lost — ${reason}`, meta: { reason } },
        session
      );
    }
    await logActivity(
      {
        leadId: fresh._id,
        actorId: user._id,
        type: 'STATUS_CHANGED',
        summary: `Status changed from ${before} to LOST — ${reason}`,
        meta: { status: { before, after: 'LOST' }, reason },
      },
      session
    );
  });
  const [detail] = await enrichLeads([(await Lead.findById(lead._id).populate('ownerId', 'name email role').lean())]);
  return detail;
}

async function winLead(user, lead) {
  // Atomic conversion: lead WON + deal WON + exactly one Customer + audit.
  // Customer.leadId is unique, so concurrent double-wins cannot duplicate.
  await withRequiredTransaction(async (session) => {
    const fresh = await Lead.findById(lead._id).session(session);
    if (!fresh) throw notFound('Lead not found.');
    if (fresh.archivedAt || String(fresh.ownerId) !== String(lead.ownerId) || fresh.status !== 'PROPOSAL') {
      throw conflict('INVALID_TRANSITION', 'Only a PROPOSAL lead can be won.');
    }
    const deal = await Deal.findOne({ leadId: fresh._id }).session(session);
    if (!deal) {
      throw unprocessable('DEAL_REQUIRED', 'Create an open deal with a positive amount before marking this lead as won.', [
        { field: 'deal', message: 'An open deal is required to win a lead' },
      ]);
    }
    if (deal.stage !== 'OPEN' || !(deal.amountPaise > 0)) {
      throw unprocessable('DEAL_REQUIRED', 'This lead needs a valid open deal before it can be won.');
    }
    const existingCustomer = await Customer.findOne({ leadId: fresh._id }).session(session);
    if (existingCustomer) {
      throw conflict('ALREADY_CONVERTED', 'This lead has already been converted to a customer.');
    }
    const now = new Date();
    fresh.status = 'WON';
    fresh.closedAt = now;
    await fresh.save({ session });

    let customer;
    try {
      [customer] = await Customer.create(
        [{
          leadId: fresh._id,
          name: fresh.name,
          company: fresh.company || '',
          email: fresh.email || '',
          phone: fresh.phone || '',
          ownerId: fresh.ownerId,
          convertedAt: now,
        }],
        { session }
      );
    } catch (err) {
      if (err && err.code === 11000) {
        throw conflict('ALREADY_CONVERTED', 'This lead has already been converted to a customer.');
      }
      throw err;
    }
    deal.stage = 'WON';
    deal.wonAt = now;
    deal.customerId = customer._id;
    deal.ownerId = fresh.ownerId;
    await deal.save({ session });

    await logActivity(
      { leadId: fresh._id, actorId: user._id, type: 'STATUS_CHANGED', summary: 'Status changed from PROPOSAL to WON', meta: { status: { before: 'PROPOSAL', after: 'WON' } } },
      session
    );
    await logActivity(
      { leadId: fresh._id, actorId: user._id, type: 'DEAL_WON', summary: `Deal won for ₹${(deal.amountPaise / 100).toLocaleString('en-IN')}`, meta: { amountPaise: deal.amountPaise } },
      session
    );
    await logActivity(
      { leadId: fresh._id, actorId: user._id, type: 'CUSTOMER_CONVERTED', summary: 'Lead converted to customer', meta: { customerId: String(customer._id) } },
      session
    );
  });
  const [detail] = await enrichLeads([(await Lead.findById(lead._id).populate('ownerId', 'name email role').lean())]);
  return detail;
}
