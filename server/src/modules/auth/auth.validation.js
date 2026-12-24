import { z } from 'zod';

export const loginSchema = z.strictObject({
  email: z.string().trim().min(1, 'Email is required').max(254),
  password: z.string().min(1, 'Password is required').max(200),
});
