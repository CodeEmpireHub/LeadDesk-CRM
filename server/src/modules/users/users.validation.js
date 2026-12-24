import { z } from 'zod';

const emailField = z.string().trim().min(1).max(254)
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address');
const passwordField = z.string().min(8, 'Password must be at least 8 characters')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 UTF-8 bytes');
const objectIdField = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');

export const createUserSchema = z.strictObject({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: emailField,
  password: passwordField,
  role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']),
  managerId: z.union([objectIdField, z.null()]).optional(),
});

export const updateUserSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']).optional(),
  active: z.boolean().optional(),
  managerId: z.union([objectIdField, z.null()]).optional(),
  password: passwordField.optional(),
  // Optional atomic reassignment when deactivating a user who owns leads.
  reassignToId: z.union([objectIdField, z.null()]).optional(),
}).refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
