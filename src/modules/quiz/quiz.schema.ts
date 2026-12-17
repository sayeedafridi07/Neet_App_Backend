import { z } from "zod";
import { QuestionType, QuizAttemptStatus, QuizType } from "../../generated/prisma/enums.js";
import { formBoolean, formJson } from "../../utils/form.js";

// Clients that build payloads dynamically tend to send null or "" for values
// they mean to leave untouched. z.coerce.number() turns null into 0, which
// would silently overwrite the marking scheme, so normalise them away first.
const optionalMarks = z.preprocess(
  (value) => (value === null || value === "" ? undefined : value),
  z.coerce.number().finite("Marks must be a finite number").optional(),
);

// Unlike the marking scheme, an explicit null here is meaningful: it detaches
// the quiz from its chapter. It is kept in the payload so the service can
// reject it for CHAPTER quizzes instead of silently ignoring the field.
const nullableUuid = z.uuid("Invalid chapter ID").nullable().optional();

/* -------------------------------------------------------------------------- */
/* QUIZ                                                                       */
/* -------------------------------------------------------------------------- */

export const createQuizSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required"),

    description: z.string().trim().optional(),

    type: z.enum(QuizType),

    chapterId: nullableUuid,

    durationMinutes: z.coerce
      .number()
      .int()
      .min(1, "Duration must be a positive number of minutes")
      .optional(),

    correctMarks: optionalMarks,
    wrongMarks: optionalMarks,
    skippedMarks: optionalMarks,

    order: z.coerce.number().int().min(0, "Order cannot be negative").optional(),

    isActive: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === QuizType.CHAPTER && !data.chapterId) {
      ctx.addIssue({
        code: "custom",
        path: ["chapterId"],
        message: "Chapter is required for chapter quizzes",
      });
    }
  });

export const updateQuizSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").optional(),

    description: z.string().trim().optional(),

    type: z.enum(QuizType).optional(),

    chapterId: nullableUuid,

    durationMinutes: z.coerce
      .number()
      .int()
      .min(1, "Duration must be a positive number of minutes")
      .optional(),

    correctMarks: optionalMarks,
    wrongMarks: optionalMarks,
    skippedMarks: optionalMarks,

    order: z.coerce.number().int().min(0, "Order cannot be negative").optional(),

    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const getQuizzesSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(500).default(20),

  search: z.string().trim().optional(),

  chapterId: z.uuid("Invalid chapter ID").optional(),

  classId: z.uuid("Invalid class ID").optional(),

  subjectId: z.uuid("Invalid subject ID").optional(),

  type: z.enum(QuizType).optional(),
});

export const getAllMyAttemptsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  status: z.enum(QuizAttemptStatus).optional(),
  quizId: z.uuid("Invalid quiz ID").optional(),
  type: z.enum(QuizType).optional(),
});

export type GetAllMyAttemptsQuery = z.infer<typeof getAllMyAttemptsSchema>;

/* -------------------------------------------------------------------------- */
/* QUESTION                                                                   */
/* -------------------------------------------------------------------------- */

// Fits the Decimal(18, 6) columns: up to 12 integer digits and 6 decimals,
// e.g. "42", "-3.5", "0.125"
const DECIMAL_PATTERN = /^-?\d{1,12}(\.\d{1,6})?$/;

// Multipart sends numbers as strings, JSON may send real numbers; keep a string
// so the value reaches the database without floating-point rounding.
const decimalString = (label: string) =>
  z.preprocess(
    (value) => (typeof value === "number" ? String(value) : value),
    z
      .string()
      .trim()
      .regex(DECIMAL_PATTERN, `${label} must be a number with at most 6 decimal places`),
  );

const numericalAnswerField = decimalString("Numerical answer");

const numericalToleranceField = decimalString("Tolerance").refine(
  (value) => !value.startsWith("-"),
  "Tolerance cannot be negative",
);

const optionSchema = z.object({
  // May be empty when the option has an image; the service checks that every
  // option has one or the other
  text: z.string().trim().default(""),

  isCorrect: z.boolean(),

  // Update only: an option keeps the image of the option at the same index
  // unless a new one is uploaded or this is set
  removeImage: z.boolean().optional(),
});

const optionsField = formJson(
  z
    .array(optionSchema)
    .min(2, "A question must have at least two options")
    .max(6, "A question cannot have more than six options")
    .refine((options) => options.filter((option) => option.isCorrect).length === 1, {
      message: "A question must have exactly one correct option",
    }),
);

