import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, UserCheck, UserX } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, apiErrorMessage, fieldErrors } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { EmptyState, ErrorState, FieldError, PageHeader, Spinner } from '../../components/ui/ui.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../components/ui/Toast.jsx';

const createSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required'),
    email: z.string().trim().refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']),
    managerId: z.string().optional(),
  })
  .refine((v) => v.role !== 'EMPLOYEE' || Boolean(v.managerId), {
    message: 'Employees must report to a manager',
    path: ['managerId'],
  });

function roleLabel(role) {
  return role ? role.charAt(0) + role.slice(1).toLowerCase() : '—';
}

export default function TeamPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [serverErrors, setServerErrors] = useState({});

  const usersQuery = useQuery({
    queryKey: ['team-users'],
    queryFn: () => (isAdmin ? api.listUsers({ page: 1, limit: 100 }).then((r) => r.data) : api.team()),
  });
  const reportQuery = useQuery({ queryKey: ['team-report'], queryFn: () => api.teamReport({}) });
  const users = usersQuery.data || [];
  const managers = useMemo(() => users.filter((u) => u.role === 'MANAGER' && u.active), [users]);
  const nameById = useMemo(() => new Map(users.map((u) => [u.id, u.name])), [users]);
  const metricsById = useMemo(
    () => new Map((reportQuery.data?.data || []).map((r) => [r.ownerId, r])),
    [reportQuery.data]
  );

  const createForm = useForm({ resolver: zodResolver(createSchema), defaultValues: { name: '', email: '', password: '', role: 'EMPLOYEE', managerId: '' } });
  const watchedRole = createForm.watch('role');

  const createMutation = useMutation({
    mutationFn: (v) => api.createUser({
      name: v.name.trim(), email: v.email.trim().toLowerCase(), password: v.password, role: v.role,
      ...(v.role === 'EMPLOYEE' ? { managerId: v.managerId } : {}),
    }),
    onSuccess: async () => { toast('User account created.'); setCreateOpen(false); createForm.reset(); await queryClient.invalidateQueries(); },
    onError: (e) => { setServerErrors(fieldErrors(e)); toast(apiErrorMessage(e), 'error'); },
  });

  return (
    <div>
      <PageHeader
        title="Team"
        subtitle={isAdmin ? 'All staff accounts. Admins create accounts — there is no public sign-up.' : 'Your direct reports (read-only). Only admins manage accounts.'}
        actions={isAdmin ? (
          <button type="button" className="btn-primary" onClick={() => { setServerErrors({}); setCreateOpen(true); }}>
            <Plus className="h-4 w-4" aria-hidden /> Create account
          </button>
        ) : null}
      />

      {usersQuery.isLoading ? (
        <div className="card"><Spinner label="Loading team…" /></div>
      ) : usersQuery.isError ? (
        <ErrorState message={apiErrorMessage(usersQuery.error)} onRetry={() => usersQuery.refetch()} />
      ) : users.length === 0 ? (
        <EmptyState title="No team members found" message="Team members will appear here." />
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-line bg-slate-50">
                <tr>
                  <th className="th" scope="col">Name</th>
                  <th className="th" scope="col">Email</th>
                  <th className="th" scope="col">Role</th>
                  <th className="th" scope="col">Reports to</th>
                  <th className="th" scope="col">Status</th>
                  <th className="th" scope="col">Active leads</th>
                  <th className="th" scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const metric = metricsById.get(u.id);
                  return (
                    <tr key={u.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                      <td className="td font-medium">{u.name}</td>
                      <td className="td">{u.email}</td>
                      <td className="td">{roleLabel(u.role)}</td>
                      <td className="td">{u.managerId ? nameById.get(u.managerId) || '—' : '—'}</td>
                      <td className="td">
                        {u.active ? (
                          <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-200">Active</span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">Inactive</span>
                        )}
                      </td>
                      <td className="td">{metric ? metric.activeLeads : '—'}</td>
                      <td className="td">
                        {isAdmin ? (
                          <div className="flex justify-end gap-1">
                            <button type="button" className="btn-ghost px-2" aria-label={`Edit ${u.name}`} title="Edit account" onClick={() => setEditing(u)}>
                              <Pencil className="h-4 w-4" aria-hidden />
                            </button>
                            {u.active ? (
                              <button type="button" className="btn-ghost px-2 text-red-600" aria-label={`Deactivate ${u.name}`} title="Deactivate (reassign leads first)" onClick={() => setEditing({ ...u, _deactivate: true })}>
                                <UserX className="h-4 w-4" aria-hidden />
                              </button>
                            ) : (
                              <ActivateButton target={u} onDone={async () => { toast(`${u.name} reactivated.`); await queryClient.invalidateQueries(); }} onError={(e) => toast(apiErrorMessage(e), 'error')} />
                            )}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        title="Create user account"
        description="The new user signs in with this email + password. Role is chosen here by the admin only."
        onClose={() => setCreateOpen(false)}
        footer={<>
          <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={createMutation.isPending} onClick={createForm.handleSubmit((v) => createMutation.mutate(v))}>
            {createMutation.isPending ? 'Creating…' : 'Create account'}
          </button>
        </>}
      >
        <form className="space-y-4" onSubmit={(e) => e.preventDefault()} noValidate>
          <div><label htmlFor="user-name" className="label">Full name *</label><input id="user-name" className="input" {...createForm.register('name')} /><FieldError>{createForm.formState.errors.name?.message || serverErrors.name}</FieldError></div>
          <div><label htmlFor="user-email" className="label">Email *</label><input id="user-email" type="email" className="input" {...createForm.register('email')} /><FieldError>{createForm.formState.errors.email?.message || serverErrors.email}</FieldError></div>
          <div><label htmlFor="user-password" className="label">Temporary password *</label><input id="user-password" type="password" autoComplete="new-password" className="input" {...createForm.register('password')} /><FieldError>{createForm.formState.errors.password?.message}</FieldError></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="user-role" className="label">Role *</label>
              <select id="user-role" className="input" {...createForm.register('role')}>
                <option value="EMPLOYEE">Employee</option>
                <option value="MANAGER">Manager</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            {watchedRole === 'EMPLOYEE' ? (
              <div>
                <label htmlFor="user-manager" className="label">Reports to (manager) *</label>
                <select id="user-manager" className="input" {...createForm.register('managerId')}>
                  <option value="">Choose a manager…</option>
                  {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <FieldError>{createForm.formState.errors.managerId?.message}</FieldError>
              </div>
            ) : null}
          </div>
        </form>
      </Modal>

      {editing ? (
        <EditUserModal
          target={editing}
          managers={managers}
          allUsers={users}
          onClose={() => setEditing(null)}
          onSaved={async (msg) => { toast(msg); setEditing(null); await queryClient.invalidateQueries(); }}
        />
      ) : null}
    </div>
  );
}

function ActivateButton({ target, onDone, onError }) {
  const mutation = useMutation({
    mutationFn: () => api.updateUser(target.id, { active: true }),
    onSuccess: onDone,
    onError,
  });
  return (
    <button type="button" className="btn-ghost px-2 text-green-700" aria-label={`Reactivate ${target.name}`} title="Reactivate" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
      <UserCheck className="h-4 w-4" aria-hidden />
    </button>
  );
}

function EditUserModal({ target, managers, allUsers, onClose, onSaved }) {
  const { toast } = useToast();
  const [name, setName] = useState(target.name);
  const [role, setRole] = useState(target.role);
  const [managerId, setManagerId] = useState(target.managerId || '');
  const [active, setActive] = useState(target._deactivate ? false : target.active);
  const [password, setPassword] = useState('');
  const [reassignToId, setReassignToId] = useState('');
  const [error, setError] = useState('');

  const assignableQuery = useQuery({ queryKey: ['assignable'], queryFn: () => api.assignableUsers() });

  const mutation = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), role, active };
      if (role === 'EMPLOYEE') body.managerId = managerId || null;
      else body.managerId = null;
      if (password.trim()) body.password = password;
      if (!active && reassignToId) body.reassignToId = reassignToId;
      return api.updateUser(target.id, body);
    },
    onSuccess: () => onSaved(active ? 'Account updated.' : 'Account deactivated. Their sessions are revoked.'),
    onError: (e) => { setError(apiErrorMessage(e)); toast(apiErrorMessage(e), 'error'); },
  });

  const reassignCandidates = (assignableQuery.data || allUsers).filter((u) => u.id !== target.id && u.active);

  return (
    <Modal
      open
      title={`Edit ${target.name}`}
      description={target._deactivate ? 'Deactivating revokes this user’s sessions. If they own active leads, choose a new owner — the server will block otherwise.' : 'Role and manager changes are validated by the server.'}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!name.trim() || (role === 'EMPLOYEE' && !managerId) || mutation.isPending} onClick={() => mutation.mutate()}>
          {mutation.isPending ? 'Saving…' : 'Save changes'}
        </button>
      </>}
    >
      <div className="space-y-4">
        <div><label htmlFor="edit-user-name" className="label">Full name *</label><input id="edit-user-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-user-role" className="label">Role *</label>
            <select id="edit-user-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option>
            </select>
          </div>
          {role === 'EMPLOYEE' ? (
            <div>
              <label htmlFor="edit-user-manager" className="label">Reports to *</label>
              <select id="edit-user-manager" className="input" value={managerId} onChange={(e) => setManagerId(e.target.value)}>
                <option value="">Choose a manager…</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          ) : null}
        </div>
        <div><label htmlFor="edit-user-password" className="label">Reset password (optional)</label><input id="edit-user-password" type="password" autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank to keep current" /></div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="h-4 w-4" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Account active (can sign in)
        </label>
        {!active ? (
          <div>
            <label htmlFor="reassign-to" className="label">Reassign their active leads to</label>
            <select id="reassign-to" className="input" value={reassignToId} onChange={(e) => setReassignToId(e.target.value)}>
              <option value="">No active leads / decide later…</option>
              {reassignCandidates.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted">Required by the server if this user owns active leads.</p>
          </div>
        ) : null}
        {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
