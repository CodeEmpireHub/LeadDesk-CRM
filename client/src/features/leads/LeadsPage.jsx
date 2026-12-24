import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Eye, Pencil, Plus, RotateCcw } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import LeadForm from './LeadForm.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, PriorityLabel, StatusBadge, TableSkeleton } from '../../components/ui/ui.jsx';
import { ConfirmModal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDateTime, formatINR, STATUS_LABELS } from '../../utils/format.js';

const STATUS_OPTIONS = ['', 'NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];

export default function LeadsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const createRequested = searchParams.get('new') === '1';
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [source, setSource] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const canManageArchive = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const assignableQuery = useQuery({ queryKey: ['assignable'], queryFn: () => api.assignableUsers() });

  const params = useMemo(() => {
    const p = { page, limit: 20 };
    if (search.trim()) p.search = search.trim();
    if (status) p.status = status;
    if (priority) p.priority = priority;
    if (source) p.source = source;
    if (ownerId) p.ownerId = ownerId;
    if (archived) p.archived = 'true';
    return p;
  }, [page, search, status, priority, source, ownerId, archived]);

  const leadsQuery = useQuery({ queryKey: ['leads', params], queryFn: () => api.listLeads(params) });

  const archiveMutation = useMutation({
    mutationFn: ({ lead, archived: toArchive }) => api.setLeadArchived(lead.id, toArchive),
    onSuccess: async (_d, vars) => {
      toast(vars.archived ? 'Lead archived. History and related records are preserved.' : 'Lead restored.');
      await queryClient.invalidateQueries();
      setArchiveTarget(null);
    },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  function resetPage(fn) {
    return (value) => { fn(value); setPage(1); };
  }
  function clearFilters() {
    setSearch(''); setStatus(''); setPriority(''); setSource(''); setOwnerId(''); setArchived(false); setPage(1);
  }

  const leads = leadsQuery.data?.data || [];
  const meta = leadsQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div>
      <PageHeader
        title="Leads & inquiries"
        subtitle={archived ? 'Archived leads (hidden from active views)' : 'Find potential customers, contact them and record their progress.'}
        actions={
          <>
            {canManageArchive ? (
              <button type="button" className="btn-secondary" onClick={() => api.exportLeadsCsv({ ...params, page: undefined, limit: undefined }).catch((e) => toast(apiErrorMessage(e, 'Export failed.'), 'error'))}>
                <Download className="h-4 w-4" aria-hidden /> Export CSV
              </button>
            ) : null}
            <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}>
              <Plus className="h-4 w-4" aria-hidden /> Add inquiry
            </button>
          </>
        }
      />

      <div className="card mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <label htmlFor="lead-search" className="label">Search</label>
            <input id="lead-search" className="input" placeholder="Name, company or email" value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} />
          </div>
          <div>
            <label htmlFor="lead-status-filter" className="label">Status</label>
            <select id="lead-status-filter" className="input" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)}>
              {STATUS_OPTIONS.map((s) => <option key={s || 'all'} value={s}>{s ? STATUS_LABELS[s] : 'All stages'}</option>)}
            </select>
          </div>
          <details className="sm:col-span-2 lg:col-span-3">
            <summary className="cursor-pointer text-sm font-medium text-primary">More filters{priority || source || ownerId ? " (active)" : ""}</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="lead-priority-filter" className="label">Priority</label>
            <select id="lead-priority-filter" className="input" value={priority} onChange={(e) => resetPage(setPriority)(e.target.value)}>
              <option value="">All priorities</option><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
            </select>
          </div>
          <div>
            <label htmlFor="lead-source-filter" className="label">Source</label>
            <select id="lead-source-filter" className="input" value={source} onChange={(e) => resetPage(setSource)(e.target.value)}>
              <option value="">All sources</option><option value="WEBSITE">Website</option><option value="REFERRAL">Referral</option><option value="EMAIL">Email</option><option value="PHONE">Phone</option><option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="lead-owner-filter" className="label">Owner</label>
            <select id="lead-owner-filter" className="input" value={ownerId} onChange={(e) => resetPage(setOwnerId)(e.target.value)} disabled={!assignableQuery.data}>
              <option value="">Everyone I can view</option>
              {(assignableQuery.data || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
            </div>
          </details>
        </div>
        {canManageArchive ? (
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={archived} onChange={(e) => resetPage(setArchived)(e.target.checked)} className="h-4 w-4" />
            Show archived leads only
          </label>
        ) : null}
      </div>

      {leadsQuery.isLoading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : leadsQuery.isError ? (
        <ErrorState message={apiErrorMessage(leadsQuery.error, 'Could not load leads.')} onRetry={() => leadsQuery.refetch()} />
      ) : leads.length === 0 ? (
        <EmptyState
          title="No leads found"
          message={search || status || priority || source || ownerId || archived ? 'No leads match these filters. Try clearing them.' : 'Create your first lead to start tracking prospects.'}
          action={search || status || priority || source || ownerId || archived ? (
            <button type="button" className="btn-secondary" onClick={clearFilters}>Clear filters</button>
          ) : (
            <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" aria-hidden /> Add inquiry</button>
          )}
        />
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-line bg-slate-50">
                <tr>
                  <th className="th" scope="col">Lead</th>
                  <th className="th" scope="col">Status</th>
                  <th className="th" scope="col">Priority</th>
                  <th className="th" scope="col">Owner</th>
                  <th className="th" scope="col">Value</th>
                  <th className="th" scope="col">Next follow-up</th>
                  <th className="th" scope="col">Last updated</th>
                  <th className="th" scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                    <td className="td">
                      <Link to={`/leads/${lead.id}`} className="font-medium text-primary hover:underline">{lead.name}</Link>
                      <span className="block text-xs text-muted">{lead.company || '—'}{lead.email ? ` · ${lead.email}` : ''}</span>
                    </td>
                    <td className="td"><StatusBadge status={lead.status} /></td>
                    <td className="td"><PriorityLabel priority={lead.priority} /></td>
                    <td className="td">{lead.owner?.name || '—'}</td>
                    <td className="td">{formatINR(lead.estimatedValuePaise)}</td>
                    <td className="td">{lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : '—'}</td>
                    <td className="td">{formatDateTime(lead.updatedAt)}</td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1">
                        <Link to={`/leads/${lead.id}`} className="btn-ghost px-2" aria-label={`View ${lead.name}`} title="View lead"><Eye className="h-4 w-4" aria-hidden /></Link>
                        {!archived ? (
                          <button type="button" className="btn-ghost px-2" aria-label={`Edit ${lead.name}`} title="Edit lead" onClick={() => { setEditing(lead); setFormOpen(true); }}><Pencil className="h-4 w-4" aria-hidden /></button>
                        ) : null}
                        {canManageArchive ? (
                          archived ? (
                            <button type="button" className="btn-ghost px-2" aria-label={`Restore ${lead.name}`} title="Restore lead" onClick={() => setArchiveTarget({ lead, archived: false })}><RotateCcw className="h-4 w-4" aria-hidden /></button>
                          ) : (
                            <button type="button" className="btn-ghost px-2" aria-label={`Archive ${lead.name}`} title="Archive lead" onClick={() => setArchiveTarget({ lead, archived: true })}><Archive className="h-4 w-4" aria-hidden /></button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-3">
            <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={(p) => setPage(p)} />
          </div>
        </div>
      )}

      <LeadForm
        open={formOpen || createRequested}
        lead={editing}
        assignableUsers={assignableQuery.data || []}
        currentUser={user}
        onClose={() => { setFormOpen(false); setEditing(null); if (createRequested) { const next = new URLSearchParams(searchParams); next.delete('new'); setSearchParams(next, { replace: true }); } }}
      />
      <ConfirmModal
        open={Boolean(archiveTarget)}
        title={archiveTarget?.archived ? 'Archive this lead?' : 'Restore this lead?'}
        message={archiveTarget?.archived
          ? `${archiveTarget.lead.name} will be hidden from active views. Its history, notes, tasks and deals are preserved and it can be restored by an admin or manager.`
          : `${archiveTarget?.lead.name} will return to active views with its full history.`}
        confirmLabel={archiveTarget?.archived ? 'Archive lead' : 'Restore lead'}
        danger={Boolean(archiveTarget?.archived)}
        loading={archiveMutation.isPending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget)}
      />
    </div>
  );
}