export const createQuestionSchema = z
  .object({
    type: z.enum(QuestionType).default(QuestionType.MCQ),

    question: z.string().trim().min(1, "Question is required"),

    explanation: z.string().trim().nullable().optional(),

    isActive: formBoolean.default(true),

    // MCQ only
    options: optionsField.optional(),

    // NUMERICAL only
    numericalAnswer: numericalAnswerField.optional(),
    numericalTolerance: numericalToleranceField.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === QuestionType.MCQ) {
      if (!data.options) {
        ctx.addIssue({ code: "custom", path: ["options"], message: "Options are required for MCQ questions" });
      }

      if (data.numericalAnswer !== undefined || data.numericalTolerance !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["numericalAnswer"],
          message: "MCQ questions cannot have a numerical answer or tolerance",
        });
      }
    }

    if (data.type === QuestionType.NUMERICAL) {
      if (data.numericalAnswer === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["numericalAnswer"],
          message: "Numerical answer is required for numerical questions",
        });
      }

      if (data.options !== undefined) {
        ctx.addIssue({ code: "custom", path: ["options"], message: "Numerical questions cannot have options" });
      }
    }
  });

// Emptiness is checked in the service, since an upload alone is a valid update
export const updateQuestionSchema = z.object({
  question: z.string().trim().min(1, "Question is required").optional(),

  explanation: z.string().trim().nullable().optional(),

  isActive: formBoolean.optional(),

  // Clears the current image when no new one is uploaded
  removeImage: formBoolean.optional(),

  // Clears the current explanation image when no new one is uploaded
  removeExplanationImage: formBoolean.optional(),

  // MCQ only
  options: optionsField.optional(),

  // Switching type is allowed; the service checks the resulting question is
  // complete (e.g. MCQ -> NUMERICAL needs a numericalAnswer)
  type: z.enum(QuestionType).optional(),

  // NUMERICAL only
  numericalAnswer: numericalAnswerField.optional(),
  numericalTolerance: numericalToleranceField.optional(),
});

export const getQuestionsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(500).default(20),

  search: z.string().trim().optional(),
});

/* -------------------------------------------------------------------------- */
/* ATTEMPT                                                                    */
/* -------------------------------------------------------------------------- */

export const saveAnswerSchema = z
  .object({
  questionId: z.uuid("Invalid question ID"),

  // MCQ questions: null clears the selection
  selectedOptionId: z.uuid("Invalid option ID").nullable().optional(),

  // NUMERICAL questions: null or "" clears the answer
  numericalAnswer: z.preprocess(
    (value) => (typeof value === "number" ? String(value) : value === "" ? null : value),
    z
      .string()
      .trim()
      .regex(DECIMAL_PATTERN, "Answer must be a number with at most 6 decimal places")
      .nullable()
      .optional(),
  ),

  markedForReview: z.boolean().optional().default(false),
  })
  .refine((data) => !(data.selectedOptionId && data.numericalAnswer), {
    message: "Send either selectedOptionId or numericalAnswer, not both",
  });

// Chapter practice only: one of the subject's durationOptions.
// Test series ignore it and use the quiz's fixed duration.
// Test series are started without a body, which Express leaves undefined
export const startQuizSchema = z.preprocess(
  (body) => body ?? {},
  z.object({
    durationMinutes: z.coerce.number().int().min(1).optional(),
  }),
);

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type CreateQuizData = z.infer<typeof createQuizSchema>;

export type UpdateQuizData = z.infer<typeof updateQuizSchema>;

export type CreateQuestionData = z.infer<typeof createQuestionSchema>;

export type UpdateQuestionData = z.infer<typeof updateQuestionSchema>;

export type StartQuizData = z.infer<typeof startQuizSchema>;

export type SaveAnswerData = z.infer<typeof saveAnswerSchema>;

const bulkQuestionIds = z
  .array(z.uuid("Invalid question ID"))
  .min(1, "At least one ID is required")
  .max(500, "At most 500 IDs per request")
  .transform((ids) => [...new Set(ids)]);

export const bulkDeleteQuestionsSchema = z.object({
  ids: bulkQuestionIds,
});

// Sets an explicit status rather than flipping each one, so a mixed
// selection ends up consistent
export const bulkUpdateQuestionStatusSchema = z.object({
  ids: bulkQuestionIds,
  isActive: z.boolean(),
});

export type BulkDeleteQuestionsData = z.infer<typeof bulkDeleteQuestionsSchema>;
export type BulkUpdateQuestionStatusData = z.infer<typeof bulkUpdateQuestionStatusSchema>;
