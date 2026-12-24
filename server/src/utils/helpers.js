import mongoose from 'mongoose';

// Escape user text before putting it inside a RegExp (search boxes).
export function escapeRegExp(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

// Parse ?page=&limit= with safe caps. Page size is capped at 100 (spec).
export function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limitRaw = Number.parseInt(query.limit, 10) || 20;
  const limit = Math.min(100, Math.max(1, limitRaw));
  return { page, limit, skip: (page - 1) * limit };
}

// Parse ?sort=field:asc|desc against a whitelist; unknown fields fall back.
export function parseSort(query, allowed, fallback = { createdAt: -1 }) {
  if (!query.sort || typeof query.sort !== 'string') return fallback;
  const [field, dir] = query.sort.split(':');
  if (!allowed.includes(field)) return fallback;
  return { [field]: dir === 'asc' ? 1 : -1 };
}

export function paginatedResponse(res, data, { page, limit, total }) {
  return res.json({
    data,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Dates are stored in UTC. The UI business day is Asia/Kolkata (UTC+05:30, no DST).
export function startOfIstDay(date = new Date()) {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 60 * 60 * 1000);
}
export function endOfIstDay(date = new Date()) {
  return new Date(startOfIstDay(date).getTime() + 24 * 60 * 60 * 1000);
}

// Prevent spreadsheet formula injection in CSV exports (spec F6).
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
