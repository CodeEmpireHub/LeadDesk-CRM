import { z } from 'zod';

const emailField = z.string().trim().max(254)
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address');
const phoneField = z.string().trim().max(30)
  .refine((v) => v === '' || /^\+?[0-9\s\-()]{7,20}$/.test(v), 'Enter a valid phone number');
const objectIdField = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id');
const moneyField = z.number().int('Amount must be a whole number of paise').min(0).max(10000000000);

const leadFields = {
  name: z.string().trim().min(1, 'Lead name is required').max(150),
  company: z.string().trim().max(150).optional(),
  email: emailField.optional(),
  phone: phoneField.optional(),
  source: z.enum(['WEBSITE', 'REFERRAL', 'EMAIL', 'PHONE', 'OTHER']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  estimatedValuePaise: moneyField.optional(),
};

// Strict objects: unknown fields (status, ownerId on PATCH, archivedAt, ...)
// are rejected so clients cannot mass-assign protected fields.
export const createLeadSchema = z.strictObject({
  ...leadFields,
  name: z.string().trim().min(1, 'Lead name is required').max(150),
  ownerId: objectIdField.optional(),
}).refine((v) => Boolean(v.email?.trim() || v.phone?.trim()), {
  message: 'Provide at least an email or a phone number',
  path: ['email'],
});

export const updateLeadSchema = z.strictObject(leadFields)
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const assignmentSchema = z.strictObject({ ownerId: objectIdField });

export const statusSchema = z.strictObject({
  status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST']),
  reason: z.string().trim().max(500).optional(),
});

export const archiveSchema = z.strictObject({
  archived: z.boolean(),
});
