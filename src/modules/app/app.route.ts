import { Router } from "express";

import {
  createApp,
  deleteApp,
  getAppById,
  getApps,
  toggleStatus,
  updateApp,
} from "./app.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { createAppSchema, updateAppSchema } from "./app.schema.js";

const router = Router();

// Admin (assigned apps only) + Super Admin
router.use(authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"));

router.get("/", getApps);
router.get("/:id", getAppById);

// Super Admin only
router.use(allowRoles("SUPER_ADMIN"));

router.post("/", validate(createAppSchema), createApp);
router.patch("/:id", validate(updateAppSchema), updateApp);
router.patch("/:id/status", toggleStatus);
router.delete("/:id", deleteApp);

export default router;
