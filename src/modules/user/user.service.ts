import prisma from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";
import {
  getImageKey,
  getUploadUrl,
  removeUploadedFile,
} from "../../config/multer.js";
import type {
  CreateUserData,
  UpdateProfileData,
  UpdateUserData,
} from "./user.schema.js";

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

export const withPremium = <
  T extends { subscriptions: unknown[]; profileImageKey?: string | null },
>(
  user: T,
) => {
  const { subscriptions, profileImageKey, ...rest } = user;
  const subscription = subscriptions[0] ?? null;

  return {
    ...rest,
    profileImageUrl: profileImageKey ? getUploadUrl(profileImageKey) : null,
    isPremium: subscription !== null,
    subscription,
  };
};

// export const getUsers = async () => {
//   return prisma.user.findMany({
//     orderBy: {
//       createdAt: "desc",
//     },
//   });
// };

export const getUsers = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
) => {
  const skip = (page - 1) * limit;

  const where = {
    appId,
    ...(search && {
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
    }),
  };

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
        refreshToken: true,
        refreshTokenExpiresAt: true,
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

export const getUserById = async (appId: string, id: string) => {
  const result = await prisma.user.findUnique({
    where: {
      id,
      appId,
    },
    omit: {
      accessToken: true,
      refreshToken: true,
      refreshTokenExpiresAt: true,
    },
    include: activeSubscriptionInclude(),
  });

  return result && withPremium(result);
};

export const createUser = async (appId: string, data: CreateUserData) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      appId_phone: { appId, phone: data.phone },
    },
  });

  if (existingUser) {
    throw new AppError(409, "Phone number already in use");
  }

  const result = await prisma.user.create({
    data: {
      ...data,
      appId,
      profileComplete: true,
    },
    omit: {
      accessToken: true,
      refreshToken: true,
      refreshTokenExpiresAt: true,
    },
    include: activeSubscriptionInclude(),
  });

  return withPremium(result);
};

export const updateUser = async (appId: string, id: string, data: UpdateUserData) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  if (data.phone && data.phone !== user.phone) {
    const phoneTaken = await prisma.user.findUnique({
      where: {
        appId_phone: { appId, phone: data.phone },
      },
    });

    if (phoneTaken) {
      throw new AppError(409, "Phone number already in use");
    }
  }

  const result = await prisma.user.update({
    where: {
      id,
      appId,
    },
    omit: {
      accessToken: true,
      refreshToken: true,
      refreshTokenExpiresAt: true,
    },
    include: activeSubscriptionInclude(),
    data,
  });

  return withPremium(result);
};

export const toggleStatus = async (appId: string, id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  const result = await prisma.user.update({
    where: {
      id,
      appId,
    },
    omit: {
      accessToken: true,
      refreshToken: true,
      refreshTokenExpiresAt: true,
    },
    include: activeSubscriptionInclude(),
    data: {
      isActive: !user.isActive,
    },
  });

  return withPremium(result);
};

export const resetDevice = async (appId: string, id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  const result = await prisma.user.update({
    where: {
      id,
      appId,
    },
    omit: {
      accessToken: true,
      refreshToken: true,
      refreshTokenExpiresAt: true,
    },
    include: activeSubscriptionInclude(),
    data: {
      deviceId: null,
      // End the old device's session so it can't keep using the account
      accessToken: null,
      refreshToken: null,
      refreshTokenExpiresAt: null,
    },
  });

  return withPremium(result);
};

export const deleteUser = async (appId: string, id: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found");
  }

  await prisma.user.delete({
    where: {
      id,
      appId,
    },
  });

  if (user.profileImageKey) {
    await removeUploadedFile(user.profileImageKey);
  }
};

export const updateProfile = async (
  id: string,
  data: UpdateProfileData,
  image?: Express.Multer.File,
) => {
  const newImageKey = image ? getImageKey(image) : undefined;
  const { removeProfileImage, ...fields } = data;

  if (!image && !removeProfileImage && Object.keys(fields).length === 0) {
    throw new AppError(400, "At least one field is required");
  }

  let updated;

  try {
    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw new AppError(404, "User not found");
    }

    const profileImageKey = newImageKey
      ? newImageKey
      : removeProfileImage
        ? null
        : undefined;

    updated = await prisma.user.update({
      where: { id },
      omit: { accessToken: true, refreshToken: true, refreshTokenExpiresAt: true },
      include: activeSubscriptionInclude(),
      data: { ...fields, profileImageKey },
    });

    if (user.profileImageKey && user.profileImageKey !== updated.profileImageKey) {
      await removeUploadedFile(user.profileImageKey);
    }
  } catch (error) {
    // The new image is already in R2; drop it if it never got referenced.
    if (newImageKey && !updated) {
      await removeUploadedFile(newImageKey);
    }

    throw error;
  }

  return withPremium(updated);
};
