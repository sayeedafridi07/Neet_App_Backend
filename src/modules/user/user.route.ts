import { Router } from "express";

import {
  createUser,
  deleteUser,
  getMe,
  getUserById,
  getUsers,
  resetDevice,
  toggleStatus,
  updateMe,
  updateUser,
} from "./user.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { handleImageUpload } from "../../config/multer.js";
import {
  createUserSchema,
  updateProfileSchema,
  updateUserSchema,
} from "./user.schema.js";

const router = Router();

// Current student profile (must be before admin-only middleware and /:id)
router.get("/me", authMiddleware, allowRoles("STUDENT"), appMiddleware, getMe);

// Edit own profile (multipart; optional "image" file for the profile picture).
// Phone number cannot be changed here.
router.patch(
  "/me",
  authMiddleware,
  allowRoles("STUDENT"),
  appMiddleware,
  handleImageUpload,
  validate(updateProfileSchema),
  updateMe,
);

router.use(authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), appMiddleware);

router.get("/", getUsers);
router.get("/:id", getUserById);
router.post("/", validate(createUserSchema), createUser);
router.patch("/:id", validate(updateUserSchema), updateUser);
router.patch("/:id/status", toggleStatus);
router.patch("/:id/reset-device", resetDevice);
router.delete("/:id", allowRoles("SUPER_ADMIN"), deleteUser);

export default router;
