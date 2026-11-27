import { Router } from "express";

import {
  getSubscriptionPlans,
  getSubscriptionPlanById,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  toggleStatus,
  deleteSubscriptionPlan,
  checkout,
  verifyPayment,
  getMySubscription,
  getMySubscriptions,
  getMyPayments,
  getSubscriptions,
  getPayments,
} from "./subscription.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  checkoutSchema,
  createSubscriptionPlanSchema,
  updateSubscriptionPlanSchema,
  verifyPaymentSchema,
} from "./subscription.schema.js";

const router = Router();

// =============================================================================
// Checkout & payments (student)
// =============================================================================

router.post("/checkout", authMiddleware, allowRoles("STUDENT"), validate(checkoutSchema), checkout);
router.post("/verify-payment", authMiddleware, allowRoles("STUDENT"), validate(verifyPaymentSchema), verifyPayment);
router.get("/me", authMiddleware, allowRoles("STUDENT"), getMySubscription);
router.get("/me/history", authMiddleware, allowRoles("STUDENT"), getMySubscriptions);
router.get("/me/payments", authMiddleware, allowRoles("STUDENT"), getMyPayments);

// =============================================================================
// Subscription plans (admin)
// =============================================================================

const admin = [authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN")];

// Student + Admin + Super Admin (students only see active plans)
router.get("/plans", authMiddleware, getSubscriptionPlans);
router.get("/plans/:id", authMiddleware, getSubscriptionPlanById);
router.post("/plans", ...admin, validate(createSubscriptionPlanSchema), createSubscriptionPlan);
router.patch("/plans/:id", ...admin, validate(updateSubscriptionPlanSchema), updateSubscriptionPlan);
router.patch("/plans/:id/status", ...admin, toggleStatus);
router.delete("/plans/:id", ...admin, allowRoles("SUPER_ADMIN"), deleteSubscriptionPlan);

// =============================================================================
// Subscriptions & payments (admin)
// =============================================================================

router.get("/payments", ...admin, getPayments);
router.get("/", ...admin, getSubscriptions);

export default router;
