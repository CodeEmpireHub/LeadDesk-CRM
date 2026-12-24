import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { CSRF_COOKIE } from './auth.js';
import { forbidden } from '../utils/AppError.js';

/**
 * CSRF protection for cookie-authenticated state-changing requests:
 * 1) The request Origin (when present) must be our own client origin.
 * 2) The client must echo the CSRF cookie value in the X-CSRF-Token header
 *    (double-submit cookie pattern). The token is issued by GET /auth/csrf
 *    after sign-in; the React app reads it from the (non-HttpOnly) cookie.
 * Login itself is protected by an Origin check + rate limiting instead.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(res) {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
  });
  return token;
}

export function originAllowed(req) {
  const origin = req.get('Origin') || req.get('Referer');
  if (!origin) return true; // non-browser clients (tests/curl) send no Origin
  try {
    const originUrl = new URL(origin);
    const allowed = new URL(env.clientOrigin);
    if (originUrl.host === allowed.host && originUrl.protocol === allowed.protocol) return true;
    // Same-host requests through a reverse proxy / served SPA are trusted.
    if (req.get('host') && originUrl.host === req.get('host')) return true;
  } catch {
    return false;
  }
  return false;
}

export function loginOriginCheck(req, res, next) {
  if (!originAllowed(req)) {
    return next(forbidden('Untrusted request origin.'));
  }
  return next();
}

export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!originAllowed(req)) return next(forbidden('Untrusted request origin.'));
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get('X-CSRF-Token');
  if (!cookieToken || !headerToken) {
    return next(forbidden('Missing CSRF token. Refresh the page and try again.'));
  }
  const a = Buffer.from(String(cookieToken));
  const b = Buffer.from(String(headerToken));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(forbidden('Invalid CSRF token. Refresh the page and try again.'));
  }
  return next();
}
