import { z } from "zod";

// FCM topics every student device is subscribed to on token registration.
// A student sees broadcasts sent to any of these topics.
export const NOTIFICATION_TOPICS = ["all-students"] as const;

export const DEFAULT_TOPIC = NOTIFICATION_TOPICS[0];

const targetTypes = ["TOPIC", "USER"] as const;

const statuses = [
  "PENDING",
  "SCHEDULED",
  "PROCESSING",
  "SENT",
  "FAILED",
  "CANCELLED",
] as const;

export const registerTokenSchema = z.object({
  fcmToken: z.string().trim().min(1, "FCM token is required").max(4096),
});

export const createNotificationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(100, "Title must be at most 100 characters"),

    body: z
      .string()
      .trim()
      .min(1, "Body is required")
      .max(500, "Body must be at most 500 characters"),

    imageUrl: z.url().optional(),

    // FCM data payloads only accept string values
    data: z.record(z.string(), z.string()).optional(),

    targetType: z.enum(targetTypes),
    topic: z.enum(NOTIFICATION_TOPICS).optional(),
    userId: z.uuid().optional(),

    // ISO string with offset, e.g. 2026-12-10T18:30:00.000Z; stored in UTC
    scheduledAt: z.iso
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .refine((date) => date > new Date(), "Scheduled time must be in the future")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === "TOPIC") {
      if (!data.topic) {
        ctx.addIssue({
          code: "custom",
          path: ["topic"],
          message: "Topic is required for topic notifications",
        });
      }

      if (data.userId) {
        ctx.addIssue({
          code: "custom",
          path: ["userId"],
          message: "User is not allowed for topic notifications",
        });
      }
    }

    if (data.targetType === "USER") {
      if (!data.userId) {
        ctx.addIssue({
          code: "custom",
          path: ["userId"],
          message: "User is required for user notifications",
        });
      }

      if (data.topic) {
        ctx.addIssue({
          code: "custom",
          path: ["topic"],
          message: "Topic is not allowed for user notifications",
        });
      }
    }
  });

export const getMyNotificationsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const getNotificationsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  targetType: z.enum(targetTypes).optional(),
  status: z.enum(statuses).optional(),
});

export type RegisterTokenData = z.infer<typeof registerTokenSchema>;
export type CreateNotificationData = z.infer<typeof createNotificationSchema>;
export type GetMyNotificationsQuery = z.infer<typeof getMyNotificationsSchema>;
export type GetNotificationsQuery = z.infer<typeof getNotificationsSchema>;
