import { createHash, randomUUID } from "node:crypto";

import prisma from "../../config/prisma.js";

import { AppError } from "../../utils/app-error.js";

import { QuestionType, QuizType } from "../../generated/prisma/enums.js";

import type {
  CreateQuestionData,
  CreateQuizData,
  UpdateQuestionData,
  UpdateQuizData,
} from "./quiz.schema.js";

import type { Prisma } from "../../generated/prisma/client.js";
import type { DocumentKind } from "../../config/multer.js";
import { parseQuestionsFromDocx, parseQuestionsFromXlsx } from "./quiz.import.js";

import {
  getImageKey,
  getUploadUrl,
  removeUploadedFile,
  saveImageBuffer,
} from "../../config/multer.js";

type QuizPatch = UpdateQuizData;

const formatQuiz = (quiz: any) => {
  const { _count, ...rest } = quiz;

  return {
    ...rest,
    ...(rest.questions ? { questions: rest.questions.map(formatQuestion) } : {}),
    questionCount: _count?.questions ?? 0,
    // Chapter quizzes are served in sets of subject.questionsPerSet (default 45);
    // a test series is one set of all questions.
    questionsPerSet:
      rest.type === QuizType.TEST_SERIES
        ? (_count?.questions ?? 0)
        : (rest.chapter?.subject?.questionsPerSet ?? 45),
  };
};

const formatOption = (option: any) => {
  const { imageKey, ...rest } = option;

  return {
    ...rest,
    imageUrl: imageKey ? getUploadUrl(imageKey) : null,
  };
};

// Shared so create, update and read all return the same quiz shape.
const quizInclude = {
  chapter: {
    select: {
      id: true,
      name: true,
      slug: true,
      // Chapter practice: the student picks one of these before starting
      subject: {
        select: { questionsPerSet: true, durationOptions: true },
      },
    },
  },
  _count: {
    select: {
      questions: true,
    },
  },
};

// Every stored image of a question: its own, the explanation's and the options'.
const questionImageKeys = (question: {
  imageKey: string | null;
  explanationImageKey: string | null;
  options: { imageKey: string | null }[];
}) =>
  [
    question.imageKey,
    question.explanationImageKey,
    ...question.options.map((option) => option.imageKey),
  ].filter((key): key is string => Boolean(key));

