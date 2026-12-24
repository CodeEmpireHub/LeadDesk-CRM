import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { login, logout, me, csrf } from './auth.controller.js';
import { loginSchema } from './auth.validation.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { csrfProtection, loginOriginCheck } from '../../middleware/csrf.js';
import { env } from '../../config/env.js';

const router = Router();

// Brute-force protection on sign-in. Generous in tests so suites don't flake.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Try again later.', details: [] } },
});

router.post('/login', loginLimiter, loginOriginCheck, validateBody(loginSchema), login);
router.post('/logout', requireAuth, csrfProtection, logout);
router.get('/me', requireAuth, me);
router.get('/csrf', requireAuth, csrf);

export default router;
