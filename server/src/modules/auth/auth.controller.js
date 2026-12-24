import { asyncHandler } from '../../middleware/errorHandler.js';
import { AUTH_COOKIE } from '../../middleware/auth.js';
import { cookieOptions } from '../../config/env.js';
import { issueCsrfToken } from '../../middleware/csrf.js';
import { verifyCredentials } from './auth.service.js';
import { signToken } from '../../middleware/auth.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated;
  const user = await verifyCredentials(email, password);
  const token = signToken(user);
  res.cookie(AUTH_COOKIE, token, cookieOptions());
  const csrfToken = issueCsrfToken(res);
  return res.json({ data: safeUser(user), csrfToken });
});

export const logout = asyncHandler(async (req, res) => {
  // MVP rule (documented): logout increments tokenVersion, revoking ALL of
  // this user's sessions/tokens. Then clear cookies with the exact options
  // they were set with.
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  res.clearCookie(AUTH_COOKIE, cookieOptions());
  res.clearCookie('leaddesk_csrf', { ...cookieOptions(), httpOnly: false });
  return res.json({ data: { loggedOut: true } });
});

export const me = asyncHandler(async (req, res) => {
  return res.json({ data: safeUser(req.user) });
});

export const csrf = asyncHandler(async (req, res) => {
  const csrfToken = issueCsrfToken(res);
  return res.json({ data: { csrfToken } });
});

function safeUser(user) {
  const obj = typeof user.toJSON === 'function' ? user.toJSON() : user;
  return {
    id: String(obj._id || obj.id),
    name: obj.name,
    email: obj.email,
    role: obj.role,
    managerId: obj.managerId ? String(obj.managerId) : null,
    active: obj.active,
    createdAt: obj.createdAt,
  };
}
