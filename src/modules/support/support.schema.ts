import { z } from "zod";

const categories = [
  "TECHNICAL",
  "PAYMENT",
  "CONTENT",
  "ACCOUNT",
  "FEEDBACK",
  "OTHER",
] as const;

const statuses = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;

export const createTicketSchema = z.object({
  category: z.enum(categories),

  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters")
    .max(2000, "Message must be at most 2000 characters"),
});

export const updateTicketSchema = z.object({
  status: z.enum(statuses),

  adminReply: z
    .string()
    .trim()
    .min(1, "Reply cannot be empty")
    .max(2000, "Reply must be at most 2000 characters")
    .optional(),
});

export const getTicketsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.enum(categories).optional(),
  status: z.enum(statuses).optional(),
  search: z.string().trim().min(1).max(36).optional(),
});

export type CreateTicketData = z.infer<typeof createTicketSchema>;
export type UpdateTicketData = z.infer<typeof updateTicketSchema>;
export type GetTicketsQuery = z.infer<typeof getTicketsSchema>;
