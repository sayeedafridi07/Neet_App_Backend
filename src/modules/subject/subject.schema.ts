import { z } from "zod";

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
