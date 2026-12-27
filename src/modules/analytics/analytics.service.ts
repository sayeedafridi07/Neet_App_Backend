import prisma from "../../config/prisma.js";
import { getUploadUrl } from "../../config/multer.js";
import { Prisma } from "../../generated/prisma/client.js";

import type {
  AnalyticsQuery,
  ChapterAnalyticsQuery,
  StudentsPerformanceQuery,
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

// ============================================================
// STUDENTS PERFORMANCE (ADMIN)
// ============================================================

// Accuracy (%) needed for each level; anything below average is weak
export const PERFORMANCE_THRESHOLDS = {
  strong: 80,
  average: 50,
  /** Fewer answered questions than this is too little to judge */
  minAnswered: 20,
} as const;

const getPerformanceLevel = (accuracy: number | null, answered: number) => {
  if (accuracy === null) return "NOT_ATTEMPTED";
  if (answered < PERFORMANCE_THRESHOLDS.minAnswered) return "NOT_ENOUGH_DATA";
  if (accuracy >= PERFORMANCE_THRESHOLDS.strong) return "STRONG";
  if (accuracy >= PERFORMANCE_THRESHOLDS.average) return "AVERAGE";
  return "WEAK";
};

const STUDENT_SORT_COLUMNS: Record<
  StudentsPerformanceQuery["sortBy"],
  Prisma.Sql
> = {
  accuracy: Prisma.sql`s.accuracy`,
  averageScore: Prisma.sql`s."averageScore"`,
  totalScore: Prisma.sql`s."totalScore"`,
  completedAttempts: Prisma.sql`s."completedAttempts"`,
  lastAttemptAt: Prisma.sql`s."lastAttemptAt"`,
  name: Prisma.sql`LOWER(u.name)`,
};

type StudentPerformanceRow = {
  id: string;
  name: string | null;
  phone: string;
  city: string | null;
  schoolName: string | null;
  targetYear: number | null;
  profileImageKey: string | null;
  isActive: boolean;
  completedAttempts: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedAnswers: number;
  totalScore: number;
  averageScore: number | null;
  accuracy: number | null;
  lastAttemptAt: Date | null;
};

type StudentsOverviewRow = {
  totalStudents: number;
  participatingStudents: number;
  completedAttempts: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedAnswers: number;
  totalScore: number;
  strong: number;
  average: number;
  weak: number;
  notEnoughData: number;
  notAttempted: number;
};

const percentage = (part: number, total: number) =>
  total ? Number(((part / total) * 100).toFixed(2)) : null;

export const getStudentsPerformance = async (
  appId: string,
  query: StudentsPerformanceQuery,
) => {
  const {
    period,
    classId,
    subjectId,
    chapterId,
    page,
    limit,
    search,
    sortBy,
    sortOrder,
  } = query;

  // 1. Attempts that count towards performance
  const attemptFilters: Prisma.Sql[] = [
    Prisma.sql`qa."appId" = ${appId}`,
    Prisma.sql`qa.status IN ('SUBMITTED', 'AUTO_SUBMITTED')`,
  ];

  if (period !== "all") {
    const from = new Date(Date.now() - parseInt(period) * 86400000);

    attemptFilters.push(
      Prisma.sql`qa."submittedAt" >= ${from.toISOString()}::timestamp`,
    );
  }

  if (classId || subjectId || chapterId) {
    attemptFilters.push(Prisma.sql`q.type = 'CHAPTER'`);
  }

  if (classId) attemptFilters.push(Prisma.sql`c."classId" = ${classId}`);
  if (subjectId) attemptFilters.push(Prisma.sql`c."subjectId" = ${subjectId}`);
  if (chapterId) attemptFilters.push(Prisma.sql`c.id = ${chapterId}`);

  // 2. One row per student with at least one matching attempt
  const stats = Prisma.sql`
    SELECT
      qa."userId",
      COUNT(*)::int AS "completedAttempts",
      SUM(qa."correctAnswers")::int AS "correctAnswers",
      SUM(qa."wrongAnswers")::int AS "wrongAnswers",
      SUM(qa."skippedAnswers")::int AS "skippedAnswers",
      COALESCE(SUM(qa.score), 0)::float8 AS "totalScore",
      ROUND(COALESCE(SUM(qa.score), 0) / COUNT(*), 2)::float8 AS "averageScore",
      ROUND(
        SUM(qa."correctAnswers") * 100.0
          / NULLIF(SUM(qa."correctAnswers" + qa."wrongAnswers"), 0),
        2
      )::float8 AS accuracy,
      MAX(qa."submittedAt") AS "lastAttemptAt"
    FROM "QuizAttempt" qa
    JOIN "Quiz" q ON q.id = qa."quizId"
    LEFT JOIN "Chapter" c ON c.id = q."chapterId"
    WHERE ${Prisma.join(attemptFilters, " AND ")}
    GROUP BY qa."userId"
  `;

  // 3. Search narrows the list only; the overview always covers every student
  const searchFilter = search
    ? Prisma.sql`AND STRPOS(
        LOWER(CONCAT_WS(CHR(10), u.name, u.phone, u.city, u."schoolName")),
        LOWER(${search})
      ) > 0`
    : Prisma.empty;

  const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const { strong, average, minAnswered } = PERFORMANCE_THRESHOLDS;
  const answered = Prisma.sql`(s."correctAnswers" + s."wrongAnswers")`;
  const judged = Prisma.sql`${answered} >= ${minAnswered}::int`;

  const [overviewRows, countRows, students] = await Promise.all([
    prisma.$queryRaw<StudentsOverviewRow[]>`
      WITH stats AS (${stats})
      SELECT
        COUNT(*)::int AS "totalStudents",
        COUNT(s."userId")::int AS "participatingStudents",
        COALESCE(SUM(s."completedAttempts"), 0)::int AS "completedAttempts",
        COALESCE(SUM(s."correctAnswers"), 0)::float8 AS "correctAnswers",
        COALESCE(SUM(s."wrongAnswers"), 0)::float8 AS "wrongAnswers",
        COALESCE(SUM(s."skippedAnswers"), 0)::float8 AS "skippedAnswers",
        COALESCE(SUM(s."totalScore"), 0)::float8 AS "totalScore",
        (COUNT(*) FILTER (
          WHERE ${judged} AND s.accuracy >= ${strong}::int
        ))::int AS strong,
        (COUNT(*) FILTER (
          WHERE ${judged} AND s.accuracy >= ${average}::int AND s.accuracy < ${strong}::int
        ))::int AS average,
        (COUNT(*) FILTER (
          WHERE ${judged} AND s.accuracy < ${average}::int
        ))::int AS weak,
        (COUNT(*) FILTER (
          WHERE ${answered} > 0 AND ${answered} < ${minAnswered}::int
        ))::int AS "notEnoughData",
        (COUNT(*) FILTER (WHERE s.accuracy IS NULL))::int AS "notAttempted"
      FROM "User" u
      LEFT JOIN stats s ON s."userId" = u.id
      WHERE u."appId" = ${appId}
    `,

    prisma.$queryRaw<{ total: number }[]>`
      SELECT COUNT(*)::int AS total
      FROM "User" u
      WHERE u."appId" = ${appId} ${searchFilter}
    `,

    prisma.$queryRaw<StudentPerformanceRow[]>`
      WITH stats AS (${stats})
      SELECT
        u.id,
        u.name,
        u.phone,
        u.city,
        u."schoolName",
        u."targetYear",
        u."profileImageKey",
        u."isActive",
        COALESCE(s."completedAttempts", 0) AS "completedAttempts",
        COALESCE(s."correctAnswers", 0) AS "correctAnswers",
        COALESCE(s."wrongAnswers", 0) AS "wrongAnswers",
        COALESCE(s."skippedAnswers", 0) AS "skippedAnswers",
        COALESCE(s."totalScore", 0) AS "totalScore",
        s."averageScore",
        s.accuracy,
        s."lastAttemptAt"
      FROM "User" u
      LEFT JOIN stats s ON s."userId" = u.id
      WHERE u."appId" = ${appId} ${searchFilter}
      ORDER BY
        ${STUDENT_SORT_COLUMNS[sortBy]} ${direction} NULLS LAST,
        s."completedAttempts" DESC NULLS LAST,
        u.id ASC
      LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `,
  ]);

  const overview = overviewRows[0]!;
  const total = countRows[0]!.total;
  const attempted = overview.correctAnswers + overview.wrongAnswers;
  const totalQuestions = attempted + overview.skippedAnswers;
  const accuracy = percentage(overview.correctAnswers, attempted);

  return {
    overview: {
      totalStudents: overview.totalStudents,
      participatingStudents: overview.participatingStudents,
      // Share of students with at least one completed attempt
      participationRate: percentage(
        overview.participatingStudents,
        overview.totalStudents,
      ),
      completedAttempts: overview.completedAttempts,
      totalQuestions,
      attemptedQuestions: attempted,
      correctAnswers: overview.correctAnswers,
      wrongAnswers: overview.wrongAnswers,
      skippedAnswers: overview.skippedAnswers,
      accuracy,
      averageScore: overview.completedAttempts
        ? Number((overview.totalScore / overview.completedAttempts).toFixed(2))
        : null,
      performanceLevel: getPerformanceLevel(accuracy, attempted),
      // Number of students at each level
      distribution: {
        strong: overview.strong,
        average: overview.average,
        weak: overview.weak,
        notEnoughData: overview.notEnoughData,
        notAttempted: overview.notAttempted,
      },
    },
    students: students.map(({ profileImageKey, ...student }) => {
      const attemptedQuestions = student.correctAnswers + student.wrongAnswers;

      return {
        ...student,
        profileImageUrl: profileImageKey ? getUploadUrl(profileImageKey) : null,
        totalQuestions: attemptedQuestions + student.skippedAnswers,
        attemptedQuestions,
        performanceLevel: getPerformanceLevel(
          student.accuracy,
          attemptedQuestions,
        ),
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};
