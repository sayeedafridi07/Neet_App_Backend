import { Router } from "express";

import {
  getOverview,
  getSubjectAnalytics,
  getChapterAnalytics,
  getTrends,
} from "./analytics.controller.js";

import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";

const router = Router();

router.use(authMiddleware, allowRoles("STUDENT"), appMiddleware);

router.get("/overview", getOverview);
router.get("/subjects", getSubjectAnalytics);
router.get("/chapters", getChapterAnalytics);
router.get("/trends", getTrends);

export default router;
