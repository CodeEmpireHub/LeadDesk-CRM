import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, apiErrorMessage } from '../../services/api.js';
import { ErrorState, PageHeader, Spinner } from '../../components/ui/ui.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatINR, STATUS_LABELS } from '../../utils/format.js';

export default function ReportsPage() {
  const { toast } = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [exportSearch, setExportSearch] = useState('');

  const params = useMemo(() => {
    const p = {};
    if (from) p.from = from;
    if (to) p.to = to;
    return p;
  }, [from, to]);

  const summaryQuery = useQuery({ queryKey: ['reports-summary', params], queryFn: () => api.dashboardSummary(params) });
  const teamQuery = useQuery({ queryKey: ['reports-team', params], queryFn: () => api.teamReport(params) });
  const data = summaryQuery.data;
  const team = teamQuery.data?.data || [];
  const monthlyData = (data?.monthlyRevenue || []).map((r) => ({ month: r.month, revenue: Math.round(r.amountPaise / 100) }));
  const teamChart = team.map((r) => ({ owner: r.ownerName.split(' ')[0], won: Math.round(r.wonRevenuePaise / 100), pipeline: Math.round(r.openPipelineValuePaise / 100) }));

  async function handleExport() {
    try {
      await api.exportLeadsCsv({
        ...(exportStatus ? { status: exportStatus } : {}),
        ...(exportSearch.trim() ? { search: exportSearch.trim() } : {}),
      });
      toast('CSV exported. Only leads in your scope are included.');
    } catch (e) {
      toast(apiErrorMessage(e, 'Export failed.'), 'error');
    }
  }

  return (
    <div>
      <PageHeader title="Reports" subtitle="Review team sales, conversions and revenue. Download reports when you need them." />

      <div className="card mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label htmlFor="report-from" className="label">From</label><input id="report-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label htmlFor="report-to" className="label">To</label><input id="report-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div className="flex items-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => { setFrom(''); setTo(''); }}>Reset range</button>
          </div>
        </div>
        <details className="mt-3 text-sm text-muted">
          <summary className="cursor-pointer font-medium text-slate-700">How these metrics are defined</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><strong className="text-ink">Active leads:</strong> non-archived leads not yet Won/Lost.</li>
            <li><strong className="text-ink">Open pipeline value:</strong> sum of open deal amounts (no double-counting of estimates).</li>
            <li><strong className="text-ink">Won revenue:</strong> Won deals whose won date falls in the range — including deals on leads later archived.</li>
            <li><strong className="text-ink">Conversion rate:</strong> won ÷ (won + lost) closed in the range; shown as 0% when nothing closed.</li>
            <li><strong className="text-ink">Overdue tasks:</strong> pending follow-ups past due on non-archived leads.</li>
            <li><strong className="text-ink">Team attribution:</strong> grouped by the lead’s <em>current</em> owner.</li>
          </ul>
        </details>
      </div>

      {summaryQuery.isLoading || teamQuery.isLoading ? (
        <div className="card"><Spinner label="Loading report…" /></div>
      ) : summaryQuery.isError ? (
        <ErrorState message={apiErrorMessage(summaryQuery.error)} onRetry={() => { summaryQuery.refetch(); teamQuery.refetch(); }} />
      ) : data ? (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Active leads', data.activeLeads],
              ['Open pipeline', formatINR(data.openPipelineValuePaise)],
              ['Won revenue (range)', formatINR(data.wonRevenuePaise)],
              ['Conversion (range)', `${Math.round((data.conversionRate || 0) * 100)}% (${data.wonCount}/${data.conversionDenominator})`],
            ].map(([label, value]) => (
              <div key={label} className="card">
                <p className="label">{label}</p>
                <p className="text-xl font-bold text-ink">{value}</p>
              </div>
            ))}
          </div>

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <section className="card" aria-label="Monthly won revenue report chart">
              <h2 className="text-base font-semibold text-ink">Monthly won revenue (₹)</h2>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                    <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Won revenue']} />
                    <Bar dataKey="revenue" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="mt-2 w-full text-sm">
                <caption className="text-left text-xs text-muted">Monthly won revenue values</caption>
                <tbody>
                  {monthlyData.map((r) => <tr key={r.month}><th scope="row" className="py-1 text-left font-normal text-muted">{r.month}</th><td className="py-1 text-right">₹{r.revenue.toLocaleString('en-IN')}</td></tr>)}
                </tbody>
              </table>
            </section>

            <section className="card" aria-label="Team won revenue chart">
              <h2 className="text-base font-semibold text-ink">Won revenue by owner (₹)</h2>
              <div className="h-52">
                {teamChart.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={teamChart}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="owner" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                      <Tooltip formatter={(v, name) => [`₹${Number(v).toLocaleString('en-IN')}`, name === 'won' ? 'Won revenue' : 'Open pipeline']} />
                      <Bar dataKey="won" fill="#2563EB" radius={[4, 4, 0, 0]} name="won" />
                      <Bar dataKey="pipeline" fill="#93C5FD" radius={[4, 4, 0, 0]} name="pipeline" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <p className="pt-10 text-center text-sm text-muted">No team data in this range.</p>}
              </div>
              <p className="mt-2 text-xs text-muted">Blue = won revenue in range · Light blue = current open pipeline.</p>
            </section>
          </div>

          <section className="card mb-4 p-0" aria-label="Team performance table">
            <h2 className="px-5 pt-4 text-base font-semibold text-ink">Team performance</h2>
            <p className="px-5 pb-2 text-xs text-muted">Empty ranges show real zeros — metrics come only from records in your scope.</p>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="border-y border-line bg-slate-50">
                  <tr>
                    <th className="th" scope="col">Owner</th>
                    <th className="th" scope="col">Active leads</th>
                    <th className="th" scope="col">Won</th>
                    <th className="th" scope="col">Lost</th>
                    <th className="th" scope="col">Open pipeline</th>
                    <th className="th" scope="col">Won revenue</th>
                    <th className="th" scope="col">Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {team.length ? team.map((r) => (
                    <tr key={r.ownerId} className="border-b border-line last:border-0">
                      <td className="td font-medium">{r.ownerName}<span className="block text-xs font-normal text-muted">{r.role}</span></td>
                      <td className="td">{r.activeLeads}</td><td className="td">{r.wonCount}</td><td className="td">{r.lostCount}</td>
                      <td className="td">{formatINR(r.openPipelineValuePaise)}</td><td className="td">{formatINR(r.wonRevenuePaise)}</td><td className="td">{r.overdueTasks}</td>
                    </tr>
                  )) : (
                    <tr><td className="td text-muted" colSpan={7}>No team records in scope for this range.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card" aria-label="Export leads CSV">
            <h2 className="text-base font-semibold text-ink">Export leads (CSV)</h2>
            <p className="mt-1 text-sm text-muted">Exports only leads in your scope, with the filters below. Formula-triggering cells are escaped.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
              <div>
                <label htmlFor="export-search" className="label">Search filter</label>
                <input id="export-search" className="input" value={exportSearch} onChange={(e) => setExportSearch(e.target.value)} placeholder="Name, company or email" />
              </div>
              <div>
                <label htmlFor="export-status" className="label">Status filter</label>
                <select id="export-status" className="input" value={exportStatus} onChange={(e) => setExportStatus(e.target.value)}>
                  <option value="">All stages</option>
                  {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <button type="button" className="btn-primary" onClick={handleExport}>
                <Download className="h-4 w-4" aria-hidden /> Export CSV
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">Leads by stage now: {(data.leadsByStatus || []).map((r) => `${STATUS_LABELS[r.status]} ${r.count}`).join(' · ') || 'none'}</p>
          </section>
        </>
      ) : null}
    </div>
  );
}
