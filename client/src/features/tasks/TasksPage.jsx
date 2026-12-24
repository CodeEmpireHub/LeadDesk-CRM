import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, Plus } from 'lucide-react';
import { api, apiErrorMessage } from '../../services/api.js';
import { EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '../../components/ui/ui.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDateTime, toLocalInputValue } from '../../utils/format.js';

const VIEWS = [
  { key: 'ALL', label: 'All' },
  { key: 'TODAY', label: 'Today' },
  { key: 'UPCOMING', label: 'Upcoming' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'COMPLETED', label: 'Completed' },
];

function bucketBadge(task) {
  if (task.status === 'COMPLETED') return <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">Completed</span>;
  if (task.bucket === 'OVERDUE') return <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200">Overdue</span>;
  if (task.bucket === 'TODAY') return <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">Today</span>;
  return <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-200">Upcoming</span>;
}

export default function TasksPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState('ALL');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [formLeadId, setFormLeadId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDue, setFormDue] = useState('');
  const [rescheduleTask, setRescheduleTask] = useState(null);
  const [newDue, setNewDue] = useState('');

  const tasksQuery = useQuery({
    queryKey: ['tasks', view, page],
    queryFn: () => api.listTasks({ view, page, limit: 20 }),
  });
  const leadsQuery = useQuery({
    queryKey: ['task-lead-picker'],
    queryFn: () => api.listLeads({ page: 1, limit: 100 }),
    enabled: createOpen,
  });

  const invalidate = async () => { await queryClient.invalidateQueries(); };
  const createMutation = useMutation({
    mutationFn: () => api.createTask({ leadId: formLeadId, title: formTitle.trim(), dueAt: new Date(formDue).toISOString() }),
    onSuccess: async () => { toast('Follow-up scheduled.'); setCreateOpen(false); setFormTitle(''); setFormDue(''); setFormLeadId(''); await invalidate(); },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });
  const updateMutation = useMutation({
    mutationFn: (vars) => api.updateTask(vars.id, vars.body),
    onSuccess: async (_d, vars) => {
      toast(vars.body.status === 'COMPLETED' ? 'Follow-up completed.' : 'Follow-up rescheduled.');
      setRescheduleTask(null);
      await invalidate();
    },
    onError: (e) => toast(apiErrorMessage(e), 'error'),
  });

  const tasks = tasksQuery.data?.data || [];
  const meta = tasksQuery.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div>
      <PageHeader
        title="Follow-ups"
        subtitle="Schedule calls, messages and reminders so you never miss a customer follow-up."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> New follow-up
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Follow-up views">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => { setView(v.key); setPage(1); }}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium ${view === v.key ? 'bg-primary text-white' : 'border border-line bg-surface text-slate-600 hover:bg-slate-50'}`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {tasksQuery.isLoading ? (
        <div className="card"><Spinner label="Loading follow-ups…" /></div>
      ) : tasksQuery.isError ? (
        <ErrorState message={apiErrorMessage(tasksQuery.error)} onRetry={() => tasksQuery.refetch()} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={view === 'OVERDUE' ? 'No overdue follow-ups' : view === 'COMPLETED' ? 'Nothing completed yet' : 'No follow-ups here'}
          message={view === 'ALL' ? 'Schedule one from this page or from a lead’s Follow-ups tab.' : 'Try another view above.'}
          action={view === 'ALL' ? <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" aria-hidden /> New follow-up</button> : null}
        />
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-line bg-slate-50">
                <tr>
                  <th className="th" scope="col">Task</th>
                  <th className="th" scope="col">Lead</th>
                  <th className="th" scope="col">Owner</th>
                  <th className="th" scope="col">Due</th>
                  <th className="th" scope="col">Status</th>
                  <th className="th" scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                    <td className="td font-medium">{task.title}</td>
                    <td className="td">{task.lead ? <Link className="text-primary hover:underline" to={`/leads/${task.lead.id}`}>{task.lead.name}</Link> : '—'}</td>
                    <td className="td">{task.owner?.name || '—'}</td>
                    <td className="td">{formatDateTime(task.dueAt)}</td>
                    <td className="td">{bucketBadge(task)}</td>
                    <td className="td">
                      {task.status === 'PENDING' ? (
                        <div className="flex justify-end gap-1">
                          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={updateMutation.isPending} onClick={() => updateMutation.mutate({ id: task.id, body: { status: 'COMPLETED' } })}>
                            <Check className="h-3.5 w-3.5" aria-hidden /> Complete
                          </button>
                          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => { setRescheduleTask(task); setNewDue(toLocalInputValue(task.dueAt)); }}>Reschedule</button>
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-muted">{task.completedAt ? formatDateTime(task.completedAt) : ''}</span>
                      )}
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
        open={createOpen}
        title="New follow-up"
        description="Pick a lead in your scope and a future date/time."
        onClose={() => setCreateOpen(false)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!formLeadId || !formTitle.trim() || !formDue || createMutation.isPending} onClick={() => createMutation.mutate()}>
            <CalendarClock className="h-4 w-4" aria-hidden /> {createMutation.isPending ? 'Scheduling…' : 'Schedule follow-up'}
          </button>
        </>}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="task-lead" className="label">Lead *</label>
            {leadsQuery.isLoading ? <Spinner label="Loading leads in your scope…" /> : (
              <select id="task-lead" className="input" value={formLeadId} onChange={(e) => setFormLeadId(e.target.value)}>
                <option value="">Choose a lead…</option>
                {(leadsQuery.data?.data || []).map((l) => <option key={l.id} value={l.id}>{l.name} · {l.status}</option>)}
              </select>
            )}
          </div>
          <div><label htmlFor="task-new-title" className="label">Title *</label><input id="task-new-title" className="input" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="e.g. Call about the proposal" /></div>
          <div><label htmlFor="task-new-due" className="label">Due (future) *</label><input id="task-new-due" type="datetime-local" className="input" value={formDue} onChange={(e) => setFormDue(e.target.value)} /></div>
        </div>
      </Modal>

      <Modal
        open={Boolean(rescheduleTask)}
        title="Reschedule follow-up"
        onClose={() => setRescheduleTask(null)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setRescheduleTask(null)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!newDue || updateMutation.isPending} onClick={() => rescheduleTask && updateMutation.mutate({ id: rescheduleTask.id, body: { dueAt: new Date(newDue).toISOString() } })}>
            {updateMutation.isPending ? 'Saving…' : 'Reschedule'}
          </button>
        </>}
      >
        <p className="mb-3 text-sm text-muted">{rescheduleTask?.title} — currently due {rescheduleTask ? formatDateTime(rescheduleTask.dueAt) : ''}</p>
        <label htmlFor="task-reschedule-due" className="label">New due date (future) *</label>
        <input id="task-reschedule-due" type="datetime-local" className="input" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
      </Modal>
    </div>
  );
}
