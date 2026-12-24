// Display helpers. Money arrives from the API as integer paise and is
// formatted as INR; dates are stored in UTC and shown in Asia/Kolkata.

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(paise) {
  const value = Number(paise || 0);
  return inrFormatter.format(value / 100);
}

export function paiseToRupeesInput(paise) {
  return paise ? String(Math.round(Number(paise) / 100)) : '';
}

export function rupeesToPaise(value) {
  const num = Number(String(value || '').replace(/,/g, ''));
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : `${dateTimeFmt.format(d)} IST`;
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';
}

export const STATUS_LABELS = {
  NEW: 'New inquiry',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Interested',
  PROPOSAL: 'Quotation sent',
  WON: 'Converted',
  LOST: 'Not converted',
};

// Text label is always rendered alongside colour (UI_UX §4).
export const STATUS_CLASSES = {
  NEW: 'bg-slate-100 text-slate-700 ring-slate-200',
  CONTACTED: 'bg-blue-50 text-blue-700 ring-blue-200',
  QUALIFIED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  PROPOSAL: 'bg-amber-50 text-amber-700 ring-amber-200',
  WON: 'bg-green-50 text-green-700 ring-green-200',
  LOST: 'bg-red-50 text-red-700 ring-red-200',
};

export const DEAL_STAGE_LABELS = { OPEN: 'Open quotation', WON: 'Converted', LOST: 'Not converted' };

export const DEAL_STAGE_CLASSES = {
  OPEN: 'bg-blue-50 text-blue-700 ring-blue-200',
  WON: 'bg-green-50 text-green-700 ring-green-200',
  LOST: 'bg-red-50 text-red-700 ring-red-200',
};

export function titleCase(value = '') {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

// Value for <input type="datetime-local"> from any ISO date (browser local time).
export function toLocalInputValue(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
