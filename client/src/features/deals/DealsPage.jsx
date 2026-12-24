import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { DealStageBadge, EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from '../../components/ui/ui.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDate, formatINR, DEAL_STAGE_LABELS } from '../../utils/format.js';

const STAGE_FILTERS = ['', 'OPEN', 'WON', 'LOST'];

export default function DealsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');

  const dealsQuery = useQuery({
    queryKey: ['deals', page, search, stage],
    queryFn: () => api.listDeals({ page, limit: 20, ...(search.trim() ? { search: search.trim() } : {}), ...(stage ? { stage } : {}) }),
  });

  const updateMutation = useMutation({
    mutationFn: () => api.updateDeal(editing.id, { title: title.trim(), amountPaise: Math.round(Number(amount) * 100) }),
    onSuccess: async () => { toast('Deal updated.'); setEditing(null); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  const deals = dealsQuery.data?.data || [];
  const meta = dealsQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div>
      <PageHeader
        title="Quotations & deals"
        subtitle="Track offers made to interested customers. Create a quotation from a lead, then confirm the sale in the pipeline."
        actions={<Link to="/pipeline" className="btn-secondary">Open pipeline</Link>}
      />
      <div className="card mb-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="deal-search" className="label">Search</label>
            <input id="deal-search" className="input" placeholder="Deal title, lead or company" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div>
            <label htmlFor="deal-stage" className="label">Stage</label>
            <select id="deal-stage" className="input" value={stage} onChange={(e) => { setStage(e.target.value); setPage(1); }}>
              {STAGE_FILTERS.map((s) => <option key={s || 'all'} value={s}>{s ? DEAL_STAGE_LABELS[s] : 'All stages'}</option>)}
            </select>
          </div>
        </div>
      </div>

      {dealsQuery.isLoading ? (
        <TableSkeleton rows={5} cols={7} />
      ) : dealsQuery.isError ? (
        <ErrorState message={apiErrorMessage(dealsQuery.error)} onRetry={() => dealsQuery.refetch()} />
      ) : deals.length === 0 ? (
        <EmptyState title="No deals found" message="Quotations appear here once created for an interested inquiry." action={<Link to="/leads" className="btn-primary">Browse leads</Link>} />
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-line bg-slate-50">
                <tr>
                  <th className="th" scope="col">Deal</th>
                  <th className="th" scope="col">Amount</th>
                  <th className="th" scope="col">Lead</th>
                  <th className="th" scope="col">Customer</th>
                  <th className="th" scope="col">Owner</th>
                  <th className="th" scope="col">Stage</th>
                  <th className="th" scope="col">Date</th>
                  <th className="th" scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {deals.map((deal) => (
                  <tr key={deal.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                    <td className="td font-medium">{deal.title}</td>
                    <td className="td">{formatINR(deal.amountPaise)}</td>
                    <td className="td">{deal.lead ? <Link className="text-primary hover:underline" to={`/leads/${deal.lead.id}`}>{deal.lead.name}</Link> : '—'}</td>
                    <td className="td">{deal.customer ? <Link className="text-primary hover:underline" to={`/customers/${deal.customer.id}`}>{deal.customer.name}</Link> : '—'}</td>
                    <td className="td">{deal.owner?.name || '—'}</td>
                    <td className="td"><DealStageBadge stage={deal.stage} /></td>
                    <td className="td">{formatDate(deal.stage === 'WON' ? deal.wonAt : deal.createdAt)}</td>
                    <td className="td text-right">
                      {deal.stage === 'OPEN' ? (
                        <button type="button" className="btn-ghost px-2" aria-label={`Edit deal ${deal.title}`} title="Edit deal" onClick={() => { setEditing(deal); setTitle(deal.title); setAmount(String(Math.round(deal.amountPaise / 100))); }}>
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-3"><Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} /></div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title="Edit open deal"
        description="Confirm or close the sale through the inquiry pipeline to keep customer records and revenue accurate."
        onClose={() => setEditing(null)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!title.trim() || !(Number(amount) > 0) || updateMutation.isPending} onClick={() => updateMutation.mutate()}>
            {updateMutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </>}
      >
        <div className="space-y-4">
          <div><label htmlFor="deal-edit-title" className="label">Title *</label><input id="deal-edit-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><label htmlFor="deal-edit-amount" className="label">Amount (₹) *</label><input id="deal-edit-amount" type="number" min="1" step="1" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        </div>
      </Modal>
    </div>
  );
}
