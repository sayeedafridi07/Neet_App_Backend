import { z } from "zod";
import { formBoolean } from "../../utils/form.js";

export const createUserSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid mobile number"),

  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .optional(),

  targetYear: z.number().int().positive().optional(),

  city: z.string().trim().optional(),

  schoolName: z.string().trim().optional(),

  profileComplete: z.boolean().optional(),
});

export const updateUserSchema = z
  .object({
    phone: z
      .string()
      .regex(/^[6-9]\d{9}$/, "Enter a valid mobile number")
      .optional(),

    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .optional(),

    targetYear: z.number().int().positive().optional(),

    city: z.string().trim().optional(),

    schoolName: z.string().trim().optional(),

    profileComplete: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const getUsersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  search: z.string().trim().optional(),
});

// Student self-service edit. Sent as multipart (with an optional "image" file),
// so numbers and booleans arrive as strings. Phone cannot be changed here:
// unknown keys such as `phone` are rejected by `.strict()`.
export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").optional(),

    targetYear: z.coerce.number().int().min(2000).max(2100).optional(),

    city: z.string().trim().optional(),

    schoolName: z.string().trim().optional(),

    removeProfileImage: formBoolean.optional(),
  })
  .strict();

export type UpdateProfileData = z.infer<typeof updateProfileSchema>;
export type CreateUserData = z.infer<typeof createUserSchema>;
export type UpdateUserData = z.infer<typeof updateUserSchema>;
