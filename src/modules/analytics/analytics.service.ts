import prisma from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";

import type {
  AnalyticsQuery,
  ChapterAnalyticsQuery,
  TrendsQuery,
} from "./analytics.schema.js";

// ============================================================
// OVERVIEW ANALYTICS
// ============================================================

export const getOverview = async (
  userId: string,
  query: AnalyticsQuery,
) => {
  const { period, classId, subjectId, chapterId } = query;

  const where: Prisma.QuizAttemptWhereInput = {
    userId,
    status: {
      in: ["SUBMITTED", "AUTO_SUBMITTED"],
    },
  };

  // Period filter
  if (period !== "all") {
    const days = parseInt(period);
    const from = new Date(Date.now() - days * 86400000);

    where.submittedAt = {
      gte: from,
    };
  }

  // Class, subject and chapter filters
  if (classId || subjectId || chapterId) {
    where.quiz = {
      type: "CHAPTER",
      chapter: {
        is: {
          ...(classId && { classId }),
          ...(subjectId && { subjectId }),
          ...(chapterId && { id: chapterId }),
        },
      },
    };
  }

  // Aggregate quiz attempts
  const result = await prisma.quizAttempt.aggregate({
    where,
    _count: {
      id: true,
    },
    _sum: {
      correctAnswers: true,
      wrongAnswers: true,
      skippedAnswers: true,
      score: true,
    },
  });

  const correct = result._sum.correctAnswers ?? 0;
  const wrong = result._sum.wrongAnswers ?? 0;
  const skipped = result._sum.skippedAnswers ?? 0;

  const attempted = correct + wrong;
  const total = attempted + skipped;

  return {
    completedAttempts: result._count.id,
    totalQuestions: total,
    attemptedQuestions: attempted,
    correctAnswers: correct,
    wrongAnswers: wrong,
    skippedAnswers: skipped,
    accuracy: attempted
      ? Number(((correct / attempted) * 100).toFixed(2))
      : null,
    totalScore: Number(result._sum.score ?? 0),
  };
};

// ============================================================
// SUBJECT ANALYTICS
// ============================================================

export const getSubjectAnalytics = async (
  appId: string,
  userId: string,
  query: AnalyticsQuery,
) => {
  const { period, classId, subjectId, chapterId } = query;

  const chapterWhere: Prisma.ChapterWhereInput = {
    appId,
    ...(classId && { classId }),
    ...(subjectId && { subjectId }),
    ...(chapterId && { id: chapterId }),
  };

  const where: Prisma.QuizAttemptWhereInput = {
    userId,
    status: {
      in: ["SUBMITTED", "AUTO_SUBMITTED"],
    },
    quiz: {
      type: "CHAPTER",
      chapter: {
        is: chapterWhere,
      },
    },
  };

  // Period filter
  if (period !== "all") {
    where.submittedAt = {
      gte: new Date(Date.now() - parseInt(period) * 86400000),
    };
  }

  // 1. Group attempts by quiz
  const attempts = await prisma.quizAttempt.groupBy({
    by: ["quizId"],
    where,
    _sum: {
      correctAnswers: true,
      wrongAnswers: true,
      skippedAnswers: true,
    },
  });

  // 2. Fetch quiz and subject mapping
  const quizzes = await prisma.quiz.findMany({
    where: {
      id: {
        in: attempts.map((item) => item.quizId),
      },
    },
    select: {
      id: true,
      chapter: {
        select: {
          subjectId: true,
        },
      },
    },
  });

  // 3. Fetch subjects matching the selected scope
  const subjects = await prisma.subject.findMany({
    where: {
      appId,
      ...(subjectId && { id: subjectId }),
      ...((classId || chapterId) && {
        chapters: {
          some: chapterWhere,
        },
      }),
    },
    select: {
      id: true,
      name: true,
    },
  });

  // 4. Create quiz-to-subject lookup
  const quizMap = new Map(
    quizzes.map((quiz) => [
      quiz.id,
      quiz.chapter?.subjectId,
    ]),
  );

  // 5. Calculate subject-wise performance
  return subjects.map((subject) => {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;

    for (const attempt of attempts) {
      if (quizMap.get(attempt.quizId) !== subject.id) {
        continue;
      }

      correct += attempt._sum.correctAnswers ?? 0;
      wrong += attempt._sum.wrongAnswers ?? 0;
      skipped += attempt._sum.skippedAnswers ?? 0;
    }

    const attempted = correct + wrong;

    return {
      subjectId: subject.id,
      subjectName: subject.name,
      attemptedQuestions: attempted,
      correctAnswers: correct,
      wrongAnswers: wrong,
      skippedAnswers: skipped,
      accuracy: attempted
        ? Number(((correct / attempted) * 100).toFixed(2))
        : null,
    };
  });
};

// ============================================================
// CHAPTER ANALYTICS
// ============================================================

