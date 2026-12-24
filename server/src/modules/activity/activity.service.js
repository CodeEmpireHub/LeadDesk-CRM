import { Activity } from '../../models/Activity.js';

// Append one audit entry. `meta` must contain only safe before/after values
// (never passwords, tokens or hashes).
export async function logActivity({ leadId = null, actorId, type, summary = '', meta = {} }, session) {
  const [entry] = await Activity.create([{ leadId, actorId, type, summary, meta }], { session });
  return entry;
}

// Human-friendly label helpers used in summaries stored at write time.
export function describeChange(field, before, after) {
  return `${field}: ${before ?? '—'} → ${after ?? '—'}`;
}
