import prisma from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AnalyticsQuery } from "./analytics.schema.js";

export const getOverview = async (userId: string, query: AnalyticsQuery) => {
  const { period, classId, subjectId } = query;

  const where: Prisma.QuizAttemptWhereInput = {
    userId,
    status: {
      in: ["SUBMITTED", "AUTO_SUBMITTED"],
    },
  };

  // Period filter
  if (period !== "all") {
    const days = parseInt(period);
    const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    where.submittedAt = {
      gte: from,
    };
  }

  // Class and subject filters
  if (classId || subjectId) {
    where.quiz = {
      type: "CHAPTER",
      chapter: {
        ...(classId && { classId }),
        ...(subjectId && { subjectId }),
      },
    };
  }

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
