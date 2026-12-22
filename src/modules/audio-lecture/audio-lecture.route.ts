import { Router } from "express";

import {
  getAudioLectures,
  getAudioLectureById,
  createAudioLecture,
  updateAudioLecture,
  toggleStatus,
  deleteAudioLecture,
} from "./audio-lecture.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { handleAudioUpload } from "../../config/multer.js";

import {
  createAudioLectureSchema,
  updateAudioLectureSchema,
} from "./audio-lecture.schema.js";

const router = Router();

// Authenticate all requests and resolve the app they work on
router.use(authMiddleware, appMiddleware);

// Student + Admin + Super Admin
router.get("/", getAudioLectures);

router.get("/:id", getAudioLectureById);

// Admin + Super Admin
router.post(
  "/",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  handleAudioUpload,
  validate(createAudioLectureSchema),
  createAudioLecture,
);

router.patch(
  "/:id",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  handleAudioUpload,
  validate(updateAudioLectureSchema),
  updateAudioLecture,
);

router.patch("/:id/status", allowRoles("ADMIN", "SUPER_ADMIN"), toggleStatus);

// Super Admin only
router.delete("/:id", allowRoles("SUPER_ADMIN"), deleteAudioLecture);

export default router;
