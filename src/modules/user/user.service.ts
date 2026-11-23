import prisma from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";
import type { CreateUserData, UpdateUserData } from "./user.schema.js";

const subscriptionSelect = {
  id: true,
  status: true,
  startsAt: true,
  expiresAt: true,
  cancelAtPeriodEnd: true,
  planSnapshot: true,
  createdAt: true,
} as const;

// Only the subscription currently granting access (started and not yet expired)
export const activeSubscriptionInclude = () => {
  const now = new Date();

  return {
    subscriptions: {
      where: {
        status: "ACTIVE" as const,
        startsAt: { lte: now },
        expiresAt: { gt: now },
      },
      orderBy: { expiresAt: "desc" as const },
      take: 1,
      select: subscriptionSelect,
    },
  };
};

export const withPremium = <T extends { subscriptions: unknown[] }>(
  user: T,
) => {
  const { subscriptions, ...rest } = user;
  const subscription = subscriptions[0] ?? null;

  return { ...rest, isPremium: subscription !== null, subscription };
};

// export const getUsers = async () => {
//   return prisma.user.findMany({
//     orderBy: {
//       createdAt: "desc",
//     },
//   });
// };

export const getUsers = async (
  page: number,
  limit: number,
  search?: string,
) => {
  const skip = (page - 1) * limit;

  const where = search
    ? {
        OR: [
          {
            name: {
              contains: search,
              mode: "insensitive" as const,
            },
          },
          {
            phone: {
              contains: search,
              mode: "insensitive" as const,
            },
          },
          {
            city: {
              contains: search,
              mode: "insensitive" as const,
            },
          },
          {
            schoolName: {
              contains: search,
              mode: "insensitive" as const,
            },
          },
        ],
      }
    : undefined;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
      omit: {
        accessToken: true,
      },
      include: activeSubscriptionInclude(),
    }),

    prisma.user.count({
      where,
    }),
  ]);

  return {
    users: users.map(withPremium),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getUserById = async (id: string) => {
  const result = await prisma.user.findUnique({
    where: {
      id,
    },
    omit: {
      accessToken: true,
    },
    include: activeSubscriptionInclude(),
  });

  return result && withPremium(result);
};

export const createUser = async (data: CreateUserData) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      phone: data.phone,
    },
  });

  if (existingUser) {
    throw new AppError(409, "Phone number already in use");
  }

  const result = await prisma.user.create({
    data: {
      ...data,
      profileComplete: true,
    },
    omit: {
      accessToken: true,
    },
    include: activeSubscriptionInclude(),
  });

  return withPremium(result);
};

export const updateUser = async (id: string, data: UpdateUserData) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  if (data.phone && data.phone !== user.phone) {
    const phoneTaken = await prisma.user.findUnique({
      where: {
        phone: data.phone,
      },
    });

    if (phoneTaken) {
      throw new AppError(409, "Phone number already in use");
    }
  }

  const result = await prisma.user.update({
    where: {
      id,
    },
    omit: {
      accessToken: true,
    },
    include: activeSubscriptionInclude(),
    data,
  });

  return withPremium(result);
};

export const toggleStatus = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  const result = await prisma.user.update({
    where: {
      id,
    },
    omit: {
      accessToken: true,
    },
    include: activeSubscriptionInclude(),
    data: {
      isActive: !user.isActive,
    },
  });

  return withPremium(result);
};

export const resetDevice = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  const result = await prisma.user.update({
    where: {
      id,
    },
    omit: {
      accessToken: true,
    },
    include: activeSubscriptionInclude(),
    data: {
      deviceId: null,
    },
  });

  return withPremium(result);
};

export const deleteUser = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  await prisma.user.delete({
    where: {
      id,
    },
  });
};
