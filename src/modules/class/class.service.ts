import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { generateSlug } from "../../utils/slug.js";
import type { CreateClassData, UpdateClassData } from "./class.schema.js";

export const getClasses = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
) => {
  const skip = (page - 1) * limit;

  const where: Prisma.AcademicClassWhereInput = {
    appId,
    ...(search && {
      name: { contains: search, mode: "insensitive" },
    }),
  };

  const [classes, total] = await Promise.all([
    prisma.academicClass.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    }),

    prisma.academicClass.count({
      where,
    }),
  ]);

  return {
    classes,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getClassById = async (appId: string, id: string) => {
  return prisma.academicClass.findUnique({
    where: {
      id,
      appId,
    },
  });
};

export const createClass = async (appId: string, data: CreateClassData) => {
  const slug = generateSlug(data.name);

  const existingClass = await prisma.academicClass.findUnique({
    where: {
      appId_slug: { appId, slug },
    },
  });

  if (existingClass) {
    throw new AppError(409, "Class with this name already exists");
  }

  // Default to the end of the list when no order is given
  const order =
    data.order ??
    ((
      await prisma.academicClass.aggregate({
        where: { appId },
        _max: { order: true },
      })
    )._max.order ?? 0) + 1;

  return prisma.academicClass.create({
    data: {
      appId,
      name: data.name,
      slug,
      order,
    },
  });
};

export const updateClass = async (
  appId: string,
  id: string,
  data: UpdateClassData,
) => {
  const academicClass = await prisma.academicClass.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!academicClass) {
    throw new AppError(404, "Class not found");
  }

  return prisma.academicClass.update({
    where: {
      id,
      appId,
    },
    data,
  });
};

export const deleteClass = async (appId: string, id: string) => {
  const academicClass = await prisma.academicClass.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!academicClass) {
    throw new AppError(404, "Class not found");
  }

  await prisma.academicClass.delete({
    where: {
      id,
      appId,
    },
  });
};

export const togglePremium = async (appId: string, id: string) => {
  const academicClass = await prisma.academicClass.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!academicClass) {
    throw new AppError(404, "Class not found");
  }

  return prisma.academicClass.update({
    where: {
      id,
      appId,
    },
    data: {
      isPremium: !academicClass.isPremium,
    },
  });
};
