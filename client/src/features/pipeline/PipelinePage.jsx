import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { api, apiErrorMessage } from '../../services/api.js';
import { NextLeadAction, StatusChanger, StatusTransitionModal } from '../leads/StatusTransition.jsx';
import { EmptyState, ErrorState, PageHeader, PriorityLabel, Spinner } from '../../components/ui/ui.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { formatDateTime, formatINR, initials, STATUS_LABELS } from '../../utils/format.js';

const COLUMNS = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];
const COLUMN_LABELS = STATUS_LABELS;

function AnimatedCards({ children }) {
  const [parent] = useAutoAnimate({ duration: 180, easing: "ease-out" });
  return <div ref={parent} className="flex flex-1 flex-col gap-2 px-2 pb-3">{children}</div>;
}

export default function PipelinePage() {
  const { user } = useAuth();
  const [pending, setPending] = useState(null); // { lead, status } from drag-and-drop
  const [dragOver, setDragOver] = useState('');

  const leadsQuery = useQuery({
    queryKey: ['pipeline-leads'],
    queryFn: () => api.listLeads({ page: 1, limit: 100 }),
  });

  const grouped = useMemo(() => {
    const map = Object.fromEntries(COLUMNS.map((c) => [c, []]));
    for (const lead of leadsQuery.data?.data || []) {
      if (map[lead.status]) map[lead.status].push(lead);
    }
    return map;
  }, [leadsQuery.data]);

  function onDrop(e, status) {
    e.preventDefault();
    setDragOver('');
    const leadId = e.dataTransfer.getData('text/plain');
    const lead = (leadsQuery.data?.data || []).find((l) => l.id === leadId);
    if (lead && lead.status !== status) setPending({ lead, status });
  }

  return (
    <div>
      <PageHeader
        title="Sales pipeline"
        subtitle="See every inquiry from first contact to confirmed customer. Use the next action on each card, or drag it to the next stage."
      />

      {leadsQuery.isLoading ? (
        <div className="card"><Spinner label="Loading pipeline…" /></div>
      ) : leadsQuery.isError ? (
        <ErrorState message={apiErrorMessage(leadsQuery.error)} onRetry={() => leadsQuery.refetch()} />
      ) : (leadsQuery.data?.meta?.total || 0) === 0 ? (
        <EmptyState title="No leads in your pipeline yet" message="Create a lead and it will appear here in the New column." action={<Link to="/leads" className="btn-primary">Go to leads</Link>} />
      ) : (
        <>
          <p className="mb-3 text-xs text-muted">
            Showing {leadsQuery.data.data.length} of {leadsQuery.data.meta.total} inquiries
            {leadsQuery.data.meta.total > 100 ? ' (use Leads & inquiries search to find more)' : ''}. Scroll horizontally to see all six stages.
          </p>
          <div className="ld-pipeline flex gap-3 overflow-x-auto pb-4">
            {COLUMNS.map((status) => (
              <section
                key={status}
                data-stage={status}
                aria-label={`${COLUMN_LABELS[status]} column`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(status); }}
                onDragLeave={() => setDragOver('')}
                onDrop={(e) => onDrop(e, status)}
                className={`flex min-w-[235px] flex-1 flex-col rounded-card border bg-slate-50 ${dragOver === status ? 'border-primary ring-2 ring-primary/30' : 'border-line'}`}
              >
                <header className="ld-pipeline-header flex items-center justify-between px-3 py-3">
                  <h2 className="text-sm font-semibold text-ink">{COLUMN_LABELS[status]}</h2>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted ring-1 ring-line">{grouped[status].length}</span>
                </header>
                <AnimatedCards>
                  {grouped[status].length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs text-muted">No leads</p>
                  ) : (
                    grouped[status].map((lead) => (
                      <article
                        key={lead.id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', lead.id); e.dataTransfer.effectAllowed = 'move'; }}
                        className="ld-pipeline-card cursor-grab rounded-card border border-line bg-surface p-3 shadow-sm active:cursor-grabbing"
                      >
                        <Link to={`/leads/${lead.id}`} className="text-sm font-medium text-ink hover:text-primary">{lead.name}</Link>
                        <p className="truncate text-xs text-muted">{lead.company || '—'}</p>
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink">{formatINR(lead.estimatedValuePaise)}</span>
                          <PriorityLabel priority={lead.priority} />
                        </div>
                        <p className="mt-1.5 text-xs text-muted">
                          {lead.nextFollowUpAt ? `Next: ${formatDateTime(lead.nextFollowUpAt)}` : 'No follow-up scheduled'}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted" title={lead.owner?.name || ''}>
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700" aria-hidden>
                              {initials(lead.owner?.name || '')}
                            </span>
                            <span className="truncate">{lead.owner?.name || '—'}</span>
                          </span>
                          <Link to={'/leads/' + lead.id} className="text-xs font-medium text-primary hover:underline">Details</Link>
                        </div>
                        {!['WON', 'LOST'].includes(lead.status) ? (
                          <div className="mt-3 space-y-2">
                            <NextLeadAction lead={lead} compact />
                            <details><summary className="cursor-pointer text-xs text-muted">Other actions</summary><StatusChanger lead={lead} role={user?.role} className="mt-1 w-full text-xs" /></details>
                          </div>
                        ) : null}
                      </article>
                    ))
                  )}
                </AnimatedCards>
              </section>
            ))}
          </div>
        </>
      )}

      <StatusTransitionModal lead={pending?.lead} nextStatus={pending?.status} onClose={() => setPending(null)} />
    </div>
  );
}