export const getChapterAnalytics = async (
  appId: string,
  userId: string,
  query: ChapterAnalyticsQuery,
) => {
  const { period, classId, subjectId, chapterId } = query;

  const chapterWhere: Prisma.ChapterWhereInput = {
    appId,
    classId,
    subjectId,
    ...(chapterId && { id: chapterId }),
  };

  const where: Prisma.QuizAttemptWhereInput = {
    userId,
    status: {
      in: ["SUBMITTED", "AUTO_SUBMITTED"],
    },
    quiz: {
      type: "CHAPTER",
      chapter: {
        is: chapterWhere,
      },
    },
  };

  // Period filter
  if (period !== "all") {
    where.submittedAt = {
      gte: new Date(Date.now() - parseInt(period) * 86400000),
    };
  }

  // 1. Fetch chapters with their quizzes
  const chapters = await prisma.chapter.findMany({
    where: chapterWhere,
    select: {
      id: true,
      name: true,
      quizzes: {
        where: {
          type: "CHAPTER",
        },
        select: {
          id: true,
        },
      },
    },
    orderBy: {
      order: "asc",
    },
  });

  // 2. Aggregate attempts by quizId
  const attempts = await prisma.quizAttempt.groupBy({
    by: ["quizId"],
    where,
    _count: {
      id: true,
    },
    _sum: {
      correctAnswers: true,
      wrongAnswers: true,
      skippedAnswers: true,
    },
  });

  // 3. Create attempt lookup
  const attemptMap = new Map(
    attempts.map((attempt) => [
      attempt.quizId,
      attempt,
    ]),
  );

  // 4. Calculate chapter-wise performance
  return chapters.map((chapter) => {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    let completedAttempts = 0;

    for (const quiz of chapter.quizzes) {
      const attempt = attemptMap.get(quiz.id);

      if (!attempt) continue;

      correct += attempt._sum.correctAnswers ?? 0;
      wrong += attempt._sum.wrongAnswers ?? 0;
      skipped += attempt._sum.skippedAnswers ?? 0;
      completedAttempts += attempt._count.id;
    }

    const attempted = correct + wrong;
    const total = attempted + skipped;

    return {
      chapterId: chapter.id,
      chapterName: chapter.name,
      completedAttempts,
      totalQuestions: total,
      attemptedQuestions: attempted,
      correctAnswers: correct,
      wrongAnswers: wrong,
      skippedAnswers: skipped,
      accuracy: attempted
        ? Number(((correct / attempted) * 100).toFixed(2))
        : null,
    };
  });
};

// ============================================================
// TRENDS ANALYTICS
// ============================================================

type TrendRow = {
  date: string;
  completedAttempts: bigint;
  correctAnswers: bigint | null;
  wrongAnswers: bigint | null;
  skippedAnswers: bigint | null;
  totalScore: Prisma.Decimal | null;
};

export const getTrends = async (
  userId: string,
  query: TrendsQuery,
) => {
  const {
    period,
    classId,
    subjectId,
    chapterId,
  } = query;

  // Default bucket size per period when the client doesn't pick one
  const groupBy =
    query.groupBy ??
    ({ "7d": "day", "30d": "day", "90d": "week", all: "month" } as const)[period];

  const filters: Prisma.Sql[] = [
    Prisma.sql`qa."userId" = ${userId}`,
    Prisma.sql`qa.status IN ('SUBMITTED', 'AUTO_SUBMITTED')`,
    Prisma.sql`qa."submittedAt" IS NOT NULL`,
  ];

  // 1. Period filter
  if (period !== "all") {
    const from = new Date(
      Date.now() - parseInt(period) * 86400000,
    );

    filters.push(
      Prisma.sql`qa."submittedAt" >= ${from.toISOString()}::timestamp`,
    );
  }

  // 2. Class, subject and chapter filters
  if (classId || subjectId || chapterId) {
    filters.push(
      Prisma.sql`q.type = 'CHAPTER'`,
    );
  }

  if (classId) {
    filters.push(
      Prisma.sql`c."classId" = ${classId}`,
    );
  }

  if (subjectId) {
    filters.push(
      Prisma.sql`c."subjectId" = ${subjectId}`,
    );
  }

  if (chapterId) {
    filters.push(
      Prisma.sql`c.id = ${chapterId}`,
    );
  }

  // 3. Group attempts by date in IST
  const rows = await prisma.$queryRaw<TrendRow[]>`
    SELECT
      TO_CHAR(
        DATE_TRUNC(
          ${groupBy}::text,
          qa."submittedAt" + INTERVAL '5 hours 30 minutes'
        ),
        'YYYY-MM-DD'
      ) AS date,

      COUNT(*) AS "completedAttempts",
      SUM(qa."correctAnswers") AS "correctAnswers",
      SUM(qa."wrongAnswers") AS "wrongAnswers",
      SUM(qa."skippedAnswers") AS "skippedAnswers",
      SUM(qa.score) AS "totalScore"

    FROM "QuizAttempt" qa

    LEFT JOIN "Quiz" q
      ON q.id = qa."quizId"

    LEFT JOIN "Chapter" c
      ON c.id = q."chapterId"

    WHERE ${Prisma.join(filters, " AND ")}

    GROUP BY 1
    ORDER BY 1 ASC
  `;

  // 4. Format response
  return rows.map((row) => {
    const correct = Number(row.correctAnswers ?? 0);
    const wrong = Number(row.wrongAnswers ?? 0);
    const skipped = Number(row.skippedAnswers ?? 0);

    const attempted = correct + wrong;

    return {
      date: row.date,
      completedAttempts: Number(row.completedAttempts),
      totalQuestions: attempted + skipped,
      attemptedQuestions: attempted,
      correctAnswers: correct,
      wrongAnswers: wrong,
      skippedAnswers: skipped,
      accuracy: attempted
        ? Number(((correct / attempted) * 100).toFixed(2))
        : null,
      totalScore: Number(row.totalScore ?? 0),
    };
  });
};
