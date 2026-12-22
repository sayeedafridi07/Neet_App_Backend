import { Router } from "express";

import userRoutes from "../modules/user/user.route.js";
import authRoutes from "../modules/auth/auth.route.js";
import adminRoutes from "../modules/admin/admin.route.js";
import appRoutes from "../modules/app/app.route.js";
import subjectRoutes from "../modules/subject/subject.route.js";
import classRoutes from "../modules/class/class.route.js";
import chapterRoutes from "../modules/chapter/chapter.route.js";
import audioLectureRoutes from "../modules/audio-lecture/audio-lecture.route.js";
import keywordRevisionRoutes from "../modules/keyword-revision/keyword-revision.route.js";
import quizRoutes from "../modules/quiz/quiz.route.js";
import subscriptionRoutes from "../modules/subscription/subscription.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.route.js";
import analyticsRoutes from "../modules/analytics/analytics.route.js";
import supportRoutes from "../modules/support/support.route.js";
import notificationRoutes from "../modules/notification/notification.route.js";

const router = Router();

router.use("/users", userRoutes);
router.use("/auth", authRoutes);
router.use("/admins", adminRoutes);
router.use("/apps", appRoutes);
router.use("/subjects", subjectRoutes);
router.use("/classes", classRoutes);
router.use("/chapters", chapterRoutes);
router.use("/audio-lectures", audioLectureRoutes);
router.use("/keyword-revisions", keywordRevisionRoutes);
router.use("/quizzes", quizRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/support", supportRoutes);
router.use("/notifications", notificationRoutes);

export default router;
