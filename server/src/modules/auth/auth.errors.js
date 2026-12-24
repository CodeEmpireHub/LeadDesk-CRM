import { AppError } from '../../utils/AppError.js';

export function unauthenticatedGeneric() {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
}
