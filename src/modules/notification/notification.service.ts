import type { Prisma, User } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
import messaging from "../../config/firebase.js";
import { AppError } from "../../utils/app-error.js";
import {
  DEFAULT_TOPIC,
  NOTIFICATION_TOPICS,
  type CreateNotificationData,
  type GetMyNotificationsQuery,
  type GetNotificationsQuery,
} from "./notification.schema.js";

// A send stuck in PROCESSING longer than this was interrupted (crash/restart)
const STALE_PROCESSING_MS = 10 * 60 * 1000;

// FCM errors meaning the token will never work again
const INVALID_TOKEN_ERRORS = [
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
];

const getErrorCode = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : undefined;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// ─── FCM token ──────────────────────────────────────────────────────────────

const subscribeToTopics = async (token: string) => {
  if (!messaging) return;

  for (const topic of NOTIFICATION_TOPICS) {
    await messaging.subscribeToTopic(token, topic);
  }
};

const unsubscribeFromTopics = async (token: string) => {
  if (!messaging) return;

  for (const topic of NOTIFICATION_TOPICS) {
    await messaging.unsubscribeFromTopic(token, topic);
  }
};

// Handles first registration and token refresh (single device per user)
export const registerToken = async (user: User, fcmToken: string) => {
  const oldToken = user.fcmToken;

  if (oldToken !== fcmToken) {
    await prisma.$transaction([
      // A token belongs to one device, so detach it from any previous account
      prisma.user.updateMany({
        where: { fcmToken, NOT: { id: user.id } },
        data: { fcmToken: null },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { fcmToken },
      }),
    ]);
  }

  try {
    if (oldToken && oldToken !== fcmToken) {
      await unsubscribeFromTopics(oldToken);
    }

    // Idempotent on FCM's side, so re-subscribing an unchanged token is fine
    await subscribeToTopics(fcmToken);
  } catch (error) {
    console.error("Failed to update FCM topic subscriptions", error);
  }
};

export const removeToken = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { fcmToken: true },
  });

  if (!user?.fcmToken) return;

  await prisma.user.update({
    where: { id: userId },
    data: { fcmToken: null },
  });

  try {
    await unsubscribeFromTopics(user.fcmToken);
  } catch (error) {
    console.error("Failed to unsubscribe FCM token from topics", error);
  }
};

// ─── Sending ────────────────────────────────────────────────────────────────

/**
 * Sends a PENDING or SCHEDULED notification. The status is claimed atomically
 * (-> PROCESSING) first, so concurrent callers can never send it twice.
 */
export const dispatchNotification = async (id: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, status: { in: ["PENDING", "SCHEDULED"] } },
    data: { status: "PROCESSING" },
  });

  if (count === 0) return;

  const notification = await prisma.notification.findUniqueOrThrow({
    where: { id },
    include: { user: { select: { fcmToken: true } } },
  });

  const token = notification.user?.fcmToken;

  try {
    // The in-app list is the source of truth, so a notification that can't be
    // pushed is still marked SENT and shown in the student's list
    let skipped: string | null = null;

    if (!messaging) {
      skipped = "Push skipped: Firebase is not configured";
    } else if (notification.targetType === "USER" && !token) {
      skipped = "Push skipped: user has no FCM token";
    } else {
      await messaging.send({
        ...(notification.targetType === "TOPIC"
          ? { topic: notification.topic! }
          : { token: token! }),
        notification: {
          title: notification.title,
          body: notification.body,
          imageUrl: notification.imageUrl ?? undefined,
        },
        data: {
          ...((notification.data as Record<string, string> | null) ?? {}),
          notificationId: notification.id,
        },
      });
    }

    await prisma.notification.update({
      where: { id },
      data: { status: "SENT", sentAt: new Date(), error: skipped },
    });
  } catch (error) {
    if (token && INVALID_TOKEN_ERRORS.includes(getErrorCode(error) ?? "")) {
      await prisma.user.updateMany({
        where: { fcmToken: token },
        data: { fcmToken: null },
      });
    }

    await prisma.notification.update({
      where: { id },
      data: { status: "FAILED", error: getErrorMessage(error) },
    });
  }
};

// Called by the cron job every minute
export const processScheduledNotifications = async () => {
  // Sends interrupted mid-way can't be known to have reached FCM, so they are
  // failed instead of resent; an admin can retry them
  await prisma.notification.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: new Date(Date.now() - STALE_PROCESSING_MS) },
    },
    data: { status: "FAILED", error: "Interrupted while sending" },
  });

  const due = await prisma.notification.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { scheduledAt: "asc" },
    take: 100,
  });

  for (const { id } of due) {
    await dispatchNotification(id);
  }
};

// ─── Admin ──────────────────────────────────────────────────────────────────

