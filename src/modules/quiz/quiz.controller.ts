import type { Request, Response, NextFunction } from "express";
import * as quizService from "./quiz.service.js";
import * as attemptService from "./quiz-attempt.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { AppError } from "../../utils/app-error.js";
import { getDocumentKind } from "../../config/multer.js";
import {
  getAllMyAttemptsSchema,
  getQuizzesSchema,
  getQuestionsSchema,
  type BulkDeleteQuestionsData,
  type BulkUpdateQuestionStatusData,
} from "./quiz.schema.js";
import {
  EXPLANATION_IMAGE_FIELD_NAME,
  IMAGE_FIELD_NAME,
  MAX_QUESTION_OPTIONS,
  getOptionImageFieldName,
  getUploadedFile,
} from "../../config/multer.js";

const getQuestionImages = (req: Request): quizService.QuestionImages => ({
  image: getUploadedFile(req, IMAGE_FIELD_NAME),
  explanationImage: getUploadedFile(req, EXPLANATION_IMAGE_FIELD_NAME),
  optionImages: Array.from({ length: MAX_QUESTION_OPTIONS }, (_, index) =>
    getUploadedFile(req, getOptionImageFieldName(index)),
  ),
});

const isStudent = (req: Request) => req.auth?.type === "STUDENT";

// Students must never receive a question's answer: the correct option of an
// MCQ or the value and tolerance of a numerical question
const hideAnswer = <T extends object>(question: T) => {
  const { numericalAnswer, numericalTolerance, ...rest } = question as T & {
    numericalAnswer?: unknown;
    numericalTolerance?: unknown;
    options?: { isCorrect?: boolean }[];
  };

  return {
    ...rest,
    ...(rest.options
      ? { options: rest.options.map(({ isCorrect, ...option }) => option) }
      : {}),
  };
};

export const getQuizzes = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getQuizzesSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search, chapterId, classId, subjectId, type } = query.data;

    // Students only see active quizzes; admins see everything
    const isActive = isStudent(req) ? true : undefined;

    const result = await quizService.getQuizzes(
      req.appId!,
      page,
      limit,
      search,
      chapterId,
      classId,
      subjectId,
      isActive,
      type,
    );

    return sendResponse(
      res,
      200,
      true,
      "Quizzes retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

// Active quizzes for the logged-in student, each with their completion %
export const getStudentQuizzes = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getQuizzesSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search, chapterId, classId, subjectId, type } = query.data;

    const result = await quizService.getQuizzes(
      req.appId!,
      page,
      limit,
      search,
      chapterId,
      classId,
      subjectId,
      true,
      type,
    );

    const progress = await attemptService.getQuizzesProgress(
      result.quizzes.map((quiz) => quiz.id),
      getUserId(req),
    );

    return sendResponse(res, 200, true, "Quizzes retrieved successfully", {
      ...result,
      quizzes: result.quizzes.map((quiz) => ({
        ...quiz,
        progress: progress.get(quiz.id),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getQuizById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const quiz = await quizService.getQuizById(req.appId!, req.params.id, isStudent(req));

    return sendResponse(res, 200, true, "Quiz retrieved successfully", quiz);
  } catch (error) {
    next(error);
  }
};

export const createQuiz = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const quiz = await quizService.createQuiz(req.appId!, req.body);

    return sendResponse(res, 201, true, "Quiz created successfully", quiz);
  } catch (error) {
    next(error);
  }
};

export const updateQuiz = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const quiz = await quizService.updateQuiz(req.appId!, req.params.id, req.body);

    return sendResponse(res, 200, true, "Quiz updated successfully", quiz);
  } catch (error) {
    next(error);
  }
};

export const deleteQuiz = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await quizService.deleteQuiz(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Quiz deleted successfully");
  } catch (error) {
    next(error);
  }
};

export const getQuestions = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getQuestionsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search } = query.data;

    // Students only see active questions; admins see everything
    const isActive = isStudent(req) ? true : undefined;

    const result = await quizService.getQuestions(
      req.appId!,
      req.params.quizId,
      page,
      limit,
      search,
      isActive,
    );

    return sendResponse(res, 200, true, "Questions retrieved successfully", {
      ...result,
      questions: isStudent(req) ? result.questions.map(hideAnswer) : result.questions,
    });
  } catch (error) {
    next(error);
  }
};

export const getQuestionById = async (
  req: Request<{ quizId: string; questionId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const question = await quizService.getQuestionById(
      req.appId!,
      req.params.quizId,
      req.params.questionId,
      isStudent(req),
    );

    return sendResponse(
      res,
      200,
      true,
      "Question retrieved successfully",
      isStudent(req) ? hideAnswer(question) : question,
    );
  } catch (error) {
    next(error);
  }
};

