import type { Prisma, User } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
import messaging from "../../config/firebase.js";
import { AppError } from "../../utils/app-error.js";
import {
  type CreateNotificationData,
  type GetMyNotificationsQuery,
  type GetNotificationsQuery,
} from "./notification.schema.js";

// A send stuck in PROCESSING longer than this was interrupted (crash/restart)
const STALE_PROCESSING_MS = 10 * 60 * 1000; // 10 minutes

// FCM errors meaning the token will never work again
const INVALID_TOKEN_ERRORS = [
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
];

// Every student device subscribes to its app's slug (e.g. neet-gu), so a
// broadcast only reaches the students of one app
const getAppTopic = async (appId: string) => {
  const app = await prisma.app.findUniqueOrThrow({
    where: { id: appId },
    select: { slug: true },
  });

  return app.slug;
};

// ─── FCM token ──────────────────────────────────────────────────────────────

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

  if (!messaging) return;

  try {
    const topic = await getAppTopic(user.appId);

    if (oldToken && oldToken !== fcmToken) {
      await messaging.unsubscribeFromTopic(oldToken, topic);
    }

    // Idempotent on FCM's side, so re-subscribing an unchanged token is fine
    await messaging.subscribeToTopic(fcmToken, topic);
  } catch (error) {
    console.error("Failed to update FCM topic subscription", error);
  }
};

export const removeToken = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { fcmToken: true, app: { select: { slug: true } } },
  });

  if (!user?.fcmToken) return;

  await prisma.user.update({
    where: { id: userId },
    data: { fcmToken: null },
  });

  try {
    await messaging?.unsubscribeFromTopic(user.fcmToken, user.app.slug);
  } catch (error) {
    console.error("Failed to unsubscribe FCM token from topic", error);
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
  } catch (error: any) {
    if (token && INVALID_TOKEN_ERRORS.includes(error?.code)) {
      await prisma.user.updateMany({
        where: { fcmToken: token },
        data: { fcmToken: null },
      });
    }

    await prisma.notification.update({
      where: { id },
      data: { status: "FAILED", error: String(error?.message ?? error) },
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

export const createNotification = async (appId: string, data: CreateNotificationData) => {
  if (data.userId) {
    const user = await prisma.user.findUnique({
      where: { id: data.userId, appId },
      select: { id: true },
    });

    if (!user) {
      throw new AppError(404, "User not found");
    }
  }

  const topic =
    data.targetType === "TOPIC" ? await getAppTopic(appId) : undefined;

  const notification = await prisma.notification.create({
    data: {
      appId,
      title: data.title,
      body: data.body,
      imageUrl: data.imageUrl,
      data: data.data,
      targetType: data.targetType,
      topic,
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

export const getNotifications = async (appId: string, {
  page,
  limit,
  targetType,
  status,
}: GetNotificationsQuery) => {
  const skip = (page - 1) * limit;

  const where: Prisma.NotificationWhereInput = {
    appId,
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

export const cancelNotification = async (appId: string, id: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, appId, status: "SCHEDULED" },
    data: { status: "CANCELLED" },
  });

  if (count === 0) {
    throw new AppError(400, "Only scheduled notifications can be cancelled");
  }

  return prisma.notification.findUniqueOrThrow({
    where: { id },
  });
};

export const retryNotification = async (appId: string, id: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { id, appId, status: "FAILED" },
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
 * Broadcast to the students of every active app. Never throws, so a failure in
 * one app can't stop the others or break the caller.
 */
export const notifyAllStudents = async (
  title: string,
  body: string,
  data?: Record<string, string>,
) => {
  try {
    const apps = await prisma.app.findMany({
      where: { isActive: true },
      select: { id: true },
    });

    await Promise.all(
      apps.map((app) =>
        createNotification(app.id, {
          title,
          body,
          data,
          targetType: "TOPIC",
        }).catch((error) => {
          console.error("Failed to send broadcast notification", error);
        }),
      ),
    );
  } catch (error) {
    console.error("Failed to send broadcast notifications", error);
  }
};

// ─── Student ────────────────────────────────────────────────────────────────

// Notifications a student may see: their own, plus broadcasts to their app
// sent after they joined
const visibleTo = (
  user: Pick<User, "id" | "appId" | "createdAt">,
): Prisma.NotificationWhereInput => ({
  appId: user.appId,
  status: "SENT",
  OR: [
    {
      targetType: "USER",
      userId: user.id,
    },
    {
      targetType: "TOPIC",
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
    data: [{ appId: user.appId, notificationId: id, userId: user.id }],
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
    data: unread.map(({ id }) => ({
      appId: user.appId,
      notificationId: id,
      userId: user.id,
    })),
    skipDuplicates: true,
  });

  return { updated: count };
};
