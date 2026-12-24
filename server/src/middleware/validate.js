import { unprocessable } from '../utils/AppError.js';

// Validate req.body with a Zod schema. All schemas are strict objects, so
// unknown/mass-assignment fields (e.g. sending `ownerId` to PATCH /leads/:id)
// are rejected with 422 instead of being silently applied.
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(unprocessable('VALIDATION_ERROR', 'Please check the highlighted fields.', details));
    }
    req.validated = result.data;
    return next();
  };
}
