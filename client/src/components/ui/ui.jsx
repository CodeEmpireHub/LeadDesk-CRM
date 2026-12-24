import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { DEAL_STAGE_CLASSES, DEAL_STAGE_LABELS, STATUS_CLASSES, STATUS_LABELS } from '../../utils/format.js';

export function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_CLASSES[status] || STATUS_CLASSES.NEW}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function DealStageBadge({ stage }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${DEAL_STAGE_CLASSES[stage] || ''}`}>
      {DEAL_STAGE_LABELS[stage] || stage || '-'}
    </span>
  );
}

export function PriorityLabel({ priority }) {
  const cls =
    priority === 'HIGH'
      ? 'text-red-700'
      : priority === 'MEDIUM'
        ? 'text-amber-700'
        : 'text-slate-500';
  return <span className={`font-medium ${cls}`}>{priority ? priority.charAt(0) + priority.slice(1).toLowerCase() : '—'}</span>;
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <div className="card p-0" aria-busy="true" aria-label="Loading table">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="border-b border-line bg-slate-50">
            <tr>{Array.from({ length: cols }).map((_, i) => <th key={i} className="th"><span className="block h-3 w-20 rounded bg-slate-200" /></th>)}</tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r} className="border-b border-line last:border-0">
                {Array.from({ length: cols }).map((_, c) => (
                  <td key={c} className="td"><span className="block h-3.5 w-full max-w-[10rem] rounded bg-slate-100" /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-base font-semibold text-ink">{title}</p>
      {message ? <p className="max-w-md text-sm text-muted">{message}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center" role="alert">
      <p className="text-base font-semibold text-red-700">Something went wrong</p>
      <p className="max-w-md text-sm text-muted">{message}</p>
      {onRetry ? (
        <button type="button" className="btn-secondary mt-2" onClick={onRetry}>Retry</button>
      ) : null}
    </div>
  );
}

export function Pagination({ page, totalPages, total, onPage }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
      <p className="text-xs text-muted">
        Page {page} of {totalPages} · {total} record{total === 1 ? '' : 's'}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-secondary px-2.5" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className="btn-secondary px-2.5" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function FieldError({ children }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-red-600" role="alert">{children}</p>;
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-ink sm:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
