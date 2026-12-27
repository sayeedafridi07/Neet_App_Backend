import { Router } from "express";

import {
  getOverview,
  getSubjectAnalytics,
  getChapterAnalytics,
  getTrends,
  getStudentsPerformance,
} from "./analytics.controller.js";

import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";

const router = Router();

// Admin view of every student (must be before the student-only middleware)
router.get(
  "/students",
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  appMiddleware,
  getStudentsPerformance,
);

router.use(authMiddleware, allowRoles("STUDENT"), appMiddleware);

router.get("/overview", getOverview);
router.get("/subjects", getSubjectAnalytics);
router.get("/chapters", getChapterAnalytics);
router.get("/trends", getTrends);

export default router;
