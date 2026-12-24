import mongoose from 'mongoose';
import { Lead, LEAD_STATUSES } from '../../models/Lead.js';
import { Deal } from '../../models/Deal.js';
import { Task } from '../../models/Task.js';
import { Activity } from '../../models/Activity.js';
import { User } from '../../models/User.js';
import { buildLeadFilter } from '../leads/leads.service.js';
import { endOfIstDay, startOfIstDay, toCsv } from '../../utils/helpers.js';
import { unprocessable } from '../../utils/AppError.js';

/**
 * Metric definitions (FEATURES F6) - kept here so UI labels match exactly:
 * - Active leads: non-archived leads in non-terminal stages.
 * - Open pipeline value: sum of OPEN deals on non-archived scoped leads.
 * - Won revenue: sum of WON deals with wonAt in range (archived historical
 *   won deals stay included - only ownership scope is applied).
 * - Conversion rate: won / (won + lost) by Lead.closedAt in range; 0 if
 *   denominator is 0.
 * - Overdue tasks: PENDING, due < now, on non-archived scoped leads.
 * - Team performance is grouped by the lead's CURRENT owner.
 */
export function parseRange(query) {
  const now = new Date();
  let from = query.from ? new Date(query.from) : startOfIstDay(new Date(now.getTime() - 29 * 86400000));
  let to = query.to ? new Date(query.to) : endOfIstDay(now);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw unprocessable('INVALID_RANGE', 'Invalid date range.', [{ field: 'from', message: 'Use ISO dates' }]);
  }
  if (from > to) throw unprocessable('INVALID_RANGE', 'The from date must be before the to date.');
  // If a date-only `to` was supplied, treat it as the end of that IST day.
  if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)) to = endOfIstDay(to);
  return { from, to };
}

function scopeLeadMatch(scopeIds) {
  if (!scopeIds) return {};
  return { ownerId: { $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)) } };
}

async function scopedLeadIds(scopeIds, { nonArchivedOnly = false } = {}) {
  const filter = { ...scopeLeadMatch(scopeIds) };
  if (nonArchivedOnly) filter.archivedAt = null;
  const leads = await Lead.find(filter).select('_id ownerId').lean();
  return leads;
}

