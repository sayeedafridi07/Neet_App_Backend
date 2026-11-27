import { z } from "zod";
import { formBoolean } from "../../utils/form.js";

// =============================================================================
// Subscription plans (admin)
// =============================================================================

// Amounts are in the smallest currency unit (paise)
const planFields = {
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim().optional(),
  price: z.coerce.number().int().min(0, "Price cannot be negative"),
  originalPrice: z.coerce
    .number()
    .int()
    .min(0, "Original price cannot be negative")
    .nullable()
    .optional(),
  currency: z.string().trim().length(3, "Currency must be a 3-letter code").toUpperCase().optional(),
  validityType: z.enum(["DURATION", "FIXED_DATE"]),
  durationDays: z.coerce.number().int().min(1, "Duration must be at least 1 day").nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  offerValidTill: z.coerce.date().nullable().optional(),
  features: z.array(z.string().trim().min(1)).optional(),
  order: z.coerce.number().int().min(0).optional(),
  isActive: formBoolean.optional(),
};

type ValidityFields = {
  validityType?: "DURATION" | "FIXED_DATE";
  durationDays?: number | null;
  expiresAt?: Date | null;
};

// Shared with the service so updates are checked against the merged plan
export const validityError = (data: ValidityFields) => {
  if (data.validityType === "DURATION" && data.durationDays == null) {
    return { message: "Duration is required for duration plans", path: ["durationDays"] };
  }
  if (data.validityType === "FIXED_DATE") {
    if (data.expiresAt == null) {
      return { message: "Expiry date is required for fixed date plans", path: ["expiresAt"] };
    }
    if (data.expiresAt <= new Date()) {
      return { message: "Expiry date must be in the future", path: ["expiresAt"] };
    }
  }
  return null;
};

export const createSubscriptionPlanSchema = z
  .object(planFields)
  .refine(
    (data) => data.originalPrice == null || data.originalPrice >= data.price,
    { message: "Original price must be greater than or equal to price", path: ["originalPrice"] },
  )
  .superRefine((data, ctx) => {
    const error = validityError(data);
    if (error) ctx.addIssue({ code: "custom", ...error });
  })
  // Store only the field that matches the validity type
  .transform((data) =>
    data.validityType === "DURATION"
      ? { ...data, expiresAt: null }
      : { ...data, durationDays: null },
  );

export const updateSubscriptionPlanSchema = z
  .object(planFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const getSubscriptionPlansSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  isActive: formBoolean.optional(),
});

// =============================================================================
// Checkout & payments (student)
// =============================================================================

export const checkoutSchema = z.object({
  planId: z.uuid("Invalid plan ID"),
});

export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().trim().min(1, "Order ID is required"),
  razorpayPaymentId: z.string().trim().min(1, "Payment ID is required"),
  razorpaySignature: z.string().trim().min(1, "Signature is required"),
});

// =============================================================================
// Subscriptions & payments listing
// =============================================================================

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const dateRange = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
};

export const subscriptionStatusEnum = z.enum(["PENDING", "ACTIVE", "EXPIRED", "CANCELLED"]);
export const paymentStatusEnum = z.enum(["CREATED", "AUTHORIZED", "SUCCESS", "FAILED", "REFUNDED"]);

// Student: own history
export const getMySubscriptionsSchema = z.object({
  ...pagination,
  status: subscriptionStatusEnum.optional(),
});

export const getMyPaymentsSchema = z.object({
  ...pagination,
  status: paymentStatusEnum.optional(),
});

// Admin: all records. `search` matches the user's name or phone.
export const getSubscriptionsSchema = z.object({
  ...pagination,
  ...dateRange,
  status: subscriptionStatusEnum.optional(),
  userId: z.uuid("Invalid user ID").optional(),
  planId: z.uuid("Invalid plan ID").optional(),
  search: z.string().trim().min(1).optional(),
});

export const getPaymentsSchema = z.object({
  ...pagination,
  ...dateRange,
  status: paymentStatusEnum.optional(),
  userId: z.uuid("Invalid user ID").optional(),
  subscriptionId: z.uuid("Invalid subscription ID").optional(),
  search: z.string().trim().min(1).optional(),
});

export type GetMySubscriptionsQuery = z.infer<typeof getMySubscriptionsSchema>;
export type GetMyPaymentsQuery = z.infer<typeof getMyPaymentsSchema>;
export type GetSubscriptionsQuery = z.infer<typeof getSubscriptionsSchema>;
export type GetPaymentsQuery = z.infer<typeof getPaymentsSchema>;

export type CreateSubscriptionPlanData = z.infer<typeof createSubscriptionPlanSchema>;
export type UpdateSubscriptionPlanData = z.infer<typeof updateSubscriptionPlanSchema>;
export type CheckoutData = z.infer<typeof checkoutSchema>;
export type VerifyPaymentData = z.infer<typeof verifyPaymentSchema>;
