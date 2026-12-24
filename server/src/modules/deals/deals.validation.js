import { z } from 'zod';

export const createDealSchema = z.strictObject({
  title: z.string().trim().min(1, 'Deal title is required').max(200),
  // Integer paise; must be positive.
  amountPaise: z.number().int('Amount must be a whole number of paise').min(1, 'Deal amount must be greater than zero').max(10000000000),
});

// Strict: stage changes must go through the lead status endpoint, never here.
export const updateDealSchema = z.strictObject({
  title: z.string().trim().min(1).max(200).optional(),
  amountPaise: z.number().int().min(1).max(10000000000).optional(),
}).refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