export const createQuestion = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const question = await quizService.createQuestion(
      req.appId!,
      req.params.quizId,
      req.body,
      getQuestionImages(req),
    );

    return sendResponse(
      res,
      201,
      true,
      "Question created successfully",
      question,
    );
  } catch (error) {
    next(error);
  }
};

export const importQuestions = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'Upload a .docx or .xlsx file as "file"');
    }

    const result = await quizService.importQuestions(
      req.appId!,
      req.params.quizId,
      req.file.buffer,
      getDocumentKind(req.file.mimetype, req.file.originalname) ?? "docx",
    );

    if (result.imported === 0) {
      return sendResponse(
        res,
        422,
        false,
        `None of the ${result.total} question(s) could be imported`,
        result,
      );
    }

    return sendResponse(
      res,
      201,
      true,
      result.skipped.length
        ? `${result.imported} of ${result.total} question(s) imported, ${result.skipped.length} skipped`
        : `${result.imported} of ${result.total} question(s) imported successfully`,
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const updateQuestion = async (
  req: Request<{ quizId: string; questionId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const question = await quizService.updateQuestion(
      req.appId!,
      req.params.quizId,
      req.params.questionId,
      req.body,
      getQuestionImages(req),
    );

    return sendResponse(
      res,
      200,
      true,
      "Question updated successfully",
      question,
    );
  } catch (error) {
    next(error);
  }
};

export const deleteQuestion = async (
  req: Request<{ quizId: string; questionId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await quizService.deleteQuestion(req.appId!, req.params.quizId, req.params.questionId);

    return sendResponse(res, 200, true, "Question deleted successfully");
  } catch (error) {
    next(error);
  }
};

export const getOptions = async (
  req: Request<{ quizId: string; questionId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const question = await quizService.getQuestionById(
      req.appId!,
      req.params.quizId,
      req.params.questionId,
    );

    return sendResponse(
      res,
      200,
      true,
      "Options retrieved successfully",
      question?.options || [],
    );
  } catch (error) {
    next(error);
  }
};

export const deleteOption = async (
  req: Request<{ quizId: string; questionId: string; optionId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await (quizService as any).deleteOption?.(
      req.params.quizId,
      req.params.questionId,
      req.params.optionId,
    );

    return sendResponse(res, 200, true, "Option deleted successfully");
  } catch (error) {
    next(error);
  }
};

/* -------------------------------------------------------------------------- */
/* ATTEMPTS (student)                                                         */
/* -------------------------------------------------------------------------- */

const getUserId = (req: Request) => {
  if (!req.auth) {
    throw new AppError(401, "Authentication required");
  }

  return req.auth.userId;
};

export const startQuiz = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await attemptService.startQuiz(
      req.appId!,
      req.params.quizId,
      getUserId(req),
      req.body,
    );

    return sendResponse(
      res,
      result.resumed ? 200 : 201,
      true,
      result.resumed ? "Quiz resumed successfully" : "Quiz started successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const getAllMyAttempts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getAllMyAttemptsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await attemptService.getAllMyAttempts(getUserId(req), query.data);

    return sendResponse(res, 200, true, "Attempts retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getMyAttempts = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const attempts = await attemptService.getMyAttempts(
      req.params.quizId,
      getUserId(req),
    );

    return sendResponse(res, 200, true, "Attempts retrieved successfully", attempts);
  } catch (error) {
    next(error);
  }
};

export const saveAnswer = async (
  req: Request<{ attemptId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const answer = await attemptService.saveAnswer(
      req.params.attemptId,
      getUserId(req),
      req.body,
    );

    return sendResponse(res, 200, true, "Answer saved successfully", answer);
  } catch (error) {
    next(error);
  }
};

export const submitQuiz = async (
  req: Request<{ attemptId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await attemptService.submitQuiz(
      req.params.attemptId,
      getUserId(req),
    );

    return sendResponse(res, 200, true, "Quiz submitted successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getQuizResult = async (
  req: Request<{ attemptId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await attemptService.getQuizResult(
      req.params.attemptId,
      getUserId(req),
    );

    return sendResponse(res, 200, true, "Result retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateQuestionStatus = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { ids, isActive } = req.body as BulkUpdateQuestionStatusData;

    const result = await quizService.bulkUpdateQuestionStatus(
      req.appId!,
      req.params.quizId,
      ids,
      isActive,
    );

    return sendResponse(
      res,
      200,
      true,
      `${result.updated} question(s) ${isActive ? "activated" : "deactivated"}`,
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const bulkDeleteQuestions = async (
  req: Request<{ quizId: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { ids } = req.body as BulkDeleteQuestionsData;

    const result = await quizService.bulkDeleteQuestions(req.appId!, req.params.quizId, ids);

    return sendResponse(
      res,
      200,
      true,
      `${result.deleted} question(s) deleted successfully`,
      result,
    );
  } catch (error) {
    next(error);
  }
};
