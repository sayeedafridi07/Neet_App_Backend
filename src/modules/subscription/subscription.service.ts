import crypto from "node:crypto";

import prisma from "../../config/prisma.js";
import razorpay from "../../config/razorpay.js";
import { AppError } from "../../utils/app-error.js";
import type { Prisma } from "../../generated/prisma/client.js";

import { validityError } from "./subscription.schema.js";
import type {
  CheckoutData,
  CreateSubscriptionPlanData,
  GetMyPaymentsQuery,
  GetMySubscriptionsQuery,
  GetPaymentsQuery,
  GetSubscriptionsQuery,
  UpdateSubscriptionPlanData,
  VerifyPaymentData,
} from "./subscription.schema.js";

// =============================================================================
// Subscription plans (admin)
// =============================================================================

const findPlanOrThrow = async (appId: string, id: string) => {
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id, appId } });

  if (!plan) {
    throw new AppError(404, "Subscription plan not found");
  }

  return plan;
};

export const getSubscriptionPlans = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
  isActive?: boolean,
) => {
  const skip = (page - 1) * limit;

  const where = {
    appId,
    ...(isActive === undefined ? {} : { isActive }),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { description: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [plans, total] = await Promise.all([
    prisma.subscriptionPlan.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    }),
    prisma.subscriptionPlan.count({ where }),
  ]);

  return {
    plans,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getSubscriptionPlanById = async (appId: string, id: string, activeOnly = false) => {
  const plan = await findPlanOrThrow(appId, id);

  if (activeOnly && !plan.isActive) {
    throw new AppError(404, "Subscription plan not found");
  }

  return plan;
};

export const createSubscriptionPlan = async (
  appId: string,
  data: CreateSubscriptionPlanData,
) => {
  return prisma.subscriptionPlan.create({ data: { ...data, appId } });
};

export const updateSubscriptionPlan = async (
  appId: string,
  id: string,
  data: UpdateSubscriptionPlanData,
) => {
  const plan = await findPlanOrThrow(appId, id);

  const price = data.price ?? plan.price;
  const originalPrice =
    data.originalPrice === undefined ? plan.originalPrice : data.originalPrice;

  if (originalPrice != null && originalPrice < price) {
    throw new AppError(
      400,
      "Original price must be greater than or equal to price",
    );
  }

  const validityType = data.validityType ?? plan.validityType;
  const merged = {
    validityType,
    durationDays:
      data.durationDays === undefined ? plan.durationDays : data.durationDays,
    expiresAt: data.expiresAt === undefined ? plan.expiresAt : data.expiresAt,
  };

  const error = validityError(merged);
  if (error) {
    throw new AppError(400, error.message);
  }

  return prisma.subscriptionPlan.update({
    where: { id, appId },
    data: {
      ...data,
      // Clear the field that doesn't apply to the validity type
      ...(validityType === "DURATION"
        ? { expiresAt: null }
        : { durationDays: null }),
    },
  });
};

export const toggleStatus = async (appId: string, id: string) => {
  const plan = await findPlanOrThrow(appId, id);

  return prisma.subscriptionPlan.update({
    where: { id, appId },
    data: { isActive: !plan.isActive },
  });
};

export const deleteSubscriptionPlan = async (appId: string, id: string) => {
  await findPlanOrThrow(appId, id);

  const subscriptionCount = await prisma.subscription.count({
    where: { planId: id, appId },
  });

  if (subscriptionCount > 0) {
    throw new AppError(
      409,
      "This plan has subscriptions and cannot be deleted. Deactivate it instead.",
    );
  }

  await prisma.subscriptionPlan.delete({ where: { id, appId } });
};

// =============================================================================
// Checkout & payments (student)
// =============================================================================

const DAY_MS = 24 * 60 * 60 * 1000;

export const checkout = async (appId: string, userId: string, { planId }: CheckoutData) => {
  const plan = await prisma.subscriptionPlan.findUnique({
    where: { id: planId, appId, isActive: true },
  });

  if (!plan) {
    throw new AppError(404, "Subscription plan not found");
  }

  if (
    plan.validityType === "FIXED_DATE" &&
    (!plan.expiresAt || plan.expiresAt <= new Date())
  ) {
    throw new AppError(400, "This plan has expired");
  }

  const order = await razorpay.orders.create({
    amount: plan.price,
    currency: plan.currency,
    // Razorpay caps receipts at 40 characters
    receipt: `sub_${Date.now()}`,
    notes: { userId, planId },
  });

  const { createdAt, updatedAt, ...planSnapshot } = plan;

  const subscription = await prisma.subscription.create({
    data: {
      appId,
      userId,
      planId,
      planSnapshot,
      payments: {
        create: {
          userId,
          amount: plan.price,
          currency: plan.currency,
          providerOrderId: order.id,
        },
      },
    },
  });

  return {
    subscriptionId: subscription.id,
    orderId: order.id,
    amount: plan.price,
    currency: plan.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
    plan: {
      id: plan.id,
      name: plan.name,
      validityType: plan.validityType,
      durationDays: plan.durationDays,
      expiresAt: plan.expiresAt,
    },
  };
};

const isValidSignature = (
  payload: string | Buffer,
  signature: string,
  secret: string,
) => {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);

  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Marks a paid order SUCCESS and activates its subscription. Called by both
// verify-payment and the webhook; only the first call activates. The caller
// must have checked Razorpay's signature.
const activatePayment = (
  payment: Prisma.PaymentGetPayload<{ include: { subscription: true } }>,
  razorpayPaymentId: string,
  razorpaySignature?: string,
) =>
  prisma.$transaction(async (tx) => {
    const now = new Date();

    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: { notIn: ["SUCCESS", "REFUNDED"] } },
      data: {
        status: "SUCCESS",
        providerPaymentId: razorpayPaymentId,
        providerSignature: razorpaySignature,
        failureReason: null,
        paidAt: now,
      },
    });

    // Already activated by the other call
    if (claimed.count === 0) {
      return tx.subscription.findUniqueOrThrow({
        where: { id: payment.subscriptionId },
      });
    }

    const snapshot = payment.subscription.planSnapshot as {
      validityType?: "DURATION" | "FIXED_DATE";
      durationDays: number | null;
      expiresAt: string | null;
    };

    // Fixed date plans run until the plan's end date
    const expiresAt =
      snapshot.validityType === "FIXED_DATE"
        ? new Date(snapshot.expiresAt!)
        : new Date(now.getTime() + snapshot.durationDays! * DAY_MS);

    return tx.subscription.update({
      where: { id: payment.subscriptionId },
      data: { status: "ACTIVE", startsAt: now, expiresAt },
    });
  });

