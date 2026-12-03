import { Router } from "express";

import {
  getChapterAnalytics,
  getOverview,
  getSubjectAnalytics,
  getTrends,
} from "./analytics.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";

const router = Router();

router.use(
  authMiddleware,
  allowRoles("STUDENT"),
);

router.get("/overview", getOverview);
router.get("/subjects", getSubjectAnalytics);
router.get("/chapters", getChapterAnalytics);
router.get("/trends", getTrends);

export default router;
