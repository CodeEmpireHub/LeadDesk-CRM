import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { listNotes, createNote } from './notes.service.js';

const noteSchema = z.strictObject({
  body: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

const router = Router();
router.use(requireAuth);

router.get('/:id/notes', asyncHandler(async (req, res) => {
  const data = await listNotes(req.user, await getScopeUserIds(req.user), req.params.id);
  return res.json({ data });
}));

router.post('/:id/notes', csrfProtection, validateBody(noteSchema), asyncHandler(async (req, res) => {
  const data = await createNote(req.user, await getScopeUserIds(req.user), req.params.id, req.validated);
  return res.status(201).json({ data });
}));

export default router;