export async function getDashboardSummary(user, scopeIds, query) {
  const { from, to } = parseRange(query);
  const now = new Date();
  const leadMatch = scopeLeadMatch(scopeIds);

  const [activeLeads, byStatusRows, wonCount, lostCount, overdueCount] = await Promise.all([
    Lead.countDocuments({ ...leadMatch, archivedAt: null, status: { $nin: ['WON', 'LOST'] } }),
    Lead.aggregate([
      { $match: { ...leadMatch, archivedAt: null } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Lead.countDocuments({ ...leadMatch, status: 'WON', closedAt: { $gte: from, $lte: to } }),
    Lead.countDocuments({ ...leadMatch, status: 'LOST', closedAt: { $gte: from, $lte: to } }),
    (async () => {
      const leads = await scopedLeadIds(scopeIds, { nonArchivedOnly: true });
      return Task.countDocuments({
        leadId: { $in: leads.map((l) => l._id) },
        status: 'PENDING',
        dueAt: { $lt: now },
      });
    })(),
  ]);

  // Open pipeline (deals on non-archived scoped leads).
  const openPipelineRows = await Deal.aggregate([
    { $match: { stage: 'OPEN' } },
    { $lookup: { from: 'leads', localField: 'leadId', foreignField: '_id', as: 'lead' } },
    { $unwind: '$lead' },
    {
      $match: {
        'lead.archivedAt': null,
        ...(scopeIds ? { 'lead.ownerId': { $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)) } } : {}),
      },
    },
    { $group: { _id: null, total: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
  ]);
  const openPipelineValuePaise = openPipelineRows[0]?.total || 0;

  // Won revenue + monthly series (historical: archived leads included).
  const wonDealsMatch = { stage: 'WON', wonAt: { $gte: from, $lte: to } };
  const wonAgg = await Deal.aggregate([
    { $match: wonDealsMatch },
    { $lookup: { from: 'leads', localField: 'leadId', foreignField: '_id', as: 'lead' } },
    { $unwind: '$lead' },
    ...(scopeIds
      ? [{ $match: { 'lead.ownerId': { $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)) } } }]
      : []),
    { $group: { _id: null, total: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
  ]);
  const wonRevenuePaise = wonAgg[0]?.total || 0;
  const wonDealCount = wonAgg[0]?.count || 0;

  const monthlyRows = await Deal.aggregate([
    { $match: wonDealsMatch },
    { $lookup: { from: 'leads', localField: 'leadId', foreignField: '_id', as: 'lead' } },
    { $unwind: '$lead' },
    ...(scopeIds
      ? [{ $match: { 'lead.ownerId': { $in: scopeIds.map((id) => new mongoose.Types.ObjectId(id)) } } }]
      : []),
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$wonAt' } },
        total: { $sum: '$amountPaise' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const monthlyByKey = new Map(monthlyRows.map((r) => [r._id, r.total]));
  const monthlyRevenue = [];
  {
    const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
    const endMonth = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
    let guard = 0;
    while (cursor <= endMonth && guard < 24) {
      const key = cursor.toISOString().slice(0, 7);
      monthlyRevenue.push({ month: key, amountPaise: monthlyByKey.get(key) || 0 });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      guard += 1;
    }
  }

  const leadsByStatus = LEAD_STATUSES.map((status) => ({
    status,
    count: byStatusRows.find((r) => r._id === status)?.count || 0,
  }));

  // Today / overdue follow-up panels (Asia/Kolkata day).
  const scopedLeads = await scopedLeadIds(scopeIds, { nonArchivedOnly: true });
  const scopedLeadIdList = scopedLeads.map((l) => l._id);
  const [todayTasksRaw, overdueTasksRaw] = await Promise.all([
    Task.find({
      leadId: { $in: scopedLeadIdList }, status: 'PENDING',
      dueAt: { $gte: startOfIstDay(now), $lt: endOfIstDay(now) },
    }).populate('leadId', 'name company status').sort({ dueAt: 1 }).limit(10).lean(),
    Task.find({ leadId: { $in: scopedLeadIdList }, status: 'PENDING', dueAt: { $lt: now } })
      .populate('leadId', 'name company status').sort({ dueAt: 1 }).limit(10).lean(),
  ]);
  const serializeTask = (t) => ({
    id: String(t._id), title: t.title, dueAt: t.dueAt, status: t.status,
    leadId: t.leadId ? String(t.leadId._id) : null,
    lead: t.leadId ? { id: String(t.leadId._id), name: t.leadId.name, company: t.leadId.company, status: t.leadId.status } : null,
  });

  const recentActivityRaw = await Activity.find(
    scopeIds ? { leadId: { $in: scopedLeadIdList } } : {}
  )
    .populate('actorId', 'name role')
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();
  // Activity on archived leads of scoped owners is intentionally included
  // for admins/managers via lead lookup when scopeIds is null; for scoped
  // users we used non-archived ids above — widen with all scoped leads:
  let recentActivity = recentActivityRaw;
  if (scopeIds) {
    const allScoped = await scopedLeadIds(scopeIds);
    recentActivity = await Activity.find({ leadId: { $in: allScoped.map((l) => l._id) } })
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
  }

  const teamPerformance = ['ADMIN', 'MANAGER'].includes(user.role)
    ? await getTeamPerformance(user, scopeIds, { from, to })
    : [];

  const denominator = wonCount + lostCount;
  return {
    range: { from: from.toISOString(), to: to.toISOString() },
    activeLeads,
    openPipelineValuePaise,
    wonRevenuePaise,
    wonDealCount,
    wonCount,
    lostCount,
    conversionRate: denominator ? Number((wonCount / denominator).toFixed(4)) : 0,
    conversionDenominator: denominator,
    overdueTasks: overdueCount,
    leadsByStatus,
    monthlyRevenue,
    todayTasks: todayTasksRaw.map(serializeTask),
    overdueTaskList: overdueTasksRaw.map(serializeTask),
    recentActivity: recentActivity.map((a) => ({
      id: String(a._id),
      type: a.type,
      summary: a.summary,
      leadId: a.leadId ? String(a.leadId) : null,
      actor: a.actorId ? { id: String(a.actorId._id), name: a.actorId.name, role: a.actorId.role } : null,
      createdAt: a.createdAt,
    })),
    teamPerformance,
  };
}

export async function getTeamPerformance(user, scopeIds, range) {
  const { from, to } = range || parseRange({});
  const now = new Date();
  // Candidate owners: scoped users (admin -> all users owning leads).
  let ownerUsers;
  if (user.role === 'ADMIN') {
    const ownerIds = await Lead.distinct('ownerId');
    ownerUsers = await User.find({ _id: { $in: ownerIds } }).select('name email role managerId').lean();
  } else {
    ownerUsers = await User.find({ _id: { $in: scopeIds } }).select('name email role managerId').lean();
  }
  const ownerIdList = ownerUsers.map((u) => u._id);
  if (!ownerIdList.length) return [];

  const [leadGroups, wonGroups, openGroups, overdueTasks] = await Promise.all([
    Lead.aggregate([
      { $match: { ownerId: { $in: ownerIdList }, archivedAt: null } },
      { $group: { _id: '$ownerId', activeLeads: { $sum: { $cond: [{ $in: ['$status', ['WON', 'LOST']] }, 0, 1] } }, totalLeads: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: { ownerId: { $in: ownerIdList }, closedAt: { $gte: from, $lte: to } } },
      { $group: { _id: { owner: '$ownerId', status: '$status' }, count: { $sum: 1 } } },
    ]),
    Deal.aggregate([
      { $match: { stage: 'OPEN' } },
      { $lookup: { from: 'leads', localField: 'leadId', foreignField: '_id', as: 'lead' } },
      { $unwind: '$lead' },
      { $match: { 'lead.archivedAt': null, 'lead.ownerId': { $in: ownerIdList } } },
      { $group: { _id: '$lead.ownerId', total: { $sum: '$amountPaise' } } },
    ]),
    (async () => {
      const leads = await Lead.find({ ownerId: { $in: ownerIdList }, archivedAt: null }).select('_id ownerId').lean();
      const byLead = new Map(leads.map((l) => [String(l._id), String(l.ownerId)]));
      const tasks = await Task.find({ leadId: { $in: leads.map((l) => l._id) }, status: 'PENDING', dueAt: { $lt: now } }).lean();
      const counts = new Map();
      for (const t of tasks) {
        const owner = byLead.get(String(t.leadId));
        if (owner) counts.set(owner, (counts.get(owner) || 0) + 1);
      }
      return counts;
    })(),
  ]);

  // Won revenue by current lead owner in range.
  const wonRevenueGroups = await Deal.aggregate([
    { $match: { stage: 'WON', wonAt: { $gte: from, $lte: to } } },
    { $lookup: { from: 'leads', localField: 'leadId', foreignField: '_id', as: 'lead' } },
    { $unwind: '$lead' },
    { $match: { 'lead.ownerId': { $in: ownerIdList } } },
    { $group: { _id: '$lead.ownerId', total: { $sum: '$amountPaise' } } },
  ]);

  const byOwner = new Map();
  const ensure = (id) => {
    const key = String(id);
    if (!byOwner.has(key)) {
      byOwner.set(key, {
        ownerId: key, activeLeads: 0, totalLeads: 0, wonCount: 0, lostCount: 0,
        openPipelineValuePaise: 0, wonRevenuePaise: 0, overdueTasks: 0,
      });
    }
    return byOwner.get(key);
  };
  for (const u of ownerUsers) ensure(u._id);
  for (const g of leadGroups) Object.assign(ensure(g._id), { activeLeads: g.activeLeads, totalLeads: g.totalLeads });
  for (const g of wonGroups) {
    const row = ensure(g._id.owner);
    if (g._id.status === 'WON') row.wonCount = g.count;
    if (g._id.status === 'LOST') row.lostCount = g.count;
  }
  for (const g of openGroups) ensure(g._id).openPipelineValuePaise = g.total;
  for (const g of wonRevenueGroups) ensure(g._id).wonRevenuePaise = g.total;
  for (const [owner, count] of overdueTasks.entries()) ensure(owner).overdueTasks = count;

  const userById = new Map(ownerUsers.map((u) => [String(u._id), u]));
  return [...byOwner.values()]
    .map((row) => ({
      ...row,
      ownerName: userById.get(row.ownerId)?.name || 'Unknown',
      ownerEmail: userById.get(row.ownerId)?.email || '',
      role: userById.get(row.ownerId)?.role || '',
    }))
    .sort((a, b) => b.wonRevenuePaise - a.wonRevenuePaise || a.ownerName.localeCompare(b.ownerName));
}

export async function exportLeadsCsv(user, scopeIds, query) {
  const filter = buildLeadFilter(user, scopeIds, { ...query, archived: query.archived || undefined });
  const leads = await Lead.find(filter)
    .populate('ownerId', 'name email role')
    .sort({ createdAt: -1 })
    .limit(5000)
    .lean();
  const rows = [
    ['Lead Name', 'Company', 'Email', 'Phone', 'Status', 'Priority', 'Source', 'Owner', 'Estimated Value (INR)', 'Created At', 'Updated At'],
    ...leads.map((l) => [
      l.name, l.company, l.email || '', l.phone || '', l.status, l.priority, l.source,
      l.ownerId?.name || '', (l.estimatedValuePaise / 100).toFixed(2),
      l.createdAt?.toISOString?.() || '', l.updatedAt?.toISOString?.() || '',
    ]),
  ];
  return toCsv(rows);
}
