import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

// eslint-disable-next-line no-unused-vars
export function notFoundHandler(req, res, next) {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'The requested route was not found.', details: [] },
  });
}

// Single sanitized error response. Stack traces/secrets never reach clients.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details || [] },
    });
  }
  // Mongoose duplicate-key (e.g. concurrent duplicate email / customer).
  if (err && err.code === 11000) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE',
        message: 'A record with the same unique value already exists.',
        details: [],
      },
    });
  }
  // Malformed JSON body from express.json().
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({
      error: { code: 'MALFORMED_JSON', message: 'The request body was not valid JSON.', details: [] },
    });
  }
  if (!env.isTest) {
    // Server-side log only; nothing sensitive is returned to the client.
    console.error('[leaddesk] unhandled error:', err.message);
  }
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.', details: [] },
  });
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
