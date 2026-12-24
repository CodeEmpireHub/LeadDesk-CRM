import { z } from 'zod';

const objectIdField = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid lead id');

export const createTaskSchema = z.strictObject({
  leadId: objectIdField,
  title: z.string().trim().min(1, 'Task title is required').max(200),
  dueAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
});

export const updateTaskSchema = z.strictObject({
  title: z.string().trim().min(1).max(200).optional(),
  dueAt: z.string().datetime({ offset: true }).or(z.string().datetime()).optional(),
  status: z.enum(['PENDING', 'COMPLETED']).optional(),
}).refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