export const verifyPayment = async (
  userId: string,
  { razorpayOrderId, razorpayPaymentId, razorpaySignature }: VerifyPaymentData,
) => {
  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: razorpayOrderId },
    include: { subscription: true },
  });

  if (!payment || payment.userId !== userId) {
    throw new AppError(404, "Payment not found");
  }

  // Verifying twice returns the same result instead of failing
  if (payment.status === "SUCCESS") {
    return payment.subscription;
  }

  if (payment.status === "REFUNDED") {
    throw new AppError(400, "This payment can no longer be verified");
  }

  // The payment is left as it is, so a correct call or the webhook can still
  // activate it
  if (
    !isValidSignature(
      `${razorpayOrderId}|${razorpayPaymentId}`,
      razorpaySignature,
      process.env.RAZORPAY_KEY_SECRET!,
    )
  ) {
    throw new AppError(400, "Payment verification failed");
  }

  return activatePayment(payment, razorpayPaymentId, razorpaySignature);
};

// Both events carry the captured payment
const PAID_EVENTS = ["payment.captured", "order.paid"];

// Activates paid orders even if the app never calls verify-payment. Throwing
// makes Razorpay retry later, so events we don't need return normally.
export const handleWebhook = async (rawBody: unknown, signature?: string) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    throw new AppError(503, "Webhook is not configured");
  }

  if (
    !Buffer.isBuffer(rawBody) ||
    !signature ||
    !isValidSignature(rawBody, signature, secret)
  ) {
    throw new AppError(400, "Invalid webhook signature");
  }

  const event = JSON.parse(rawBody.toString("utf8"));

  if (!PAID_EVENTS.includes(event.event)) return;

  const entity = event.payload?.payment?.entity;

  // Payments made outside our checkout have no order
  if (!entity?.id || !entity.order_id) return;

  const payment = await prisma.payment.findUnique({
    where: { providerOrderId: entity.order_id },
    include: { subscription: true },
  });

  if (!payment) {
    console.error("Razorpay webhook: no payment for order", entity.order_id);
    return;
  }

  await activatePayment(payment, entity.id);
};

