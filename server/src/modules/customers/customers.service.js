import mongoose from 'mongoose';
import { Customer } from '../../models/Customer.js';
import { Lead } from '../../models/Lead.js';
import { Deal } from '../../models/Deal.js';
import { escapeRegExp, parsePagination, parseSort } from '../../utils/helpers.js';
import { canAccessOwner } from '../../utils/scope.js';
import { notFound } from '../../utils/AppError.js';

function serialize(customer) {
  const lead = customer.leadId && typeof customer.leadId === 'object' ? customer.leadId : null;
  const owner = customer.ownerId && typeof customer.ownerId === 'object' ? customer.ownerId : null;
  return {
    ...customer,
    id: String(customer._id),
    leadId: lead ? String(lead._id) : String(customer.leadId),
    lead: lead
      ? { id: String(lead._id), name: lead.name, company: lead.company, status: lead.status, email: lead.email, phone: lead.phone }
      : null,
    ownerId: owner ? String(owner._id) : String(customer.ownerId),
    owner: owner ? { id: String(owner._id), name: owner.name } : null,
  };
}

function populate(query) {
  return query.populate('leadId', 'name company status email phone').populate('ownerId', 'name');
}

export async function listCustomers(user, scopeIds, query) {
  const pg = parsePagination(query);
  const conditions = [];
  // Scope follows the linked lead's current owner.
  const leadQuery = scopeIds ? { ownerId: { $in: scopeIds } } : {};
  const leads = await Lead.find(leadQuery).select('_id').lean();
  conditions.push({ leadId: { $in: leads.map((l) => l._id) } });
  if (query.search) {
    const rx = new RegExp(escapeRegExp(String(query.search).slice(0, 100)), 'i');
    conditions.push({ $or: [{ name: rx }, { company: rx }, { email: rx }] });
  }
  const filter = { $and: conditions };
  const sort = parseSort(query, ['convertedAt', 'createdAt', 'name'], { convertedAt: -1 });
  const [customers, total] = await Promise.all([
    populate(Customer.find(filter).sort(sort).skip(pg.skip).limit(pg.limit)).lean(),
    Customer.countDocuments(filter),
  ]);
  const serialized = await Promise.all(
    customers.map(async (c) => {
      const deal = await Deal.findOne({ leadId: c.leadId?._id || c.leadId }).select('amountPaise wonAt stage').lean();
      return { ...serialize(c), deal: deal ? { amountPaise: deal.amountPaise, wonAt: deal.wonAt, stage: deal.stage } : null, wonValuePaise: deal?.amountPaise || 0 };
    })
  );
  return { data: serialized, meta: { ...pg, total, totalPages: Math.max(1, Math.ceil(total / pg.limit)) } };
}

export async function getCustomer(user, scopeIds, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw notFound('Customer not found.');
  const customer = await populate(Customer.findById(id)).lean();
  if (!customer) throw notFound('Customer not found.');
  const lead = customer.leadId;
  if (!lead || !canAccessOwner(user, scopeIds, lead.ownerId?._id || lead.ownerId)) {
    // lead.ownerId was not populated above; re-check with a direct lookup.
    const raw = await Lead.findById(customer.leadId).select('ownerId').lean();
    if (!raw || !canAccessOwner(user, scopeIds, raw.ownerId)) throw notFound('Customer not found.');
  }
  if (!lead || !(lead.ownerId?._id || lead.ownerId)) {
    const raw = await Lead.findById(customer.leadId).select('ownerId').lean();
    if (!raw || !canAccessOwner(user, scopeIds, raw.ownerId)) throw notFound('Customer not found.');
  }
  const deal = await Deal.findOne({ leadId: customer.leadId._id || customer.leadId }).lean();
  return { ...serialize(customer), deal: deal ? { id: String(deal._id), title: deal.title, amountPaise: deal.amountPaise, stage: deal.stage, wonAt: deal.wonAt } : null, wonValuePaise: deal?.amountPaise || 0 };
}
