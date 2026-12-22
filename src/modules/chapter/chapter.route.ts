import { Router } from "express";

import {
  getChapters,
  getChapterById,
  getChapterBySlug,
  createChapter,
  updateChapter,
  deleteChapter,
} from "./chapter.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { createChapterSchema, updateChapterSchema } from "./chapter.schema.js";

const router = Router();

router.use(
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  appMiddleware,
);

router.get("/", getChapters);
router.get("/:id", getChapterById);
router.get("/slug/:slug", getChapterBySlug);
router.post("/", validate(createChapterSchema), createChapter);
router.patch("/:id", validate(updateChapterSchema), updateChapter);
router.delete("/:id", allowRoles("SUPER_ADMIN"), deleteChapter);

export default router;
