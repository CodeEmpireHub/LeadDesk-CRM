import { Suspense, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Spinner } from '../ui/ui.jsx';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Briefcase, CalendarClock, ClipboardList, FolderKanban, LayoutDashboard,
  LogOut, Menu, Settings, Users, X, BarChart3, Handshake,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext.jsx';
import { initials } from '../../utils/format.js';
import { api } from '../../services/api.js';
import ThemeToggle from '../ui/ThemeToggle.jsx';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace', roles: null },
  { to: '/leads', label: 'Leads & inquiries', icon: ClipboardList, group: 'Sales', roles: null },
  { to: '/pipeline', label: 'Sales pipeline', icon: FolderKanban, group: 'Sales', roles: null },
  { to: '/deals', label: 'Quotations & deals', icon: Handshake, group: 'Sales', roles: null },
  { to: '/customers', label: 'Customers', icon: Briefcase, group: 'Sales', roles: null },
  { to: '/tasks', label: 'Follow-ups', icon: CalendarClock, group: 'Sales', roles: null },
  { to: '/team', label: 'Team', icon: Users, group: 'Management', roles: ['ADMIN', 'MANAGER'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, group: 'Management', roles: ['ADMIN', 'MANAGER'] },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'Account', roles: null },
];

function roleLabel(role) {
  return role ? role.charAt(0) + role.slice(1).toLowerCase() : '';
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Make sure a fresh CSRF cookie exists for mutation requests.
  useEffect(() => {
    api.csrf().catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  async function handleLogout() {
    setMenuOpen(false);
    setDrawerOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  const visibleNav = NAV.filter((item) => !item.roles || (user && item.roles.includes(user.role)));

  const navContent = (
    <nav aria-label="Primary" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
      {visibleNav.map((item, index) => (
        <div key={item.to}>
          {index === 0 || visibleNav[index - 1].group !== item.group ? (
            <p className="mb-1 mt-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{item.group}</p>
          ) : null}
        <NavLink
          key={item.to}
          to={item.to}
          onClick={() => setDrawerOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive ? 'ld-nav-active text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          <item.icon className="h-5 w-5 shrink-0" aria-hidden />
          {item.label}
        </NavLink>
        </div>
      ))}
    </nav>
  );

  const sidebarFooter = user ? (
    <div className="border-t border-white/10 px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white" aria-hidden>
          {initials(user.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-slate-400">{roleLabel(user.role)} · {user.email}</p>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-appbg">
      {/* Desktop sidebar */}
      <aside className="ld-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar lg:flex" aria-label="Sidebar">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white" aria-hidden>
            <Briefcase className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold leading-tight text-white">LeadDesk CRM</p>
            <p className="text-xs leading-tight text-slate-400">Sales & customer workspace</p>
          </div>
        </div>
        {navContent}
        {sidebarFooter}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
          {/* Clickable backdrop (decorative, aria-hidden); Escape key also closes. */}
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setDrawerOpen(false)} aria-hidden />
          <aside className="ld-sidebar absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar" aria-label="Mobile navigation">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <p className="text-sm font-bold text-white">LeadDesk CRM</p>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {navContent}
            {sidebarFooter}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="ld-topbar sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button type="button" className="btn-ghost px-2 lg:hidden" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}>
              <Menu className="h-5 w-5" aria-hidden />
            </button>
            <p className="text-sm font-medium text-muted">
              {user ? `${roleLabel(user.role)} workspace` : 'LeadDesk'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <ThemeToggle />
            <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Account menu for ${user?.name || 'user'}`}
              className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white" aria-hidden>
                {initials(user?.name || '')}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[10rem] truncate text-sm font-medium text-ink">{user?.name}</span>
                <span className="block text-xs text-muted">{roleLabel(user?.role)}</span>
              </span>
            </button>
            {menuOpen ? (
              <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-56 rounded-card border border-line bg-surface p-1.5 shadow-lg">
                <p className="px-2.5 py-2 text-xs text-muted">
                  Signed in as <span className="font-medium text-ink">{user?.email}</span>
                </p>
                <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-ink hover:bg-slate-100" onClick={() => { setMenuOpen(false); navigate('/settings'); }}>
                  <Settings className="h-4 w-4" aria-hidden /> Account settings
                </button>
                <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-700 hover:bg-red-50" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" aria-hidden /> Sign out
                </button>
              </div>
            ) : null}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8">
          <motion.div key={location.pathname} initial={{ opacity: 0.8, y: 5 }} animate={{ opacity: 1, y: 0 }}>
            <Suspense fallback={<div className="card"><Spinner label="Loading workspace." /></div>}>
              <Outlet />
            </Suspense>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
