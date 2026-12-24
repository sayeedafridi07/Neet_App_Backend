import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import {
  appMiddleware,
  publicAppMiddleware,
} from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import {
  adminLoginLimiter,
  sendOtpIpLimiter,
  sendOtpPhoneLimiter,
  verifyOtpLimiter,
} from "../../middlewares/rate-limit.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  adminLogin,
  adminLogout,
  logout,
  sendOtp,
  verifyOtp,
  register,
  refresh,
} from "./auth.controller.js";
import { getMe } from "../user/user.controller.js";
import {
  loginSchema,
  mobileSchema,
  otpSchema,
  registerSchema,
  refreshSchema,
} from "./auth.schema.js";

const router = Router();

// ROUTE FOR ADMIN
router.post(
  "/admin/login",
  adminLoginLimiter,
  validate(loginSchema),
  adminLogin,
);
router.post(
  "/admin/logout",
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  adminLogout,
);
router.get(
  "/admin/me",
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  getMe,
);

// ROUTE FOR USER (x-app header tells which app the student is logging in to)
router.post(
  "/send-otp",
  sendOtpIpLimiter,
  publicAppMiddleware,
  validate(mobileSchema),
  sendOtpPhoneLimiter,
  sendOtp,
);

router.post(
  "/verify-otp",
  verifyOtpLimiter,
  publicAppMiddleware,
  validate(otpSchema),
  verifyOtp,
);

router.post(
  "/register",
  validate(registerSchema),
  authMiddleware,
  allowRoles("STUDENT"),
  appMiddleware,
  register,
);

// Admins and students: swap a refresh token for a new token pair
router.post("/refresh", validate(refreshSchema), refresh);
router.post("/logout", authMiddleware, allowRoles("STUDENT"), logout);

export default router;
