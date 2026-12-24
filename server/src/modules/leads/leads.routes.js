import { Router } from 'express';
import { list, create, detail, update, assign, archive, changeStatus } from './leads.controller.js';
import {
  createLeadSchema, updateLeadSchema, assignmentSchema, statusSchema, archiveSchema,
} from './leads.validation.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';

const router = Router();
router.use(requireAuth);

router.get('/', list);
router.post('/', csrfProtection, validateBody(createLeadSchema), create);
router.get('/:id', detail);
router.patch('/:id', csrfProtection, validateBody(updateLeadSchema), update);
router.patch('/:id/assignment', csrfProtection, validateBody(assignmentSchema), assign);
router.patch('/:id/status', csrfProtection, validateBody(statusSchema), changeStatus);
router.patch('/:id/archive', csrfProtection, validateBody(archiveSchema), archive);

export default router;