export const createNotification = async (data: CreateNotificationData) => {
  if (data.userId) {
    const user = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { id: true },
    });

    if (!user) {
      throw new AppError(404, "User not found");
    }
  }

  const notification = await prisma.notification.create({
    data: {
      title: data.title,
      body: data.body,
      imageUrl: data.imageUrl,
      data: data.data,
      targetType: data.targetType,
      topic: data.topic,
      userId: data.userId,
      status: data.scheduledAt ? "SCHEDULED" : "PENDING",
      scheduledAt: data.scheduledAt,
    },
  });

  if (data.scheduledAt) {
    return notification;
  }

  await dispatchNotification(notification.id);

  return prisma.notification.findUniqueOrThrow({
    where: { id: notification.id },
  });
};

export const getNotifications = async ({
  page,
  limit,
  targetType,
  status,
}: GetNotificationsQuery) => {
  const skip = (page - 1) * limit;

  const where: Prisma.NotificationWhereInput = {
    targetType,
    status,
  };

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        _count: {
          select: {
            reads: true,
          },
        },
      },
    }),

    prisma.notification.count({
      where,
    }),
  ]);

  return {
    notifications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const cancelNotification = async (id: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, status: "SCHEDULED" },
    data: { status: "CANCELLED" },
  });

  if (count === 0) {
    throw new AppError(400, "Only scheduled notifications can be cancelled");
  }

  return prisma.notification.findUniqueOrThrow({
    where: { id },
  });
};

export const retryNotification = async (id: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, status: "FAILED" },
    data: { status: "PENDING", error: null },
  });

  if (count === 0) {
    throw new AppError(400, "Only failed notifications can be retried");
  }

  await dispatchNotification(id);

  return prisma.notification.findUniqueOrThrow({
    where: { id },
  });
};

// ─── Automated ──────────────────────────────────────────────────────────────

/**
 * Fire-and-forget broadcast to all students. Never throws, so a failed
 * notification can't break the request that triggered it.
 */
export const notifyAllStudents = (
  title: string,
  body: string,
  data?: Record<string, string>,
) => {
  createNotification({
    title,
    body,
    data,
    targetType: "TOPIC",
    topic: DEFAULT_TOPIC,
  }).catch((error) => {
    console.error("Failed to send broadcast notification", error);
  });
};

// ─── Student ────────────────────────────────────────────────────────────────

// Notifications a student may see: their own, plus broadcasts on eligible
// topics sent after they joined
const visibleTo = (
  user: Pick<User, "id" | "createdAt">,
): Prisma.NotificationWhereInput => ({
  status: "SENT",
  OR: [
    {
      targetType: "USER",
      userId: user.id,
    },
    {
      targetType: "TOPIC",
      topic: { in: [...NOTIFICATION_TOPICS] },
      sentAt: { gte: user.createdAt },
    },
  ],
});

const unreadBy = (userId: string): Prisma.NotificationWhereInput => ({
  reads: { none: { userId } },
});

export const getMyNotifications = async (
  user: User,
  { page, limit }: GetMyNotificationsQuery,
) => {
  const skip = (page - 1) * limit;
  const where = visibleTo(user);

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        sentAt: "desc",
      },
      select: {
        id: true,
        title: true,
        body: true,
        imageUrl: true,
        data: true,
        sentAt: true,
        reads: {
          where: { userId: user.id },
          select: { readAt: true },
        },
      },
    }),

    prisma.notification.count({
      where,
    }),
  ]);

  return {
    notifications: notifications.map(({ reads, ...notification }) => ({
      ...notification,
      isRead: reads.length > 0,
      readAt: reads[0]?.readAt ?? null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getUnreadCount = async (user: User) => {
  const count = await prisma.notification.count({
    where: {
      AND: [visibleTo(user), unreadBy(user.id)],
    },
  });

  return { count };
};

export const markAsRead = async (user: User, id: string) => {
  const notification = await prisma.notification.findFirst({
    where: {
      AND: [{ id }, visibleTo(user)],
    },
    select: { id: true },
  });

  if (!notification) {
    throw new AppError(404, "Notification not found");
  }

  // skipDuplicates keeps repeated calls idempotent
  await prisma.notificationRead.createMany({
    data: [{ notificationId: id, userId: user.id }],
    skipDuplicates: true,
  });
};

export const markAllAsRead = async (user: User) => {
  const unread = await prisma.notification.findMany({
    where: {
      AND: [visibleTo(user), unreadBy(user.id)],
    },
    select: { id: true },
  });

  const { count } = await prisma.notificationRead.createMany({
    data: unread.map(({ id }) => ({ notificationId: id, userId: user.id })),
    skipDuplicates: true,
  });

  return { updated: count };
};
