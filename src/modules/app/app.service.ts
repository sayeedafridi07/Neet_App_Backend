import prisma from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import type { AuthType } from "../../middlewares/auth.middleware.js";
import type { CreateAppData, UpdateAppData } from "./app.schema.js";

// SUPER_ADMIN sees every app, ADMIN only the apps assigned to them
const accessibleBy = (adminId: string, role: AuthType) =>
  role === "SUPER_ADMIN" ? {} : { adminAccess: { some: { adminId } } };

// At most one app per exam and language, so the list needs no pagination
export const getApps = async (adminId: string, role: AuthType) => {
  return prisma.app.findMany({
    where: accessibleBy(adminId, role),
    orderBy: { createdAt: "asc" },
  });
};

export const getAppById = async (
  id: string,
  adminId: string,
  role: AuthType,
) => {
  const app = await prisma.app.findFirst({
    where: { id, ...accessibleBy(adminId, role) },
  });

  if (!app) {
    throw new AppError(404, "App not found");
  }

  return app;
};

export const createApp = async (data: CreateAppData) => {
  const { exam, language } = data;

  const existingApp = await prisma.app.findUnique({
    where: { exam_language: { exam, language } },
  });

  if (existingApp) {
    throw new AppError(409, "App for this exam and language already exists");
  }

  // e.g. neet-gu
  const slug = `${exam}-${language}`.toLowerCase();

  return prisma.app.create({ data: { ...data, slug } });
};

export const updateApp = async (id: string, data: UpdateAppData) => {
  await ensureAppExists(id);

  return prisma.app.update({ where: { id }, data });
};

export const toggleStatus = async (id: string) => {
  const app = await ensureAppExists(id);

  return prisma.app.update({
    where: { id },
    data: { isActive: !app.isActive },
  });
};

export const deleteApp = async (id: string) => {
  await ensureAppExists(id);

  try {
    await prisma.app.delete({ where: { id } });
  } catch (error) {
    // Foreign key restriction: the app still has users, content, etc.
    // Newer Postgres versions report it as 23001, which Prisma doesn't map to P2003.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2003" || error.message.includes("23001"))
    ) {
      throw new AppError(409, "App has data and cannot be deleted");
    }

    throw error;
  }
};

const ensureAppExists = async (id: string) => {
  const app = await prisma.app.findUnique({ where: { id } });

  if (!app) {
    throw new AppError(404, "App not found");
  }

  return app;
};