export const getMySubscription = async (userId: string) => {
  const now = new Date();

  const subscriptions = await prisma.subscription.findMany({
    where: { userId, status: "ACTIVE", expiresAt: { gt: now } },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      status: true,
      startsAt: true,
      expiresAt: true,
      planSnapshot: true,
      createdAt: true,
    },
  });

  const current = subscriptions.find((sub) => sub.startsAt! <= now) ?? null;
  const upcoming = subscriptions.filter((sub) => sub !== current);

  return {
    isSubscribed: current !== null,
    current,
    upcoming,
    // When all purchased access runs out, including renewals
    accessExpiresAt: subscriptions.at(-1)?.expiresAt ?? null,
  };
};

// =============================================================================
// Subscriptions & payments listing
// =============================================================================

const paginate = (page: number, limit: number, total: number) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

const createdAtRange = (from?: Date, to?: Date) =>
  from || to ? { createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) } } : {};

const userSearch = (search?: string) =>
  search
    ? {
        user: {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { phone: { contains: search } },
          ],
        },
      }
    : {};

const userSummarySelect = { id: true, name: true, phone: true } as const;

// Never expose the provider signature
const paymentSelect = {
  id: true,
  subscriptionId: true,
  amount: true,
  currency: true,
  status: true,
  provider: true,
  providerOrderId: true,
  providerPaymentId: true,
  failureReason: true,
  paidAt: true,
  createdAt: true,
} as const;

const subscriptionSelect = {
  id: true,
  planId: true,
  status: true,
  startsAt: true,
  expiresAt: true,
  cancelledAt: true,
  cancelAtPeriodEnd: true,
  planSnapshot: true,
  createdAt: true,
} as const;

// ----- Student ---------------------------------------------------------------

export const getMySubscriptions = async (
  userId: string,
  { page, limit, status }: GetMySubscriptionsQuery,
) => {
  // PENDING = abandoned checkouts; hide unless explicitly requested
  const where: Prisma.SubscriptionWhereInput = {
    userId,
    status: status ?? { not: "PENDING" },
  };

  const [subscriptions, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        ...subscriptionSelect,
        payments: {
          where: { status: "SUCCESS" },
          select: paymentSelect,
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.subscription.count({ where }),
  ]);

  return { subscriptions, pagination: paginate(page, limit, total) };
};

export const getMyPayments = async (userId: string, { page, limit, status }: GetMyPaymentsQuery) => {
  // CREATED = order opened but never paid; hide unless explicitly requested
  const where: Prisma.PaymentWhereInput = {
    userId,
    status: status ?? { not: "CREATED" },
  };

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        ...paymentSelect,
        subscription: { select: { id: true, status: true, planSnapshot: true } },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return { payments, pagination: paginate(page, limit, total) };
};

// ----- Admin -----------------------------------------------------------------

export const getSubscriptions = async (appId: string, {
  page,
  limit,
  status,
  userId,
  planId,
  search,
  from,
  to,
}: GetSubscriptionsQuery) => {
  const where: Prisma.SubscriptionWhereInput = {
    appId,
    ...(status && { status }),
    ...(userId && { userId }),
    ...(planId && { planId }),
    ...createdAtRange(from, to),
    ...userSearch(search),
  };

  const [subscriptions, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        ...subscriptionSelect,
        user: { select: userSummarySelect },
      },
    }),
    prisma.subscription.count({ where }),
  ]);

  return { subscriptions, pagination: paginate(page, limit, total) };
};

export const getPayments = async (appId: string, {
  page,
  limit,
  status,
  userId,
  subscriptionId,
  search,
  from,
  to,
}: GetPaymentsQuery) => {
  const where: Prisma.PaymentWhereInput = {
    appId,
    ...(status && { status }),
    ...(userId && { userId }),
    ...(subscriptionId && { subscriptionId }),
    ...createdAtRange(from, to),
    ...userSearch(search),
  };

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        ...paymentSelect,
        user: { select: userSummarySelect },
        subscription: { select: { id: true, status: true, planSnapshot: true } },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return { payments, pagination: paginate(page, limit, total) };
};
