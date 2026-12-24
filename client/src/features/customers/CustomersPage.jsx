import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, apiErrorMessage } from '../../services/api.js';
import { EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from '../../components/ui/ui.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['customers', page, search],
    queryFn: () => api.listCustomers({ page, limit: 20, ...(search.trim() ? { search: search.trim() } : {}) }),
  });
  const customers = query.data?.data || [];
  const meta = query.data?.meta || { page: 1, totalPages: 1, total: 0 };

  return (
    <div>
      <PageHeader title="Customers" subtitle="The people and companies that have accepted your quotations. New customers appear here automatically after conversion." />
      <div className="card mb-4">
        <label htmlFor="customer-search" className="label">Search customers</label>
        <input id="customer-search" className="input max-w-md" placeholder="Name, company or email" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      {query.isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : query.isError ? (
        <ErrorState message={apiErrorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : customers.length === 0 ? (
        <EmptyState title="No customers yet" message="When you convert an inquiry in the sales pipeline, its customer record appears here automatically." action={<Link to="/pipeline" className="btn-primary">Open pipeline</Link>} />
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="border-b border-line bg-slate-50">
                <tr>
                  <th className="th" scope="col">Customer</th>
                  <th className="th" scope="col">Company</th>
                  <th className="th" scope="col">Owner</th>
                  <th className="th" scope="col">Sales value</th>
                  <th className="th" scope="col">Converted</th>
                  <th className="th" scope="col">Original lead</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                    <td className="td"><Link to={`/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link><span className="block text-xs text-muted">{c.email}</span></td>
                    <td className="td">{c.company || '—'}</td>
                    <td className="td">{c.owner?.name || '—'}</td>
                    <td className="td">{formatINR(c.wonValuePaise)}</td>
                    <td className="td">{formatDate(c.convertedAt)}</td>
                    <td className="td">{c.lead ? <Link to={`/leads/${c.lead.id}`} className="text-primary hover:underline">View lead</Link> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-3"><Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPage={setPage} /></div>
        </div>
      )}
    </div>
  );
}
