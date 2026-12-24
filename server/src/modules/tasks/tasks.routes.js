import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { createTaskSchema, updateTaskSchema } from './tasks.validation.js';
import { createTask, listTasks, updateTask, listTasksForLead } from './tasks.service.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const result = await listTasks(req.user, await getScopeUserIds(req.user), req.query);
  return res.json({ data: result.data, meta: result.meta });
}));

router.post('/', csrfProtection, validateBody(createTaskSchema), asyncHandler(async (req, res) => {
  const data = await createTask(req.user, await getScopeUserIds(req.user), req.validated);
  return res.status(201).json({ data });
}));

router.patch('/:id', csrfProtection, validateBody(updateTaskSchema), asyncHandler(async (req, res) => {
  const data = await updateTask(req.user, await getScopeUserIds(req.user), req.params.id, req.validated);
  return res.json({ data });
}));

router.get('/lead/:leadId', asyncHandler(async (req, res) => {
  const data = await listTasksForLead(req.user, await getScopeUserIds(req.user), req.params.leadId);
  return res.json({ data });
}));

export default router;
