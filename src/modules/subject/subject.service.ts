import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { generateSlug } from "../../utils/slug.js";
import type { CreateSubjectData, UpdateSubjectData } from "./subject.schema.js";

type SubjectCounts = {
  audioLectures: number;
  keywordRevisions: number;
  quizzes: number;
};

const activeContentFilter = (onlyActive: boolean) =>
  onlyActive ? { where: { isActive: true } } : true;

// Subject has at least one chapter with (active) content
const hasContentWhere = (onlyActive: boolean): Prisma.SubjectWhereInput => {
  const content = onlyActive ? { some: { isActive: true } } : { some: {} };
  return {
    chapters: {
      some: {
        OR: [
          { audioLectures: content },
          { keywordRevisions: content },
          { quizzes: content },
        ],
      },
    },
  };
};

const attachCounts = async <T extends { id: string }>(
  subjects: T[],
  onlyActive = false,
): Promise<(T & { counts: SubjectCounts })[]> => {
  if (subjects.length === 0) return [];

  const countFilter = activeContentFilter(onlyActive);

  const chapters = await prisma.chapter.findMany({
    where: { subjectId: { in: subjects.map((s) => s.id) } },
    select: {
      subjectId: true,
      _count: {
        select: {
          audioLectures: countFilter,
          keywordRevisions: countFilter,
          quizzes: countFilter,
        },
      },
    },
  });

  const totals = new Map<string, SubjectCounts>();
  for (const { subjectId, _count } of chapters) {
    const t = totals.get(subjectId) ?? {
      audioLectures: 0,
      keywordRevisions: 0,
      quizzes: 0,
    };
    t.audioLectures += _count.audioLectures;
    t.keywordRevisions += _count.keywordRevisions;
    t.quizzes += _count.quizzes;
    totals.set(subjectId, t);
  }

  return subjects.map((s) => ({
    ...s,
    counts: totals.get(s.id) ?? {
      audioLectures: 0,
      keywordRevisions: 0,
      quizzes: 0,
    },
  }));
};

export const getSubjects = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
  onlyWithContent = false,
) => {
  const skip = (page - 1) * limit;

  const where: Prisma.SubjectWhereInput = {
    appId,
    ...(search && {
      name: { contains: search, mode: "insensitive" },
    }),
    // Students only see subjects that have at least one piece of active content
    ...(onlyWithContent && hasContentWhere(true)),
  };

  const [subjects, total] = await Promise.all([
    prisma.subject.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),

    prisma.subject.count({
      where,
    }),
  ]);

  return {
    subjects: await attachCounts(subjects, onlyWithContent),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getSubjectById = async (
  appId: string,
  id: string,
  onlyWithContent = false,
) => {
  const subject = await prisma.subject.findFirst({
    where: {
      id,
      appId,
      // Students only see the subject if it has active content
      ...(onlyWithContent && hasContentWhere(true)),
    },
  });

  if (!subject) return null;

  const [withCounts] = await attachCounts([subject], onlyWithContent);
  return withCounts;
};

export const createSubject = async (
  appId: string,
  data: CreateSubjectData,
) => {
  const slug = generateSlug(data.name);

  const existingSubject = await prisma.subject.findUnique({
    where: {
      appId_slug: { appId, slug },
    },
  });

  if (existingSubject) {
    throw new AppError(409, "Subject with this name already exists");
  }

  // Default to the end of the list when no order is given
  const order =
    data.order ??
    ((await prisma.subject.aggregate({ where: { appId }, _max: { order: true } }))
      ._max.order ?? 0) + 1;

  return prisma.subject.create({
    data: {
      appId,
      name: data.name,
      slug,
      order,
      questionsPerSet: data.questionsPerSet,
      durationOptions: data.durationOptions,
    },
  });
};

export const updateSubject = async (
  appId: string,
  id: string,
  data: UpdateSubjectData,
) => {
  const subject = await prisma.subject.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!subject) {
    throw new AppError(404, "Subject not found");
  }

  return prisma.subject.update({
    where: {
      id,
      appId,
    },
    data,
  });
};

export const deleteSubject = async (appId: string, id: string) => {
  const subject = await prisma.subject.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!subject) {
    throw new AppError(404, "Subject not found");
  }

  await prisma.subject.delete({
    where: {
      id,
      appId,
    },
  });
};
