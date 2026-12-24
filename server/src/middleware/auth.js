import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { unauthorized, forbidden } from '../utils/AppError.js';

export const AUTH_COOKIE = 'leaddesk_token';
export const CSRF_COOKIE = 'leaddesk_csrf';

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), tokenVersion: user.tokenVersion || 0 },
    env.jwtSecret,
    { expiresIn: env.jwtTtl }
  );
}

/**
 * Require a valid HttpOnly cookie session.
 * Checks: signature+expiry, user still exists & active, and tokenVersion
 * (incremented on logout/deactivation) so revoked tokens fail immediately.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE];
    if (!token) throw unauthorized();
    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw unauthorized('Your session has expired. Please sign in again.');
    }
    const user = await User.findById(payload.sub);
    if (!user || !user.active) throw unauthorized();
    if ((payload.tokenVersion || 0) !== (user.tokenVersion || 0)) {
      throw unauthorized('Your session has been revoked. Please sign in again.');
    }
    req.user = user;
    req.tokenVersion = payload.tokenVersion;
    next();
  } catch (err) {
    next(err);
  }
}

// Role gate used after requireAuth, e.g. requireRole('ADMIN').
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}
