import { useNavigate } from 'react-router-dom';
import { Briefcase, LogOut } from 'lucide-react';
import { useAuth } from '../../app/AuthContext.jsx';
import { PageHeader } from '../../components/ui/ui.jsx';
import { formatDate } from '../../utils/format.js';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" subtitle="Your account and app information. Only implemented controls are shown here." />
      <section className="card mb-4" aria-label="Account information">
        <h2 className="mb-3 text-base font-semibold text-ink">Account</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted">Name</dt><dd className="font-medium">{user?.name}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="font-medium">{user?.email}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Role</dt><dd className="font-medium">{user?.role}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Account since</dt><dd className="font-medium">{formatDate(user?.createdAt)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Status</dt><dd className="font-medium">{user?.active ? 'Active' : 'Inactive'}</dd></div>
        </dl>
        <button type="button" className="btn-danger mt-5" onClick={handleLogout}>
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
        <p className="mt-2 text-xs text-muted">Signing out revokes your session tokens on the server.</p>
      </section>
      <section className="card" aria-label="About LeadDesk CRM">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-white" aria-hidden><Briefcase className="h-5 w-5" /></span>
          <div>
            <h2 className="text-base font-semibold text-ink">LeadDesk CRM v1.0</h2>
            <p className="text-sm text-muted">React + Vite · Express REST API · MongoDB · JWT cookie sessions</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          A single-organization CRM for small B2B sales teams: role-scoped leads, a guided pipeline with
          atomic customer conversion, deals, follow-ups, notes, an audit trail, and scoped reporting/CSV export.
        </p>
      </section>
    </div>
  );
}
