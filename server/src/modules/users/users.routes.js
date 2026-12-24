import { Router } from 'express';
import { list, create, update, team, assignable } from './users.controller.js';
import { createUserSchema, updateUserSchema } from './users.validation.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';

const router = Router();
router.use(requireAuth);

// Order matters: /assignable must be registered before /:id-style routes.
router.get('/assignable', assignable);
router.get('/team', requireRole('ADMIN', 'MANAGER'), team);
router.get('/', requireRole('ADMIN'), list);
router.post('/', requireRole('ADMIN'), csrfProtection, validateBody(createUserSchema), create);
router.patch('/:id', requireRole('ADMIN'), csrfProtection, validateBody(updateUserSchema), update);

export default router;
