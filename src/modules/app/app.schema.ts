import { z } from "zod";
import { Exam, Language } from "../../generated/prisma/enums.js";

export const createAppSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  exam: z.enum(Exam),
  language: z.enum(Language),
});

// Exam and language identify the app (and its slug), so they cannot be changed
export const updateAppSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
});

export type CreateAppData = z.infer<typeof createAppSchema>;
export type UpdateAppData = z.infer<typeof updateAppSchema>;
