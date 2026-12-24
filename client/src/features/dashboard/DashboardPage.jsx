import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, IndianRupee, ListChecks, Percent, TrendingUp, Users, Plus, ChevronDown, ArrowRight, CheckCircle2, UserPlus } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, apiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { EmptyState, ErrorState, Spinner } from '../../components/ui/ui.jsx';
import { formatDateTime, formatINR, STATUS_LABELS } from '../../utils/format.js';

function KpiCard({ label, value, hint, icon: Icon, tone = "blue" }) {
  return (
    <div className="card ld-kpi">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-sm text-muted">{label}</p>
        <span className={'ld-kpi-icon ld-tone-' + tone} aria-hidden><Icon className="h-5 w-5" /></span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function scopeHint(role) {
  if (role === 'ADMIN') return 'Your company';
  if (role === 'MANAGER') return 'Your team';
  return 'Your sales workspace';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = useMemo(() => {
    const p = {};
    if (from) p.from = from;
    if (to) p.to = to;
    return p;
  }, [from, to]);

  const summaryQuery = useQuery({ queryKey: ['dashboard', params], queryFn: () => api.dashboardSummary(params), placeholderData: (previous) => previous });
  const customerCount = useQuery({ queryKey: ['dashboard-customer-count'], queryFn: () => api.listCustomers({ page: 1, limit: 1 }) });
  const followUpCount = useQuery({ queryKey: ['dashboard-follow-up-count'], queryFn: () => api.listTasks({ page: 1, limit: 1, view: 'ALL', status: 'PENDING' }) });
  const data = summaryQuery.data;
  const chartData = (data?.leadsByStatus || []).map((r) => ({
    stage: STATUS_LABELS[r.status] || r.status,
    leads: r.count,
  }));
  const monthlyData = (data?.monthlyRevenue || []).map((r) => ({ month: r.month, revenue: Math.round(r.amountPaise / 100) }));

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div>
      <section className="ld-dashboard-hero mb-6">
        <div className="ld-dashboard-hero-content">
          <p className="ld-eyebrow">Sales dashboard / {scopeHint(user?.role)}</p>
          <h1>{greeting}, {user?.name?.split(' ')[0] || 'there'}</h1>
          <p>Make every conversation count. Manage your inquiries, follow-ups and customers in one place.</p>
          <Link to="/leads?new=1" className="ld-hero-action"><Plus className="h-5 w-5" aria-hidden /> Add new inquiry</Link>
        </div>
        <div className="ld-hero-steps" aria-hidden="true">
          <div><UserPlus className="h-5 w-5" /><span>Inquiry</span></div><ArrowRight className="h-4 w-4" />
          <div><CalendarClock className="h-5 w-5" /><span>Follow up</span></div><ArrowRight className="h-4 w-4" />
          <div><CheckCircle2 className="h-5 w-5" /><span>Customer</span></div>
        </div>
      </section>

      {summaryQuery.isLoading ? (
        <div className="card"><Spinner label="Loading dashboard…" /></div>
      ) : summaryQuery.isError ? (
        <ErrorState message={apiErrorMessage(summaryQuery.error)} onRetry={() => summaryQuery.refetch()} />
      ) : !data ? (
        <EmptyState title="No dashboard data yet" message="Create a lead to see your first metrics." />
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="New inquiries" value={data.leadsByStatus?.find((r) => r.status === 'NEW')?.count ?? 0} hint="Waiting for first contact" icon={ListChecks} />
            <KpiCard label="Pending follow-ups" value={followUpCount.data?.meta?.total ?? (followUpCount.isLoading ? '...' : '-')} hint={data.overdueTasks + ' overdue'} icon={CalendarClock} tone="amber" />
            <KpiCard label="Total customers" value={customerCount.data?.meta?.total ?? (customerCount.isLoading ? '...' : '-')} hint="Converted to customers" icon={Users} tone="violet" />
            <KpiCard label="Sales revenue" value={formatINR(data.wonRevenuePaise)} hint={from || to ? 'Selected date range' : 'Last 30 days'} icon={IndianRupee} tone="green" />
          </div>
          {customerCount.isError || followUpCount.isError ? <p className="mb-4 text-sm text-red-700">Some counts could not load. <button type="button" className="font-semibold underline" onClick={() => { customerCount.refetch(); followUpCount.refetch(); }}>Retry</button></p> : null}

          <section className="card ld-get-started mb-5" aria-label="Getting started">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Quick start</p>
              <h2 className="mt-1 text-lg font-semibold text-ink">From inquiry to customer in 3 steps</h2>
              <p className="mt-1 text-sm text-muted">A lead is someone interested in your product or service.</p>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {[
                { n: '01', icon: UserPlus, title: 'Add an inquiry', text: 'Save a name, phone or email so you can contact them.', to: '/leads?new=1', action: 'Add inquiry' },
                { n: '02', icon: CalendarClock, title: 'Follow up & send a quote', text: 'Record conversations and track interested leads.', to: '/pipeline', action: 'View sales pipeline' },
                { n: '03', icon: CheckCircle2, title: 'Convert to a customer', text: 'Once the customer accepts your quote, mark the lead converted.', to: '/customers', action: 'View customers' },
              ].map((step) => (
                <motion.div key={step.n} whileHover={{ y: -2 }} className="h-full">
                <Link to={step.to} className="ld-guide-card">
                  <div className="mb-3 flex items-center justify-between"><span className="ld-kpi-icon ld-tone-blue"><step.icon className="h-5 w-5" aria-hidden /></span><span className="text-xs font-semibold text-muted">{step.n}</span></div>
                  <h3 className="mt-1 font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1 text-sm leading-5 text-muted">{step.text}</p>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary">{step.action}<ArrowRight className="h-4 w-4" aria-hidden /></span>
                </Link>
                </motion.div>
              ))}
            </div>
          </section>

          <details className="card mb-5" aria-label="Detailed sales analytics">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-ink">
              Detailed sales analytics <ChevronDown className="h-5 w-5 text-muted" aria-hidden />
            </summary>
            <p className="mt-2 text-sm text-muted">See sales trends, open quotations and the percentage of closed inquiries that became customers.</p>
            {summaryQuery.isFetching ? <p className="mt-2 text-xs text-muted" role="status">Updating analytics...</p> : null}
            <div className="my-4 flex flex-wrap items-end gap-2">
              <div><label htmlFor="dash-from" className="label">From</label><input id="dash-from" type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div><label htmlFor="dash-to" className="label">To</label><input id="dash-to" type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></div>
              {(from || to) ? <button type="button" className="btn-secondary" onClick={() => { setFrom(''); setTo(''); }}>Reset</button> : null}
            </div>
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <KpiCard label="Active leads" value={data.activeLeads} hint="Not yet closed" icon={ListChecks} />
              <KpiCard label="Open quotations" value={formatINR(data.openPipelineValuePaise)} hint="Value of open deals" icon={TrendingUp} />
              <KpiCard label="Conversion rate" value={Math.round((data.conversionRate || 0) * 100) + '%'} hint={data.wonCount + ' converted of ' + data.conversionDenominator + ' closed'} icon={Percent} />
            </div>

          <div className="mb-5 grid gap-4 lg:grid-cols-2">
            <section className="card" aria-label="Leads by stage chart">
              <h2 className="text-base font-semibold text-ink">Leads by stage</h2>
              <p className="mb-2 text-xs text-muted">How many inquiries are at each stage.</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 12 }} aria-label="Bar chart of lead counts by stage">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="stage" width={105} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="leads" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Leads by stage values">
                {chartData.map((r) => <li key={r.stage}>{r.stage}: <strong className="text-ink">{r.leads}</strong></li>)}
              </ul>
            </section>

            <section className="card" aria-label="Monthly won revenue chart">
              <h2 className="text-base font-semibold text-ink">Monthly sales revenue (₹)</h2>
              <p className="mb-2 text-xs text-muted">Sales grouped by the month each customer accepted a quotation ({data.range ? `${formatDateTime(data.range.from)} – ${formatDateTime(data.range.to)}` : 'selected range'}).</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} aria-label="Bar chart of monthly won revenue">
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                    <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Sales revenue']} />
                    <Bar dataKey="revenue" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Monthly revenue values">
                {monthlyData.map((r) => <li key={r.month}>{r.month}: <strong className="text-ink">₹{r.revenue.toLocaleString('en-IN')}</strong></li>)}
              </ul>
            </section>
          </div>

          </details>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="card" aria-label="Follow-ups needing attention">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">Follow-ups</h2>
                <Link to="/tasks" className="text-sm font-medium text-primary hover:underline">View all</Link>
              </div>
              <h3 className="label">Due today</h3>
              {data.todayTasks?.length ? (
                <ul className="mb-4 space-y-2">
                  {data.todayTasks.map((t) => (
                    <li key={t.id} className="text-sm">
                      {t.lead ? <Link className="font-medium text-primary hover:underline" to={`/leads/${t.lead.id}`}>{t.lead.name}</Link> : 'Lead'} — {t.title}
                      <span className="block text-xs text-muted">{formatDateTime(t.dueAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mb-4 text-sm text-muted">Nothing due today.</p>}
              <h3 className="label">Needs attention</h3>
              {data.overdueTaskList?.length ? (
                <ul className="space-y-2">
                  {data.overdueTaskList.map((t) => (
                    <li key={t.id} className="text-sm">
                      {t.lead ? <Link className="font-medium text-primary hover:underline" to={`/leads/${t.lead.id}`}>{t.lead.name}</Link> : 'Lead'} — {t.title}
                      <span className="block text-xs font-medium text-red-600">{formatDateTime(t.dueAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">No overdue follow-ups. Nice work.</p>}
            </section>

            <section className="card lg:col-span-2" aria-label="Recent activity">
              <h2 className="mb-3 text-base font-semibold text-ink">Recent activity</h2>
              {data.recentActivity?.length ? (
                <ul className="space-y-3">
                  {data.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0">
                      <div>
                        <p className="text-sm text-ink">{a.summary || a.type}</p>
                        <p className="text-xs text-muted">{a.actor?.name || 'System'} · {formatDateTime(a.createdAt)}</p>
                      </div>
                      {a.leadId ? <Link to={`/leads/${a.leadId}`} className="shrink-0 text-xs font-medium text-primary hover:underline">Open lead</Link> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">No activity yet in your scope.</p>}
            </section>
          </div>

          {data.teamPerformance?.length ? (
            <details className="card mt-5" aria-label="Team performance">
              <summary className="cursor-pointer text-base font-semibold text-ink">Team performance</summary>
              <p className="mb-3 text-xs text-muted">Grouped by each lead’s current owner. Sales revenue uses the selected date range.</p>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead className="border-b border-line bg-slate-50">
                    <tr>
                      <th className="th" scope="col">Owner</th>
                      <th className="th" scope="col">Active leads</th>
                      <th className="th" scope="col">Converted (range)</th>
                      <th className="th" scope="col">Not converted (range)</th>
                      <th className="th" scope="col">Open pipeline</th>
                      <th className="th" scope="col">Sales revenue</th>
                      <th className="th" scope="col">Overdue tasks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.teamPerformance.map((row) => (
                      <tr key={row.ownerId} className="border-b border-line last:border-0">
                        <td className="td font-medium">{row.ownerName}<span className="block text-xs font-normal text-muted">{row.role}</span></td>
                        <td className="td">{row.activeLeads}</td>
                        <td className="td">{row.wonCount}</td>
                        <td className="td">{row.lostCount}</td>
                        <td className="td">{formatINR(row.openPipelineValuePaise)}</td>
                        <td className="td">{formatINR(row.wonRevenuePaise)}</td>
                        <td className="td">{row.overdueTasks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
