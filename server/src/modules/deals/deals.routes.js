import { Router } from 'express';
import { listForLead, createForLead, list, update } from './deals.controller.js';
import { createDealSchema, updateDealSchema } from './deals.validation.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';

// Mounted at /api/v1/deals
export const dealsRouter = Router();
dealsRouter.use(requireAuth);
dealsRouter.get('/', list);
dealsRouter.patch('/:id', csrfProtection, validateBody(updateDealSchema), update);

// Mounted at /api/v1/leads (so paths become /leads/:id/deals)
export const leadDealsRouter = Router();
leadDealsRouter.use(requireAuth);
leadDealsRouter.get('/:id/deals', listForLead);
leadDealsRouter.post('/:id/deals', csrfProtection, validateBody(createDealSchema), createForLead);

export default dealsRouter;
