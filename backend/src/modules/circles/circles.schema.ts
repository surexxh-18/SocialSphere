import { z } from 'zod';

export const createCircleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Circle name must be at least 2 characters')
    .max(50, 'Circle name cannot exceed 50 characters'),
  description: z
    .string()
    .trim()
    .max(200, 'Description cannot exceed 200 characters')
    .optional(),
});

export const joinCircleSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .min(6, 'Invitation code is required')
    .max(32, 'Invitation code is too long'),
  note: z
    .string()
    .trim()
    .max(160, 'Note cannot exceed 160 characters')
    .optional(),
});

