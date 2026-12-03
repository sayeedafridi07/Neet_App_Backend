import { z } from "zod";

const questionsPerSet = z.coerce
  .number()
  .int()
  .min(1, "Questions per set must be at least 1")
  .max(500, "Questions per set must be at most 500");

const durationOptions = z
  .array(z.coerce.number().int().min(1).max(600))
  .min(1, "At least one duration option is required")
  .max(10)
  .transform((d) => [...new Set(d)].sort((a, b) => a - b));

export const createSubjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Subject name must be at least 2 characters"),
  order: z.coerce
    .number()
    .int()
    .min(1, "Order must be a positive integer")
    .optional(),
  questionsPerSet: questionsPerSet.optional(),
  durationOptions: durationOptions.optional(),
});

export const updateSubjectSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Subject name must be at least 2 characters")
      .optional(),
    order: z.coerce
      .number()
      .int()
      .min(1, "Order must be a positive integer")
      .optional(),
    questionsPerSet: questionsPerSet.optional(),
    durationOptions: durationOptions.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const getSubjectsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
});

export type CreateSubjectData = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectData = z.infer<typeof updateSubjectSchema>;
