import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware, publicAppMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  adminLogin,
  adminLogout,
  logout,
  sendOtp,
  verifyOtp,
  register,
} from "./auth.controller.js";
import { getMe } from "../user/user.controller.js";
import {
  loginSchema,
  mobileSchema,
  otpSchema,
  registerSchema,
} from "./auth.schema.js";

const router = Router();

// ROUTE FOR ADMIN
router.post("/admin/login", validate(loginSchema), adminLogin);
router.post("/admin/logout", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), adminLogout);
router.get("/admin/me", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), getMe);

// ROUTE FOR USER (x-app header tells which app the student is logging in to)
router.post("/send-otp", publicAppMiddleware, validate(mobileSchema), sendOtp);
router.post("/verify-otp", publicAppMiddleware, validate(otpSchema), verifyOtp);
router.post(
  "/register",
  validate(registerSchema),
  authMiddleware,
  allowRoles("STUDENT"),
  appMiddleware,
  register,
);
router.post("/logout", authMiddleware, allowRoles("STUDENT"), logout);

export default router;
