import prisma from "../../config/prisma.js";
import bcrypt from "bcrypt";
import type { AdminRole } from "../../generated/prisma/enums.js";
import { AppError } from "../../utils/app-error.js";
import type { CreateAdminData, UpdateAdminData } from "./admin.schema.js";

// Shared by every query so all admin responses have the same shape
const adminQuery = {
  omit: {
    password: true,
    accessToken: true,
    refreshToken: true,
    refreshTokenExpiresAt: true,
  },
  include: {
    appAccess: {
      select: { app: { select: { id: true, name: true, slug: true } } },
      orderBy: { app: { createdAt: "asc" } },
    },
  },
} as const;

const formatAdmin = <T extends { appAccess: { app: unknown }[] }>(admin: T) => {
  const { appAccess, ...rest } = admin;

  return { ...rest, apps: appAccess.map(({ app }) => app) };
};

const validateApps = async (role: AdminRole, appIds: string[]) => {
  if (appIds.length === 0) return;

  if (role === "SUPER_ADMIN") {
    throw new AppError(400, "Super admins already have access to every app");
  }

  const count = await prisma.app.count({ where: { id: { in: appIds } } });

  if (count !== appIds.length) {
    throw new AppError(404, "App not found");
  }
};

export const getAdmins = async (
  page: number,
  limit: number,
  search?: string,
) => {
  const skip = (page - 1) * limit;

  const where = {
    role: "ADMIN" as const,
    ...(search
      ? {
          OR: [
            {
              name: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              email: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.admin.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
      ...adminQuery,
    }),

    prisma.admin.count({
      where,
    }),
  ]);

  return {
    users: users.map(formatAdmin),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getAdminById = async (id: string) => {
  const admin = await prisma.admin.findUnique({
    where: {
      id,
    },
    ...adminQuery,
  });

  return admin && formatAdmin(admin);
};

export const createAdmin = async (data: CreateAdminData) => {
  const existingUser = await prisma.admin.findUnique({
    where: {
      email: data.email,
    },
  });

  if (existingUser) {
    throw new AppError(409, "Email already in use");
  }

  const { password, appIds = [], ...fields } = data;

  await validateApps(data.role ?? "ADMIN", appIds);

  const hashedPassword = await bcrypt.hash(password, 10);

  const admin = await prisma.admin.create({
    data: {
      ...fields,
      password: hashedPassword,
      appAccess: { create: appIds.map((appId) => ({ appId })) },
    },
    ...adminQuery,
  });

  return formatAdmin(admin);
};

export const updateAdmin = async (id: string, data: UpdateAdminData) => {
  const admin = await prisma.admin.findUnique({
    where: {
      id,
    },
  });

  if (!admin) {
    throw new AppError(404, "Admin not found");
  }

  const { appIds, ...fields } = data;

  if (appIds) {
    await validateApps(data.role ?? admin.role, appIds);
  }

  const updated = await prisma.admin.update({
    where: {
      id,
    },
    ...adminQuery,
    data: {
      ...fields,
      // Replaces the current list
      ...(appIds && {
        appAccess: {
          deleteMany: {},
          create: appIds.map((appId) => ({ appId })),
        },
      }),
    },
  });

  return formatAdmin(updated);
};

export const toggleStatus = async (id: string) => {
  const admin = await prisma.admin.findUnique({
    where: {
      id,
    },
  });

  if (!admin) {
    throw new AppError(404, "Admin not found");
  }

  const updated = await prisma.admin.update({
    where: {
      id,
    },
    ...adminQuery,
    data: {
      isActive: !admin.isActive,
    },
  });

  return formatAdmin(updated);
};

export const deleteAdmin = async (id: string) => {
  const admin = await prisma.admin.findUnique({
    where: {
      id,
    },
  });

  if (!admin) {
    throw new AppError(404, "Admin not found");
  }

  await prisma.admin.delete({
    where: {
      id,
    },
  });
};
