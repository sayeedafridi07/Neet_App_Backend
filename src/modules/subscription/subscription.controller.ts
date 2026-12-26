import type { Request, Response, NextFunction } from "express";
import * as subscriptionService from "./subscription.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import {
  getMyPaymentsSchema,
  getMySubscriptionsSchema,
  getPaymentsSchema,
  getSubscriptionPlansSchema,
  getSubscriptionsSchema,
} from "./subscription.schema.js";

// =============================================================================
// Subscription plans (admin)
// =============================================================================

export const getSubscriptionPlans = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getSubscriptionPlansSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search, isActive: isActiveFilter } = query.data;

    // Students only see active plans; admins can filter freely
    const isActive = req.auth?.type === "STUDENT" ? true : isActiveFilter;

    const result = await subscriptionService.getSubscriptionPlans(req.appId!, page, limit, search, isActive);

    return sendResponse(res, 200, true, "Subscription plans retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getSubscriptionPlanById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const plan = await subscriptionService.getSubscriptionPlanById(
      req.appId!,
      req.params.id,
      req.auth?.type === "STUDENT",
    );

    return sendResponse(res, 200, true, "Subscription plan retrieved successfully", plan);
  } catch (error) {
    next(error);
  }
};

export const createSubscriptionPlan = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const plan = await subscriptionService.createSubscriptionPlan(req.appId!, req.body);

    return sendResponse(res, 201, true, "Subscription plan created successfully", plan);
  } catch (error) {
    next(error);
  }
};

export const updateSubscriptionPlan = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const plan = await subscriptionService.updateSubscriptionPlan(req.appId!, req.params.id, req.body);

    return sendResponse(res, 200, true, "Subscription plan updated successfully", plan);
  } catch (error) {
    next(error);
  }
};

export const toggleStatus = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const plan = await subscriptionService.toggleStatus(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Subscription plan status updated successfully", plan);
  } catch (error) {
    next(error);
  }
};

export const deleteSubscriptionPlan = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await subscriptionService.deleteSubscriptionPlan(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Subscription plan deleted successfully");
  } catch (error) {
    next(error);
  }
};

// =============================================================================
// Checkout & payments (student)
// =============================================================================

export const checkout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const order = await subscriptionService.checkout(req.appId!, req.user!.id, req.body);

    return sendResponse(res, 201, true, "Checkout created successfully", order);
  } catch (error) {
    next(error);
  }
};

export const verifyPayment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const subscription = await subscriptionService.verifyPayment(req.user!.id, req.body);

    return sendResponse(res, 200, true, "Payment verified successfully", subscription);
  } catch (error) {
    next(error);
  }
};

// Called by Razorpay, not the app. req.body is the raw request body.
export const razorpayWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await subscriptionService.handleWebhook(req.body, req.get("x-razorpay-signature"));

    return sendResponse(res, 200, true, "Webhook received");
  } catch (error) {
    next(error);
  }
};

export const getMySubscription = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await subscriptionService.getMySubscription(req.user!.id);

    return sendResponse(res, 200, true, "Subscription retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

// =============================================================================
// Subscriptions & payments listing
// =============================================================================

export const getMySubscriptions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = getMySubscriptionsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await subscriptionService.getMySubscriptions(req.user!.id, query.data);

    return sendResponse(res, 200, true, "Subscription history retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getMyPayments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = getMyPaymentsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await subscriptionService.getMyPayments(req.user!.id, query.data);

    return sendResponse(res, 200, true, "Payments retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getSubscriptions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = getSubscriptionsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await subscriptionService.getSubscriptions(req.appId!, query.data);

    return sendResponse(res, 200, true, "Subscriptions retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getPayments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = getPaymentsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await subscriptionService.getPayments(req.appId!, query.data);

    return sendResponse(res, 200, true, "Payments retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};
