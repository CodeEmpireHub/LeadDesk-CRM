import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { getScopeUserIds } from '../../utils/scope.js';
import { listCustomers, getCustomer } from './customers.service.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const result = await listCustomers(req.user, await getScopeUserIds(req.user), req.query);
  return res.json({ data: result.data, meta: result.meta });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const data = await getCustomer(req.user, await getScopeUserIds(req.user), req.params.id);
  return res.json({ data });
}));

export default router;
