import { Note } from '../../models/Note.js';
import { conflict } from '../../utils/AppError.js';
import { logActivity } from '../activity/activity.service.js';
import { getLeadInScope } from '../leads/leads.service.js';
import { parsePagination } from '../../utils/helpers.js';

export async function listNotes(user, scopeIds, leadId) {
  const lead = await getLeadInScope(user, scopeIds, leadId);
  const notes = await Note.find({ leadId: lead._id })
    .populate('authorId', 'name role')
    .sort({ createdAt: -1 })
    .lean();
  return notes.map((n) => ({
    ...n,
    id: String(n._id),
    authorId: n.authorId ? String(n.authorId._id) : String(n.authorId),
    author: n.authorId ? { id: String(n.authorId._id), name: n.authorId.name, role: n.authorId.role } : null,
  }));
}

export async function createNote(user, scopeIds, leadId, body) {
  const lead = await getLeadInScope(user, scopeIds, leadId);
  if (lead.archivedAt) throw conflict('LEAD_ARCHIVED', 'Restore the lead before adding a note.');
  // Plain text only (zod trims/validates length; React escapes on render).
  const note = await Note.create({ leadId: lead._id, authorId: user._id, body: body.body.trim() });
  await logActivity({
    leadId: lead._id,
    actorId: user._id,
    type: 'NOTE_CREATED',
    summary: `Note added by ${user.name}`,
    meta: { noteId: String(note._id), length: note.body.length },
  });
  const populated = await Note.findById(note._id).populate('authorId', 'name role').lean();
  return {
    ...populated,
    id: String(populated._id),
    authorId: populated.authorId ? String(populated.authorId._id) : String(user._id),
    author: populated.authorId
      ? { id: String(populated.authorId._id), name: populated.authorId.name, role: populated.authorId.role }
      : { id: String(user._id), name: user.name, role: user.role },
  };
}

export { parsePagination };
