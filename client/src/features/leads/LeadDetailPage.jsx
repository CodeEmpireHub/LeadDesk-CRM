import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeft, CalendarClock, Check, Pencil, RotateCcw, Send } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import LeadForm from './LeadForm.jsx';
import { NextLeadAction, StatusChanger } from './StatusTransition.jsx';
import { DealStageBadge, EmptyState, ErrorState, PriorityLabel, Spinner, StatusBadge } from '../../components/ui/ui.jsx';
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDate, formatDateTime, formatINR, toLocalInputValue, STATUS_LABELS } from '../../utils/format.js';

const TABS = ['Overview', 'Deal', 'Follow-ups', 'Notes', 'Activity'];

function SummaryCard({ label, children }) {
  return (
    <div className="card">
      <p className="label">{label}</p>
      <div className="text-sm font-medium text-ink">{children}</div>
    </div>
  );
}

export default function LeadDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [queryParams] = useSearchParams();
  const [tab, setTab] = useState(() => queryParams.get('tab') === 'deal' ? 'Deal' : 'Overview');
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState('');
  const canArchive = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canAssign = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const leadQuery = useQuery({ queryKey: ['lead', id], queryFn: () => api.getLead(id) });
  const assignableQuery = useQuery({ queryKey: ['assignable'], queryFn: () => api.assignableUsers(), enabled: canAssign });
  const dealsQuery = useQuery({ queryKey: ['lead-deals', id], queryFn: () => api.listDealsForLead(id) });
  const tasksQuery = useQuery({ queryKey: ['lead-tasks', id], queryFn: () => api.listTasksForLead(id), enabled: tab === 'Follow-ups' });
  const notesQuery = useQuery({ queryKey: ['lead-notes', id], queryFn: () => api.listNotes(id), enabled: tab === 'Notes' });
  const activityQuery = useQuery({ queryKey: ['lead-activity', id], queryFn: () => api.leadActivity(id), enabled: tab === 'Activity' });

  const invalidate = async () => { await queryClient.invalidateQueries(); };

  const assignMutation = useMutation({
    mutationFn: () => api.assignLead(id, selectedOwner),
    onSuccess: async () => { toast('Lead reassigned. Related records now follow the new owner.'); await invalidate(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: (archived) => api.setLeadArchived(id, archived),
    onSuccess: async (_d, archived) => {
      toast(archived ? 'Lead archived.' : 'Lead restored.');
      setArchiveOpen(false);
      await invalidate();
    },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  if (leadQuery.isLoading) {
    return <div className="card"><Spinner label="Loading lead…" /></div>;
  }
  if (leadQuery.isError) {
    const status = leadQuery.error?.response?.status;
    return (
      <ErrorState
        message={status === 404 ? 'This lead was not found, or it belongs to someone outside your scope.' : apiErrorMessage(leadQuery.error)}
        onRetry={() => leadQuery.refetch()}
      />
    );
  }
  const lead = leadQuery.data;
  const isArchived = Boolean(lead.archivedAt);
  const currentOwnerId = lead.ownerId;

  return (
    <div>
      <Link to="/leads" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to leads
      </Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-ink sm:text-2xl">{lead.name}</h1>
            <StatusBadge status={lead.status} />
            {isArchived ? <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-white">Archived</span> : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            {lead.company} · <PriorityLabel priority={lead.priority} /> priority · Source: {lead.source.toLowerCase()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isArchived ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit
              </button>
              <StatusChanger lead={lead} role={user?.role} />
            </>
          ) : null}
          {canArchive ? (
            isArchived ? (
              <button type="button" className="btn-secondary" onClick={() => archiveMutation.mutate(false)} disabled={archiveMutation.isPending}>
                <RotateCcw className="h-4 w-4" aria-hidden /> Restore
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={() => setArchiveOpen(true)}>
                <Archive className="h-4 w-4" aria-hidden /> Archive
              </button>
            )
          ) : null}
        </div>
      </div>

      {!isArchived && !['WON', 'LOST'].includes(lead.status) ? (
        <section className="card mb-5" aria-label="Suggested next step">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs" aria-label="Inquiry progress">
            {['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON'].map((stage, idx) => (
              <span key={stage} className={'rounded-lg px-2.5 py-1.5 font-medium ' + (lead.status === stage ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'bg-slate-50 text-muted')}>
                {idx + 1}. {STATUS_LABELS[stage]}
              </span>
            ))}
          </div>
          <NextLeadAction lead={{ ...lead, deal: dealsQuery.data?.[0] || lead.deal }} onOpenQuote={() => setTab('Deal')} />
        </section>
      ) : null}

      {lead.status === 'LOST' && lead.lostReason ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="status">
          Reason not converted: <strong>{lead.lostReason}</strong>{lead.closedAt ? ` · Closed ${formatDateTime(lead.closedAt)}` : ''}
        </p>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Owner">{lead.owner?.name || '—'}</SummaryCard>
        <SummaryCard label="Contact">
          {lead.email ? <a className="text-primary hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a> : <span>—</span>}
          <span className="block text-muted">{lead.phone || 'No phone'}</span>
        </SummaryCard>
        <SummaryCard label="Estimated value">{formatINR(lead.estimatedValuePaise)}</SummaryCard>
        <SummaryCard label="Created">{formatDateTime(lead.createdAt)}</SummaryCard>
      </div>

      {canAssign && !isArchived ? (
        <div className="card mb-5 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="assign-owner" className="label">Reassign lead</label>
            <select id="assign-owner" className="input" value={selectedOwner} onChange={(e) => setSelectedOwner(e.target.value)}>
              <option value="">Choose a new owner…</option>
              {(assignableQuery.data || [])
                .filter((u) => u.id !== currentOwnerId)
                .map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}
            </select>
          </div>
          <button type="button" className="btn-secondary" disabled={!selectedOwner || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
            {assignMutation.isPending ? 'Assigning…' : 'Assign'}
          </button>
          <p className="w-full text-xs text-muted">Admins can assign to any active staff member; managers only to themselves or their direct reports.</p>
        </div>
      ) : null}

      <div className="card p-0">
        <div role="tablist" aria-label="Lead sections" className="flex flex-wrap gap-1 border-b border-line px-3 pt-2">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-t-lg px-3.5 py-2 text-sm font-medium ${tab === t ? 'bg-slate-100 text-ink' : 'text-muted hover:bg-slate-50 hover:text-ink'}`}
            >
              {t === 'Deal' ? 'Quotation & deal' : t}
            </button>
          ))}
        </div>
        <div className="p-4 sm:p-5">
          {tab === 'Overview' ? (
            <div className="grid gap-4 md:grid-cols-2">
              <section aria-label="Lead details">
                <h2 className="mb-2 text-sm font-semibold text-ink">Details</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-4"><dt className="text-muted">Company</dt><dd className="font-medium">{lead.company || '—'}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="font-medium">{lead.email ? <a className="text-primary hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a> : '—'}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Phone</dt><dd className="font-medium">{lead.phone ? <a className="text-primary hover:underline" href={`tel:${lead.phone.replace(/\s/g, '')}`}>{lead.phone}</a> : '—'}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Next follow-up</dt><dd className="font-medium">{lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : 'None scheduled'}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Last updated</dt><dd className="font-medium">{formatDateTime(lead.updatedAt)}</dd></div>
                  {lead.closedAt ? <div className="flex justify-between gap-4"><dt className="text-muted">Closed</dt><dd className="font-medium">{formatDateTime(lead.closedAt)}</dd></div> : null}
                </dl>
              </section>
              <section aria-label="Pipeline help">
                <h2 className="mb-2 text-sm font-semibold text-ink">How this lead moves</h2>
                <p className="text-sm leading-6 text-slate-600">
                  Add the inquiry, contact the person, confirm interest, record the quotation, then convert them into a customer. Use the suggested next step above. If the inquiry does not convert, record the reason.
                </p>
                <Link to="/pipeline" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">Open the pipeline board →</Link>
              </section>
            </div>
          ) : null}

          {tab === 'Deal' ? <DealSection lead={lead} dealsQuery={dealsQuery} /> : null}
          {tab === 'Follow-ups' ? <FollowUpsSection lead={lead} tasksQuery={tasksQuery} /> : null}
          {tab === 'Notes' ? <NotesSection lead={lead} notesQuery={notesQuery} /> : null}
          {tab === 'Activity' ? <ActivitySection activityQuery={activityQuery} /> : null}
        </div>
      </div>

      <LeadForm open={editOpen} lead={lead} currentUser={user} onClose={() => setEditOpen(false)} />
      <ConfirmModal
        open={archiveOpen}
        title="Archive this lead?"
        message={`${lead.name} will be hidden from active views. Its history, notes, follow-ups and deals are preserved, and an admin or manager can restore it later.`}
        confirmLabel="Archive lead"
        danger
        loading={archiveMutation.isPending}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => archiveMutation.mutate(true)}
      />
    </div>
  );
}

function DealSection({ lead, dealsQuery }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const deal = dealsQuery.data?.[0] || null;
  const canCreate = ['QUALIFIED', 'PROPOSAL'].includes(lead.status) && !deal && !lead.archivedAt;
  const [title, setTitle] = useState(`${lead.company || lead.name} — annual order`);
  const [amountRupees, setAmountRupees] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');

  const createMutation = useMutation({
    mutationFn: () => api.createDeal(lead.id, { title: title.trim(), amountPaise: Math.round(Number(amountRupees) * 100) }),
    onSuccess: async () => { toast('Deal created.'); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });
  const updateMutation = useMutation({
    mutationFn: () => api.updateDeal(deal.id, { title: editTitle.trim(), amountPaise: Math.round(Number(editAmount) * 100) }),
    onSuccess: async () => { toast('Deal updated.'); setEditOpen(false); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  if (dealsQuery.isLoading) return <Spinner label="Loading deal…" />;
  if (!deal) {
    if (!canCreate) {
      return (
        <EmptyState
          title="No deal yet"
          message={['WON', 'LOST'].includes(lead.status)
            ? 'This inquiry is closed. Quotations are created while a lead is interested or a quotation is sent.'
            : 'First mark this inquiry as interested, then create its quotation.'}
        />
      );
    }
    return (
      <div className="max-w-lg space-y-4">
        <p className="text-sm text-muted">Record the quotation title and amount. This amount will become sales revenue if the customer accepts.</p>
        <div>
          <label htmlFor="deal-title" className="label">Deal title *</label>
          <input id="deal-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label htmlFor="deal-amount" className="label">Amount (₹) *</label>
          <input id="deal-amount" type="number" min="1" step="1" inputMode="numeric" className="input" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} placeholder="e.g. 250000" />
        </div>
        <button type="button" className="btn-primary" disabled={!title.trim() || !(Number(amountRupees) > 0) || createMutation.isPending} onClick={() => createMutation.mutate()}>
          {createMutation.isPending ? 'Creating…' : 'Create deal'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-ink">{deal.title}</h3>
        <DealStageBadge stage={deal.stage} />
      </div>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Amount</dt><dd className="font-medium">{formatINR(deal.amountPaise)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Owner</dt><dd className="font-medium">{deal.owner?.name || '—'}</dd></div>
        {deal.wonAt ? <div className="flex justify-between"><dt className="text-muted">Converted on</dt><dd className="font-medium">{formatDate(deal.wonAt)}</dd></div> : null}
        {deal.customer ? (
          <div className="flex justify-between"><dt className="text-muted">Customer</dt><dd className="font-medium"><Link className="text-primary hover:underline" to={`/customers/${deal.customer.id}`}>{deal.customer.name}</Link></dd></div>
        ) : null}
        {deal.lostReason ? <div className="flex justify-between"><dt className="text-muted">Reason not converted</dt><dd className="font-medium">{deal.lostReason}</dd></div> : null}
      </dl>
      {deal.stage === 'OPEN' ? (
        <button
          type="button"
          className="btn-secondary mt-4"
          onClick={() => { setEditTitle(deal.title); setEditAmount(String(Math.round(deal.amountPaise / 100))); setEditOpen(true); }}
        >
          <Pencil className="h-4 w-4" aria-hidden /> Edit deal
        </button>
      ) : (
        <p className="mt-3 text-xs text-muted">Closed deals are read-only. Outcomes change through the lead pipeline.</p>
      )}
      <Modal
        open={editOpen}
        title="Edit deal"
        onClose={() => setEditOpen(false)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setEditOpen(false)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!editTitle.trim() || !(Number(editAmount) > 0) || updateMutation.isPending} onClick={() => updateMutation.mutate()}>
            {updateMutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </>}
      >
        <div className="space-y-4">
          <div><label htmlFor="edit-deal-title" className="label">Title *</label><input id="edit-deal-title" className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} /></div>
          <div><label htmlFor="edit-deal-amount" className="label">Amount (₹) *</label><input id="edit-deal-amount" type="number" min="1" step="1" className="input" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} /></div>
        </div>
      </Modal>
    </div>
  );
}

function FollowUpsSection({ lead, tasksQuery }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [rescheduleTask, setRescheduleTask] = useState(null);
  const [newDueAt, setNewDueAt] = useState('');

  const createMutation = useMutation({
    mutationFn: () => api.createTask({ leadId: lead.id, title: title.trim(), dueAt: new Date(dueAt).toISOString() }),
    onSuccess: async () => { toast('Follow-up scheduled.'); setTitle(''); setDueAt(''); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });
  const updateMutation = useMutation({
    mutationFn: (vars) => api.updateTask(vars.id, vars.body),
    onSuccess: async () => { toast('Follow-up updated.'); setRescheduleTask(null); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  if (tasksQuery.isLoading) return <Spinner label="Loading follow-ups…" />;
  if (tasksQuery.isError) return <ErrorState message={apiErrorMessage(tasksQuery.error)} onRetry={() => tasksQuery.refetch()} />;
  const tasks = tasksQuery.data || [];

  return (
    <div>
      <form className="mb-5 grid gap-3 rounded-card border border-line bg-slate-50 p-4 sm:grid-cols-[1fr_220px_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }}>
        <div>
          <label htmlFor="task-title" className="label">Follow-up title *</label>
          <input id="task-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Call about revised quotation" />
        </div>
        <div>
          <label htmlFor="task-due" className="label">Due (future) *</label>
          <input id="task-due" type="datetime-local" className="input" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </div>
        <button type="submit" className="btn-primary" disabled={!title.trim() || !dueAt || createMutation.isPending}>
          <CalendarClock className="h-4 w-4" aria-hidden /> {createMutation.isPending ? 'Adding…' : 'Add follow-up'}
        </button>
      </form>

      {tasks.length === 0 ? (
        <EmptyState title="No follow-ups yet" message="Schedule the next call or meeting for this lead above." />
      ) : (
        <ul className="divide-y divide-line">
          {tasks.map((task) => {
            const overdue = task.status === 'PENDING' && new Date(task.dueAt) < new Date();
            return (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className={`text-sm font-medium ${task.status === 'COMPLETED' ? 'text-muted line-through' : 'text-ink'}`}>{task.title}</p>
                  <p className="text-xs text-muted">
                    Due {formatDateTime(task.dueAt)}
                    {task.status === 'COMPLETED' ? ` · Completed ${task.completedAt ? formatDateTime(task.completedAt) : ''}` : overdue ? ' · Overdue' : ''}
                  </p>
                </div>
                {task.status === 'PENDING' ? (
                  <div className="flex gap-2">
                    <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => updateMutation.mutate({ id: task.id, body: { status: 'COMPLETED' } })} disabled={updateMutation.isPending}>
                      <Check className="h-3.5 w-3.5" aria-hidden /> Complete
                    </button>
                    <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => { setRescheduleTask(task); setNewDueAt(toLocalInputValue(task.dueAt)); }}>
                      Reschedule
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">Completed</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={Boolean(rescheduleTask)}
        title="Reschedule follow-up"
        onClose={() => setRescheduleTask(null)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setRescheduleTask(null)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!newDueAt || updateMutation.isPending} onClick={() => rescheduleTask && updateMutation.mutate({ id: rescheduleTask.id, body: { dueAt: new Date(newDueAt).toISOString() } })}>
            {updateMutation.isPending ? 'Saving…' : 'Reschedule'}
          </button>
        </>}
      >
        <p className="mb-3 text-sm text-muted">{rescheduleTask?.title}</p>
        <label htmlFor="reschedule-due" className="label">New due date (future) *</label>
        <input id="reschedule-due" type="datetime-local" className="input" value={newDueAt} onChange={(e) => setNewDueAt(e.target.value)} />
      </Modal>
    </div>
  );
}

function NotesSection({ lead, notesQuery }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const createMutation = useMutation({
    mutationFn: () => api.createNote(lead.id, body.trim()),
    onSuccess: async () => { toast('Note added.'); setBody(''); await queryClient.invalidateQueries(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  if (notesQuery.isLoading) return <Spinner label="Loading notes…" />;
  if (notesQuery.isError) return <ErrorState message={apiErrorMessage(notesQuery.error)} onRetry={() => notesQuery.refetch()} />;
  const notes = notesQuery.data || [];

  return (
    <div>
      <form className="mb-5" onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }}>
        <label htmlFor="note-body" className="label">Add a note (plain text) *</label>
        <textarea id="note-body" className="input" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What did you discuss? What happens next?" />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-muted">{body.length}/2000</span>
          <button type="submit" className="btn-primary" disabled={!body.trim() || createMutation.isPending}>
            <Send className="h-4 w-4" aria-hidden /> {createMutation.isPending ? 'Adding…' : 'Add note'}
          </button>
        </div>
      </form>
      {notes.length === 0 ? (
        <EmptyState title="No notes yet" message="Conversation notes you add will appear here with your name and timestamp." />
      ) : (
        <ul className="space-y-4">
          {notes.map((note) => (
            <li key={note.id} className="rounded-card border border-line p-4">
              {/* Plain text node only — React escapes it, so HTML/JS in notes is inert. */}
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-800">{note.body}</p>
              <p className="mt-2 text-xs text-muted">{note.author?.name || 'Team member'} · {formatDateTime(note.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ActivitySection({ activityQuery }) {
  if (activityQuery.isLoading) return <Spinner label="Loading activity…" />;
  if (activityQuery.isError) return <ErrorState message={apiErrorMessage(activityQuery.error)} onRetry={() => activityQuery.refetch()} />;
  const items = activityQuery.data || [];
  if (!items.length) return <EmptyState title="No activity yet" message="Actions on this lead will be recorded here automatically." />;

  return (
    <ol className="relative space-y-5 border-l border-line pl-6">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span className="absolute -left-[29px] top-1 h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-white" aria-hidden />
          <p className="text-sm text-ink">{item.summary || item.type}</p>
          <p className="mt-0.5 text-xs text-muted">
            {item.actor?.name || 'System'} · {formatDateTime(item.createdAt)}
          </p>
          {item.meta?.status ? (
            <p className="mt-1 text-xs text-muted">{item.meta.status.before} → {item.meta.status.after}{item.meta.reason ? ` · “${item.meta.reason}”` : ''}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
