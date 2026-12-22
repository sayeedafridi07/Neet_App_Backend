import { Router } from "express";

import {
  createAdmin,
  getAdminApps,
  getAdminById,
  getAdmins,
  toggleStatus,
  updateAdmin,
  updateAdminApps,
  deleteAdmin,
} from "./admin.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  createAdminSchema,
  updateAdminAppsSchema,
  updateAdminSchema,
} from "./admin.schema.js";

const router = Router();

router.use(
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
);

router.get("/", getAdmins);
router.get("/:id", getAdminById);

// Super Admin only: otherwise an admin could promote themselves to every app
router.use(allowRoles("SUPER_ADMIN"));

router.post("/", validate(createAdminSchema), createAdmin);
router.patch("/:id", validate(updateAdminSchema), updateAdmin);
router.patch("/:id/status", toggleStatus);
router.delete("/:id", deleteAdmin);

// Apps assigned to an admin
router.get("/:id/apps", getAdminApps);
router.put("/:id/apps", validate(updateAdminAppsSchema), updateAdminApps);

export default router;
