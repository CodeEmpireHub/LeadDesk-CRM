import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { DealStageBadge, ErrorState, Spinner, StatusBadge } from '../../components/ui/ui.jsx';
import { formatDateTime, formatINR } from '../../utils/format.js';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const customerQuery = useQuery({ queryKey: ['customer', id], queryFn: () => api.getCustomer(id) });
  const leadId = customerQuery.data?.leadId;
  const activityQuery = useQuery({
    queryKey: ['lead-activity', leadId],
    queryFn: () => api.leadActivity(leadId),
    enabled: Boolean(leadId),
  });

  if (customerQuery.isLoading) return <div className="card"><Spinner label="Loading customer…" /></div>;
  if (customerQuery.isError) {
    return <ErrorState message={customerQuery.error?.response?.status === 404 ? 'Customer not found in your scope.' : apiErrorMessage(customerQuery.error)} onRetry={() => customerQuery.refetch()} />;
  }
  const c = customerQuery.data;

  return (
    <div>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to customers
      </Link>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-ink sm:text-2xl">{c.name}</h1>
        <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">Customer</span>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <section className="card" aria-label="Customer details">
          <h2 className="mb-3 text-base font-semibold text-ink">Customer details</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted">Company</dt><dd className="font-medium">{c.company || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="font-medium">{c.email ? <a className="text-primary hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Phone</dt><dd className="font-medium">{c.phone || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Owner</dt><dd className="font-medium">{c.owner?.name || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Converted</dt><dd className="font-medium">{formatDateTime(c.convertedAt)}</dd></div>
          </dl>
        </section>
        <section className="card" aria-label="Linked deal and lead">
          <h2 className="mb-3 text-base font-semibold text-ink">Linked records</h2>
          {c.deal ? (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted">Deal</dt><dd className="font-medium">{c.deal.title}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Amount</dt><dd className="font-medium">{formatINR(c.deal.amountPaise)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Stage</dt><dd><DealStageBadge stage={c.deal.stage} /></dd></div>
            </dl>
          ) : <p className="text-sm text-muted">No deal linked.</p>}
          {c.lead ? (
            <p className="mt-4 text-sm">
              Original lead:{' '}
              <Link to={`/leads/${c.lead.id}`} className="font-medium text-primary hover:underline">{c.lead.name}</Link>{' '}
              <StatusBadge status={c.lead.status} />
            </p>
          ) : null}
        </section>
      </div>

      <section className="card" aria-label="Customer activity">
        <h2 className="mb-3 text-base font-semibold text-ink">Activity history</h2>
        {activityQuery.isLoading ? <Spinner label="Loading activity…" /> : activityQuery.isError ? (
          <p className="text-sm text-red-600">{apiErrorMessage(activityQuery.error)}</p>
        ) : (activityQuery.data || []).length ? (
          <ol className="relative space-y-5 border-l border-line pl-6">
            {(activityQuery.data || []).map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute -left-[29px] top-1 h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-white" aria-hidden />
                <p className="text-sm text-ink">{a.summary || a.type}</p>
                <p className="text-xs text-muted">{a.actor?.name || 'System'} · {formatDateTime(a.createdAt)}</p>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-muted">No activity recorded.</p>}
      </section>
    </div>
  );
}
