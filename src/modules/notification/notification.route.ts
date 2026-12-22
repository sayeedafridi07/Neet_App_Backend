import { Router } from "express";

import {
  cancelNotification,
  createNotification,
  getMyNotifications,
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markAsRead,
  registerToken,
  removeToken,
  retryNotification,
} from "./notification.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  createNotificationSchema,
  registerTokenSchema,
} from "./notification.schema.js";

const router = Router();

// Authenticate all requests and resolve the app they work on
router.use(authMiddleware, appMiddleware);

// Student
router.put(
  "/token",
  allowRoles("STUDENT"),
  validate(registerTokenSchema),
  registerToken,
);

router.delete("/token", allowRoles("STUDENT"), removeToken);

router.get("/me", allowRoles("STUDENT"), getMyNotifications);

router.get("/me/unread-count", allowRoles("STUDENT"), getUnreadCount);

router.patch("/me/read-all", allowRoles("STUDENT"), markAllAsRead);

router.patch("/me/:id/read", allowRoles("STUDENT"), markAsRead);

// Admin + Super Admin
router.get("/", allowRoles("ADMIN", "SUPER_ADMIN"), getNotifications);

router.post(
  "/",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  validate(createNotificationSchema),
  createNotification,
);

router.patch(
  "/:id/cancel",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  cancelNotification,
);

router.post("/:id/retry", allowRoles("ADMIN", "SUPER_ADMIN"), retryNotification);

export default router;