// format
const normaliseText = (text: string | null | undefined) =>
  (text ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// A question is a duplicate when its text and its options' texts (in order)
// match, ignoring case and spacing. Parts are joined with the unit separator
// (\x1f). Keep in sync with the backfill in the add_question_hash migration.
export const hashQuestion = (
  question: string,
  options: { text?: string | null }[],
) =>
  createHash("sha256")
    .update(
      [question, ...options.map((option) => option.text)]
        .map(normaliseText)
        .join("\x1f"),
    )
    .digest("hex");

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";

function formatQuestion(question: any) {
  const { imageKey, explanationImageKey, ...rest } = question;

  return {
    ...rest,
    imageUrl: imageKey ? getUploadUrl(imageKey) : null,
    explanationImageUrl: explanationImageKey ? getUploadUrl(explanationImageKey) : null,
    ...(rest.options ? { options: rest.options.map(formatOption) } : {}),
  };
}

const assertChapterExists = async (appId: string, chapterId: string) => {
  const chapter = await prisma.chapter.findUnique({
    where: {
      id: chapterId,
      appId,
    },
    select: {
      id: true,
    },
  });

  if (!chapter) {
    throw new AppError(404, "Chapter not found");
  }
};

// `order` is unique per quiz / per question but is never client supplied:
// assigning max + 1 keeps appends collision free without a reordering API.
const getNextQuestionOrder = async (quizId: string) => {
  const lastQuestion = await prisma.question.findFirst({
    where: {
      quizId,
    },
    orderBy: {
      order: "desc",
    },
    select: {
      order: true,
    },
  });

  return (lastQuestion?.order ?? 0) + 1;
};

// main apis
export const getQuizzes = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
  chapterId?: string,
  classId?: string,
  subjectId?: string,
  isActive?: boolean,
  type?: QuizType,
) => {
  const skip = (page - 1) * limit;

  const where = {
    appId,
    ...(chapterId ? { chapterId } : {}),
    ...(type ? { type } : {}),
    ...(classId || subjectId
      ? {
          chapter: {
            ...(classId ? { classId } : {}),
            ...(subjectId ? { subjectId } : {}),
          },
        }
      : {}),
    ...(isActive === undefined ? {} : { isActive }),

    ...(search
      ? {
          OR: [
            {
              title: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              description: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [quizzes, total] = await Promise.all([
    prisma.quiz.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ order: "asc" }, { chapter: { order: "asc" } }, { createdAt: "asc" }],
      include: quizInclude,
    }),

    prisma.quiz.count({
      where,
    }),
  ]);

  return {
    quizzes: quizzes.map(formatQuiz),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getQuizById = async (appId: string, id: string, activeOnly = false) => {
  const quiz = await prisma.quiz.findFirst({
    where: {
      id,
      appId,
      ...(activeOnly ? { isActive: true } : {}),
    },

    include: quizInclude,
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  return formatQuiz(quiz);
};

export const createQuiz = async (appId: string, data: CreateQuizData) => {
  if (data.chapterId) {
    await assertChapterExists(appId, data.chapterId);
  }

  const quiz = await prisma.quiz.create({
    data: {
      appId,
      title: data.title,
      description: data.description,
      type: data.type,
      chapterId: data.chapterId,
      durationMinutes: data.durationMinutes,
      correctMarks: data.correctMarks,
      wrongMarks: data.wrongMarks,
      skippedMarks: data.skippedMarks,
      order: data.order,
      isActive: data.isActive,
    },
    include: quizInclude,
  });

  return formatQuiz(quiz);
};

export const updateQuiz = async (appId: string, id: string, data: UpdateQuizData) => {
  const quiz = await prisma.quiz.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  const patch: QuizPatch = {
    ...data,
  };

  if (data.chapterId) {
    await assertChapterExists(appId, data.chapterId);
  }

  const nextType = data.type ?? quiz.type;
  const nextChapterId =
    data.chapterId === undefined ? quiz.chapterId : data.chapterId;

  if (nextType === QuizType.CHAPTER && !nextChapterId) {
    throw new AppError(400, "Chapter is required for chapter quizzes");
  }

  const updated = await prisma.quiz.update({
    where: {
      id,
      appId,
    },
    data: patch,
    include: quizInclude,
  });

  return formatQuiz(updated);
};

export const deleteQuiz = async (appId: string, id: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: {
      id,
      appId,
    },
    include: {
      questions: {
        select: {
          imageKey: true,
          explanationImageKey: true,
          options: {
            select: {
              imageKey: true,
            },
          },
        },
      },
    },
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  await prisma.$transaction([
    prisma.questionOption.deleteMany({
      where: {
        question: {
          quizId: id,
        },
      },
    }),
    prisma.question.deleteMany({
      where: {
        quizId: id,
      },
    }),
    prisma.quiz.delete({
      where: {
        id,
        appId,
      },
    }),
  ]);

  await Promise.all(quiz.questions.flatMap(questionImageKeys).map(removeUploadedFile));
};

export const getQuestions = async (
  appId: string,
  quizId: string,
  page: number,
  limit: number,
  search?: string,
  isActive?: boolean,
) => {
  const quiz = await prisma.quiz.findFirst({
    where: {
      id: quizId,
      appId,
      ...(isActive === undefined ? {} : { isActive }),
    },
    select: {
      id: true,
    },
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  const skip = (page - 1) * limit;

  const where = {
    appId,
    quizId,
    ...(isActive === undefined ? {} : { isActive }),

    ...(search
      ? {
          question: {
            contains: search,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };

  const [questions, total] = await Promise.all([
    prisma.question.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        order: "asc",
      },
      include: {
        options: {
          orderBy: {
            order: "asc",
          },
        },
      },
    }),

    prisma.question.count({
      where,
    }),
  ]);

  return {
    questions: questions.map(formatQuestion),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getQuestionById = async (
  appId: string,
  quizId: string,
  questionId: string,
  activeOnly = false,
) => {
  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      quizId,
      appId,
      // Students need both the question and its quiz to be active
      ...(activeOnly ? { isActive: true, quiz: { isActive: true } } : {}),
    },
    include: {
      options: {
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  if (!question) {
    throw new AppError(404, "Question not found");
  }

  return formatQuestion(question);
};

export type QuestionImages = {
  image?: Express.Multer.File;
  explanationImage?: Express.Multer.File;
  // Indexed like the options they belong to
  optionImages: (Express.Multer.File | undefined)[];
};

type QuestionImageKeys = {
  image?: string;
  explanationImage?: string;
  optionImages: (string | undefined)[];
};

const getQuestionImageKeys = (images: QuestionImages): QuestionImageKeys => ({
  image: images.image ? getImageKey(images.image) : undefined,
  explanationImage: images.explanationImage
    ? getImageKey(images.explanationImage)
    : undefined,
  optionImages: images.optionImages.map((file) =>
    file ? getImageKey(file) : undefined,
  ),
});

const allImageKeys = (keys: QuestionImageKeys) =>
  [keys.image, keys.explanationImage, ...keys.optionImages].filter(
    (key): key is string => Boolean(key),
  );

const assertOptionImagesFit = (
  optionImages: (string | undefined)[],
  optionCount: number,
) => {
  const index = optionImages.findIndex(
    (key, position) => key && position >= optionCount,
  );

  if (index !== -1) {
    throw new AppError(
      400,
      `Image uploaded for option ${index + 1}, but the question has only ${optionCount} options`,
    );
  }
};

const assertOptionsHaveContent = (
  options: { text: string; imageKey?: string | null }[],
) => {
  const index = options.findIndex((option) => !option.text && !option.imageKey);

  if (index !== -1) {
    throw new AppError(400, `Option ${index + 1} needs text or an image`);
  }
};

export const createQuestion = async (
  appId: string,
  quizId: string,
  data: CreateQuestionData,
  images: QuestionImages,
) => {
  const imageKeys = getQuestionImageKeys(images);

  try {
    return await insertQuestion(appId, quizId, data, imageKeys);
  } catch (error) {
    await Promise.all(allImageKeys(imageKeys).map(removeUploadedFile));

    throw error;
  }
};

const insertQuestion = async (
  appId: string,
  quizId: string,
  data: CreateQuestionData,
  imageKeys: QuestionImageKeys,
) => {
  // NUMERICAL questions have no options
  const options = data.options ?? [];

  assertOptionImagesFit(imageKeys.optionImages, options.length);

  assertOptionsHaveContent(
    options.map((option, index) => ({
      text: option.text,
      imageKey: imageKeys.optionImages[index],
    })),
  );

  const quiz = await prisma.quiz.findUnique({
    where: {
      id: quizId,
      appId,
    },
    select: {
      id: true,
    },
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  const order = await getNextQuestionOrder(quizId);

  const questionHash = hashQuestion(data.question, options);

  const duplicate = await prisma.question.findUnique({
    where: { quizId_questionHash: { quizId, questionHash } },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(409, "This question already exists in the quiz");
  }

  const question = await prisma.question.create({
    data: {
      appId,
      question: data.question,
      questionHash,
      explanation: data.explanation,
      imageKey: imageKeys.image,
      explanationImageKey: imageKeys.explanationImage,
      isActive: data.isActive,
      order,
      quizId,

      type: data.type,
      numericalAnswer: data.numericalAnswer,
      numericalTolerance:
        data.type === QuestionType.NUMERICAL ? (data.numericalTolerance ?? "0") : undefined,

      options: {
        create: options.map((option, index) => ({
          text: option.text,
          isCorrect: option.isCorrect,
          imageKey: imageKeys.optionImages[index],
          order: index + 1,
        })),
      },
    },

    include: {
      options: {
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  return formatQuestion(question);
};

export const updateQuestion = async (
  appId: string,
  quizId: string,
  questionId: string,
  data: UpdateQuestionData,
  images: QuestionImages,
) => {
  const imageKeys = getQuestionImageKeys(images);
  const uploadedKeys = allImageKeys(imageKeys);

  if (uploadedKeys.length === 0 && Object.keys(data).length === 0) {
    throw new AppError(400, "At least one field is required");
  }

  let previous;
  let updated;

  try {
    ({ previous, updated } = await applyQuestionUpdate(
      appId,
      quizId,
      questionId,
      data,
      imageKeys,
    ));
  } catch (error) {
    await Promise.all(uploadedKeys.map(removeUploadedFile));

    if (isUniqueViolation(error)) {
      throw new AppError(409, "This question already exists in the quiz");
    }

    throw error;
  }

  // Delete replaced or removed images only after the DB update succeeds
  const kept = new Set(questionImageKeys(updated));

  await Promise.all(
    questionImageKeys(previous)
      .filter((key) => !kept.has(key))
      .map(removeUploadedFile),
  );

  return formatQuestion(updated);
};

// Checks the fields sent fit the question's type after the update, and returns
// the numerical columns to store (cleared for MCQ).
const getNumericalFields = (
  nextType: QuestionType,
  question: {
    type: QuestionType;
    numericalAnswer: Prisma.Decimal | null;
    numericalTolerance: Prisma.Decimal | null;
  },
  data: UpdateQuestionData,
) => {
  if (nextType === QuestionType.MCQ) {
    if (data.numericalAnswer !== undefined || data.numericalTolerance !== undefined) {
      throw new AppError(400, "MCQ questions cannot have a numerical answer or tolerance");
    }

    if (question.type === QuestionType.NUMERICAL && !data.options) {
      throw new AppError(400, "Options are required when changing a question to MCQ");
    }

    return { numericalAnswer: null, numericalTolerance: null };
  }

  if (data.options) {
    throw new AppError(400, "Numerical questions cannot have options");
  }

  const answer = data.numericalAnswer ?? question.numericalAnswer;

  if (answer === null) {
    throw new AppError(400, "Numerical answer is required for numerical questions");
  }

  return {
    numericalAnswer: answer,
    numericalTolerance: data.numericalTolerance ?? question.numericalTolerance ?? "0",
  };
};

const applyQuestionUpdate = async (
  appId: string,
  quizId: string,
  questionId: string,
  data: UpdateQuestionData,
  imageKeys: QuestionImageKeys,
) => {
  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      quizId,
      appId,
    },
    include: {
      options: {
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  if (!question) {
    throw new AppError(404, "Question not found");
  }

  const {
    options,
    removeImage,
    removeExplanationImage,
    type,
    numericalAnswer,
    numericalTolerance,
    ...fields
  } = data;

  const nextType = type ?? question.type;
  const numericalFields = getNumericalFields(nextType, question, data);

  const imageKey = imageKeys.image ?? (removeImage ? null : undefined);

  const explanationImageKey =
    imageKeys.explanationImage ?? (removeExplanationImage ? null : undefined);

  // Option images can be uploaded without resending the options, in which
  // case they apply to the current options by index.
  // A NUMERICAL question has no options, so switching to it removes them
  const currentOptions = nextType === QuestionType.NUMERICAL ? [] : (options ?? question.options);

  const nextOptions = currentOptions.map((option, index) => ({
    text: option.text,
    isCorrect: option.isCorrect,
    imageKey:
      imageKeys.optionImages[index] ??
      (options?.[index]?.removeImage
        ? null
        : (question.options[index]?.imageKey ?? null)),
  }));

  assertOptionImagesFit(imageKeys.optionImages, nextOptions.length);
  assertOptionsHaveContent(nextOptions);

  const optionsChanged =
    JSON.stringify(nextOptions) !==
    JSON.stringify(
      question.options.map((option) => ({
        text: option.text,
        isCorrect: option.isCorrect,
        imageKey: option.imageKey,
      })),
    );

  const updated = await prisma.$transaction(async (tx) => {
    if (optionsChanged) {
      await tx.questionOption.deleteMany({
        where: {
          questionId,
        },
      });

      await tx.questionOption.createMany({
        data: nextOptions.map((option, index) => ({
          ...option,
          order: index + 1,
          questionId,
        })),
      });
    }

    return tx.question.update({
      where: {
        id: questionId,
      },
      data: {
        ...fields,
        type: nextType,
        ...numericalFields,
        questionHash: hashQuestion(
          fields.question ?? question.question,
          nextOptions,
        ),
        imageKey,
        explanationImageKey,
      },
      include: {
        options: {
          orderBy: {
            order: "asc",
          },
        },
      },
    });
  });

  return {
    previous: question,
    updated,
  };
};

// Valid questions are imported and the rest are skipped and listed in the
// result. The file is only rejected when none of its questions can be used.
export const importQuestions = async (
  appId: string,
  quizId: string,
  buffer: Buffer,
  kind: DocumentKind = "docx",
) => {
  const quiz = await prisma.quiz.findUnique({
    where: {
      id: quizId,
      appId,
    },
    select: {
      id: true,
    },
  });

  if (!quiz) {
    throw new AppError(404, "Quiz not found");
  }

  let parsed;

  try {
    parsed =
      kind === "xlsx" ? await parseQuestionsFromXlsx(buffer) : await parseQuestionsFromDocx(buffer);
  } catch (error) {
    throw new AppError(
      400,
      kind === "xlsx"
        ? `Could not read the spreadsheet. ${error instanceof Error ? error.message : ""}`.trim()
        : "Could not read the document. Upload a valid .docx file",
    );
  }

  if (!parsed.length) {
    throw new AppError(
      400,
      kind === "xlsx"
        ? "No questions found in the first sheet"
        : 'No questions found. Each question must end with an "Ans: (x)" line',
    );
  }

  const total = parsed.length;

  // Questions with problems are skipped and reported back, so the rest of the
  // file still imports.
  const skipped = parsed
    .filter((entry) => entry.error)
    .map(({ index, preview, error }) => ({ index, preview, error: error! }));

  parsed = parsed.filter((entry) => !entry.error);

  // Drop questions already in the quiz, or repeated earlier in the same file.
  const hashes = parsed.map((entry) => hashQuestion(entry.data!.question, entry.data!.options ?? []));

  const existing = new Set(
    (
      await prisma.question.findMany({
        where: { quizId, questionHash: { in: hashes } },
        select: { questionHash: true },
      })
    ).map((row) => row.questionHash),
  );

  const seen = new Set<string>();
  const unique: typeof parsed = [];
  const uniqueHashes: string[] = [];

  parsed.forEach((entry, i) => {
    const hash = hashes[i]!;

    if (existing.has(hash) || seen.has(hash)) {
      skipped.push({
        index: entry.index,
        preview: entry.preview,
        error: existing.has(hash)
          ? "Question already exists in this quiz"
          : "Duplicate of an earlier question in this file",
      });
      return;
    }

    seen.add(hash);
    unique.push(entry);
    uniqueHashes.push(hash);
  });

  parsed = unique;
  skipped.sort((a, b) => a.index - b.index);

  // Nothing usable: return the problems as a normal result so the admin sees
  // which questions failed and why
  if (!parsed.length) {
    return { imported: 0, total, skipped, questions: [] };
  }

  // Images are written only once the questions are validated, and removed
  // again if the questions cannot be saved.
  const savedKeys: string[] = [];
  const removeSaved = () => Promise.all(savedKeys.map((key) => removeUploadedFile(key)));

  const save = async (image?: { buffer: Buffer; contentType: string }) => {
    if (!image) {
      return undefined;
    }

    const key = await saveImageBuffer(image.buffer, image.contentType);
    savedKeys.push(key);

    return key;
  };

  const imageKeys: {
    question?: string;
    explanation?: string;
    options: (string | undefined)[];
  }[] = [];

  try {
    for (const entry of parsed) {
      const options: (string | undefined)[] = [];

      for (const image of entry.optionImages ?? []) {
        options.push(await save(image));
      }

      imageKeys.push({
        question: await save(entry.image),
        explanation: await save(entry.explanationImage),
        options,
      });
    }
  } catch (error) {
    await removeSaved();
    throw error;
  }

  const lastQuestion = await prisma.question.findFirst({
    where: {
      quizId,
    },
    orderBy: {
      order: "desc",
    },
    select: {
      order: true,
    },
  });

  const firstOrder = (lastQuestion?.order ?? 0) + 1;

  // Ids are generated up front so questions and options go in as two bulk
  // inserts. Creating them one by one in an interactive transaction makes a
  // round trip per row and outlives the transaction on large files.
  const rows = parsed.map(({ data }, index) => ({
    id: randomUUID(),
    appId,
    question: data!.question,
    questionHash: uniqueHashes[index]!,
    explanation: data!.explanation,
    isActive: data!.isActive,
    imageKey: imageKeys[index]!.question,
    explanationImageKey: imageKeys[index]!.explanation,
    type: data!.type,
    numericalAnswer: data!.numericalAnswer,
    numericalTolerance:
      data!.type === QuestionType.NUMERICAL ? (data!.numericalTolerance ?? "0") : undefined,
    order: firstOrder + index,
    quizId,
  }));

  // skipDuplicates drops any question that landed in the quiz after the
  // duplicate check above; only the questions actually inserted get options.
  let insertedIds: Set<string>;

  try {
    insertedIds = await prisma.$transaction(async (tx) => {
      const inserted = await tx.question.createManyAndReturn({
        data: rows,
        skipDuplicates: true,
        select: { id: true },
      });

      const ids = new Set(inserted.map((row) => row.id));

      const options = parsed.flatMap(({ data }, index) =>
        ids.has(rows[index]!.id)
          ? (data!.options ?? []).map((option, optionIndex) => ({
              questionId: rows[index]!.id,
              text: option.text,
              isCorrect: option.isCorrect,
              imageKey: imageKeys[index]!.options[optionIndex],
              order: optionIndex + 1,
            }))
          : [],
      );

      if (options.length) {
        await tx.questionOption.createMany({ data: options });
      }

      return ids;
    });
  } catch (error) {
    await removeSaved();
    throw error;
  }

  // Report questions skipped at insert time and remove their images.
  const dropped = parsed.filter((_, index) => !insertedIds.has(rows[index]!.id));

  if (dropped.length) {
    for (const entry of dropped) {
      skipped.push({
        index: entry.index,
        preview: entry.preview,
        error: "Question already exists in this quiz",
      });
    }

    skipped.sort((a, b) => a.index - b.index);

    await Promise.all(
      parsed.flatMap((_, index) => {
        if (insertedIds.has(rows[index]!.id)) return [];
        const keys = imageKeys[index]!;
        return [keys.question, keys.explanation, ...keys.options]
          .filter((key): key is string => !!key)
          .map(removeUploadedFile);
      }),
    );
  }

  const questions = await prisma.question.findMany({
    where: {
      id: {
        in: rows.map((row) => row.id),
      },
    },
    orderBy: {
      order: "asc",
    },
    include: {
      options: {
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  return {
    imported: questions.length,
    total,
    skipped,
    questions: questions.map(formatQuestion),
  };
};

export const deleteQuestion = async (appId: string, quizId: string, questionId: string) => {
  const question = await prisma.question.findFirst({
    where: {
      id: questionId,
      quizId,
      appId,
    },
    select: {
      id: true,
      imageKey: true,
      explanationImageKey: true,
      options: {
        select: {
          imageKey: true,
        },
      },
    },
  });

  if (!question) {
    throw new AppError(404, "Question not found");
  }

  await prisma.$transaction([
    prisma.questionOption.deleteMany({
      where: {
        questionId,
      },
    }),
    prisma.question.delete({
      where: {
        id: questionId,
      },
    }),
  ]);

  await Promise.all(questionImageKeys(question).map(removeUploadedFile));
};

// Ids outside the given quiz are ignored
export const bulkUpdateQuestionStatus = async (
  appId: string,
  quizId: string,
  ids: string[],
  isActive: boolean,
) => {
  const { count } = await prisma.question.updateMany({
    where: { appId, quizId, id: { in: ids } },
    data: { isActive },
  });

  if (count === 0) {
    throw new AppError(404, "No matching questions found in this quiz");
  }

  return { updated: count, requested: ids.length, isActive };
};

export const bulkDeleteQuestions = async (appId: string, quizId: string, ids: string[]) => {
  const questions = await prisma.question.findMany({
    where: { appId, quizId, id: { in: ids } },
    select: {
      id: true,
      imageKey: true,
      explanationImageKey: true,
      options: {
        select: {
          imageKey: true,
        },
      },
    },
  });

  if (questions.length === 0) {
    throw new AppError(404, "No matching questions found in this quiz");
  }

  const questionIds = questions.map(({ id }) => id);

  const [, { count }] = await prisma.$transaction([
    prisma.questionOption.deleteMany({
      where: { questionId: { in: questionIds } },
    }),
    prisma.question.deleteMany({
      where: { id: { in: questionIds } },
    }),
  ]);

  // Files are removed only after the rows are gone
  await Promise.all(questions.flatMap(questionImageKeys).map(removeUploadedFile));

  return { deleted: count, requested: ids.length };
};
