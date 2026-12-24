import { User } from '../../models/User.js';
import { normalizeEmail } from '../../utils/helpers.js';
import { unauthenticatedGeneric } from './auth.errors.js';

export async function findUserByEmailForAuth(email) {
  // passwordHash is select:false, so explicitly opt in only for comparison.
  return User.findOne({ email: normalizeEmail(email) }).select('+passwordHash');
}

export async function verifyCredentials(email, password) {
  const user = await findUserByEmailForAuth(email);
  // Generic failure for unknown email / wrong password / inactive account,
  // so attackers cannot enumerate accounts.
  if (!user || !user.active) throw unauthenticatedGeneric();
  const ok = await user.comparePassword(password);
  if (!ok) throw unauthenticatedGeneric();
  return user;
}
