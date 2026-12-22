import { Router } from "express";

import {
  bulkDeleteQuestions,
  bulkUpdateQuestionStatus,
  createQuestion,
  createQuiz,
  deleteQuestion,
  deleteQuiz,
  getQuestionById,
  getQuestions,
  getQuizById,
  getAllMyAttempts,
  getMyAttempts,
  getQuizResult,
  getQuizzes,
  getStudentQuizzes,
  importQuestions,
  saveAnswer,
  startQuiz,
  submitQuiz,
  updateQuestion,
  updateQuiz
} from "./quiz.controller.js";

import { handleDocumentUpload, handleQuestionImageUpload } from "../../config/multer.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  bulkDeleteQuestionsSchema,
  bulkUpdateQuestionStatusSchema,
  createQuestionSchema,
  createQuizSchema,
  saveAnswerSchema,
  startQuizSchema,
  updateQuestionSchema,
  updateQuizSchema,
} from "./quiz.schema.js";

const router = Router();

// Authenticate all requests and resolve the app they work on
router.use(authMiddleware, appMiddleware);

// Student only: attempting a quiz
router.get("/student", allowRoles("STUDENT"), getStudentQuizzes);
router.get("/attempts", allowRoles("STUDENT"), getAllMyAttempts);
router.post(
  "/:quizId/start",
  allowRoles("STUDENT"),
  validate(startQuizSchema),
  startQuiz,
);
router.get("/:quizId/attempts", allowRoles("STUDENT"), getMyAttempts);
router.patch(
  "/attempts/:attemptId/answers",
  allowRoles("STUDENT"),
  validate(saveAnswerSchema),
  saveAnswer,
);
router.post("/attempts/:attemptId/submit", allowRoles("STUDENT"), submitQuiz);
router.get("/attempts/:attemptId/result", allowRoles("STUDENT"), getQuizResult);

// Student + Admin + Super Admin
router.get("/", getQuizzes);
router.get("/:id", getQuizById);
router.get("/:quizId/questions", getQuestions);
router.get("/:quizId/questions/:questionId", getQuestionById);

// Admin + Super Admin
router.post(
  "/",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  validate(createQuizSchema),
  createQuiz,
);

router.patch(
  "/:id",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  validate(updateQuizSchema),
  updateQuiz,
);

router.post(
  "/:quizId/questions",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  handleQuestionImageUpload,
  validate(createQuestionSchema),
  createQuestion,
);

router.post(
  "/:quizId/questions/import",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  handleDocumentUpload,
  importQuestions,
);

// Bulk routes must be registered before /:questionId
router.patch(
  "/:quizId/questions/bulk/status",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  validate(bulkUpdateQuestionStatusSchema),
  bulkUpdateQuestionStatus,
);

router.patch(
  "/:quizId/questions/:questionId",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  handleQuestionImageUpload,
  validate(updateQuestionSchema),
  updateQuestion,
);

// Super Admin only
router.delete("/:id", allowRoles("SUPER_ADMIN"), deleteQuiz);

router.delete(
  "/:quizId/questions/bulk",
  allowRoles("SUPER_ADMIN"),
  validate(bulkDeleteQuestionsSchema),
  bulkDeleteQuestions,
);

router.delete(
  "/:quizId/questions/:questionId",
  allowRoles("SUPER_ADMIN"),
  deleteQuestion,
);

export default router;
