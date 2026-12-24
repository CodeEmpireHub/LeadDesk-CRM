import mongoose from 'mongoose';
import { Deal } from '../../models/Deal.js';
import { Lead } from '../../models/Lead.js';
import { logActivity } from '../activity/activity.service.js';
import { getLeadInScope } from '../leads/leads.service.js';
import { escapeRegExp, parsePagination, parseSort } from '../../utils/helpers.js';
import { canAccessOwner } from '../../utils/scope.js';
import { conflict, notFound, unprocessable } from '../../utils/AppError.js';

async function scopedLeadIds(scopeIds) {
  if (!scopeIds) return null;
  const leads = await Lead.find({ ownerId: { $in: scopeIds } }).select('_id').lean();
  return leads.map((l) => l._id);
}

export async function serializeDeal(deal) {
  const lead = deal.leadId && typeof deal.leadId === 'object' ? deal.leadId : null;
  const customer = deal.customerId && typeof deal.customerId === 'object' ? deal.customerId : null;
  const owner = deal.ownerId && typeof deal.ownerId === 'object' ? deal.ownerId : null;
  return {
    ...deal,
    id: String(deal._id),
    leadId: lead ? String(lead._id) : String(deal.leadId),
    lead: lead ? { id: String(lead._id), name: lead.name, company: lead.company, status: lead.status } : null,
    customerId: customer ? String(customer._id) : (deal.customerId ? String(deal.customerId) : null),
    customer: customer ? { id: String(customer._id), name: customer.name, company: customer.company } : null,
    ownerId: owner ? String(owner._id) : String(deal.ownerId),
    owner: owner ? { id: String(owner._id), name: owner.name } : null,
  };
}

function populateDeal(query) {
  return query
    .populate('leadId', 'name company status email phone')
    .populate('customerId', 'name company')
    .populate('ownerId', 'name');
}

export async function listDealsForLead(user, scopeIds, leadId) {
  const lead = await getLeadInScope(user, scopeIds, leadId);
  const deals = await populateDeal(Deal.find({ leadId: lead._id })).sort({ createdAt: -1 }).lean();
  return Promise.all(deals.map(serializeDeal));
}

export async function createDeal(user, scopeIds, leadId, body) {
  const lead = await getLeadInScope(user, scopeIds, leadId);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before adding a deal.');
  if (!['QUALIFIED', 'PROPOSAL'].includes(lead.status)) {
    throw unprocessable('DEAL_STAGE', 'A deal can be created only for a QUALIFIED or PROPOSAL lead.', [
      { field: 'lead', message: `Lead is currently ${lead.status}` },
    ]);
  }
  const existing = await Deal.findOne({ leadId: lead._id });
  if (existing) throw conflict('DEAL_EXISTS', 'This lead already has a deal. LeadDesk v1 allows one deal per lead.');

  let deal;
  try {
    // ownerId is derived from the lead - never trusted from the client.
    deal = await Deal.create({
      leadId: lead._id,
      title: body.title.trim(),
      amountPaise: body.amountPaise,
      stage: 'OPEN',
      ownerId: lead.ownerId,
    });
  } catch (err) {
    if (err && err.code === 11000) throw conflict('DEAL_EXISTS', 'This lead already has a deal.');
    throw err;
  }
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'DEAL_CREATED',
    summary: `Deal created: ${deal.title}`,
    meta: { amountPaise: deal.amountPaise, title: deal.title },
  });
  const [serialized] = await Promise.all([
    serializeDeal((await populateDeal(Deal.findById(deal._id)).lean())),
  ]);
  return serialized;
}

export async function listDeals(user, scopeIds, query) {
  const pg = parsePagination(query);
  if (query.stage && !['OPEN', 'WON', 'LOST'].includes(query.stage)) {
    throw unprocessable('INVALID_FILTER', 'Invalid stage filter.');
  }
  const leadIds = await scopedLeadIds(scopeIds);
  const conditions = [];
  if (leadIds) conditions.push({ leadId: { $in: leadIds } });
  if (query.stage) conditions.push({ stage: query.stage });
  if (query.search) {
    const rx = new RegExp(escapeRegExp(String(query.search).slice(0, 100)), 'i');
    const matchingLeads = await Lead.find({ $or: [{ name: rx }, { company: rx }] }).select('_id').lean();
    conditions.push({ $or: [{ title: rx }, { leadId: { $in: matchingLeads.map((l) => l._id) } }] });
  }
  if (query.from || query.to) {
    const range = {};
    if (query.from) range.$gte = new Date(query.from);
    if (query.to) range.$lte = new Date(query.to);
    conditions.push({ createdAt: range });
  }
  const filter = conditions.length ? { $and: conditions } : {};
  const sort = parseSort(query, ['createdAt', 'amountPaise', 'wonAt', 'title'], { createdAt: -1 });
  const [deals, total] = await Promise.all([
    populateDeal(Deal.find(filter).sort(sort).skip(pg.skip).limit(pg.limit)).lean(),
    Deal.countDocuments(filter),
  ]);
  return { data: await Promise.all(deals.map(serializeDeal)), meta: { ...pg, total, totalPages: Math.max(1, Math.ceil(total / pg.limit)) } };
}

export async function updateDeal(user, scopeIds, dealId, body) {
  if (!mongoose.Types.ObjectId.isValid(dealId)) throw notFound('Deal not found.');
  const deal = await Deal.findById(dealId);
  if (!deal) throw notFound('Deal not found.');
  const lead = await Lead.findById(deal.leadId);
  if (!lead || !canAccessOwner(user, scopeIds, lead.ownerId)) throw notFound('Deal not found.');
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before editing its quotation.');
  if (deal.stage !== 'OPEN') {
    throw conflict('DEAL_CLOSED', 'Closed deals cannot be edited. Use the lead pipeline to change the outcome.');
  }
  const diff = {};
  if (body.title !== undefined && body.title.trim() !== deal.title) diff.title = { before: deal.title, after: body.title.trim() };
  if (body.amountPaise !== undefined && body.amountPaise !== deal.amountPaise) diff.amountPaise = { before: deal.amountPaise, after: body.amountPaise };
  if (!Object.keys(diff).length) {
    const [s] = await Promise.all([serializeDeal(await populateDeal(Deal.findById(deal._id)).lean())]);
    return s;
  }
  if (diff.title) deal.title = diff.title.after;
  if (diff.amountPaise) deal.amountPaise = diff.amountPaise.after;
  await deal.save();
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'DEAL_UPDATED',
    summary: `Deal updated: ${Object.keys(diff).join(', ')}`,
    meta: diff,
  });
  const [s] = await Promise.all([serializeDeal(await populateDeal(Deal.findById(deal._id)).lean())]);
  return s;
}
