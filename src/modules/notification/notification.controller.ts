import type { Request, Response, NextFunction } from "express";
import type { User } from "../../generated/prisma/client.js";
import * as notificationService from "./notification.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import {
  getMyNotificationsSchema,
  getNotificationsSchema,
} from "./notification.schema.js";

// Student

export const registerToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await notificationService.registerToken(
      req.user as User,
      req.body.fcmToken,
    );

    return sendResponse(res, 200, true, "FCM token registered successfully");
  } catch (error) {
    next(error);
  }
};

export const removeToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await notificationService.removeToken(req.user.id);

    return sendResponse(res, 200, true, "FCM token removed successfully");
  } catch (error) {
    next(error);
  }
};

export const getMyNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getMyNotificationsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await notificationService.getMyNotifications(
      req.user as User,
      query.data,
    );

    return sendResponse(
      res,
      200,
      true,
      "Notifications retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const getUnreadCount = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await notificationService.getUnreadCount(req.user as User);

    return sendResponse(
      res,
      200,
      true,
      "Unread count retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await notificationService.markAsRead(req.user as User, req.params.id);

    return sendResponse(res, 200, true, "Notification marked as read");
  } catch (error) {
    next(error);
  }
};

export const markAllAsRead = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await notificationService.markAllAsRead(req.user as User);

    return sendResponse(
      res,
      200,
      true,
      "All notifications marked as read",
      result,
    );
  } catch (error) {
    next(error);
  }
};

// Admin

export const createNotification = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const notification = await notificationService.createNotification(
      req.appId!,
      req.body,
    );

    return sendResponse(
      res,
      201,
      true,
      notification.status === "SCHEDULED"
        ? "Notification scheduled successfully"
        : "Notification sent successfully",
      notification,
    );
  } catch (error) {
    next(error);
  }
};

export const getNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getNotificationsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await notificationService.getNotifications(req.appId!, query.data);

    return sendResponse(
      res,
      200,
      true,
      "Notifications retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const cancelNotification = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const notification = await notificationService.cancelNotification(
      req.appId!,
      req.params.id,
    );

    return sendResponse(
      res,
      200,
      true,
      "Notification cancelled successfully",
      notification,
    );
  } catch (error) {
    next(error);
  }
};

export const retryNotification = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const notification = await notificationService.retryNotification(
      req.appId!,
      req.params.id,
    );

    return sendResponse(
      res,
      200,
      true,
      "Notification retried",
      notification,
    );
  } catch (error) {
    next(error);
  }
};
