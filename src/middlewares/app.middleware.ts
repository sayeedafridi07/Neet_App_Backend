import type { NextFunction, Request, Response } from "express";

import prisma from "../config/prisma.js";
import type { User } from "../generated/prisma/client.js";
import { AppError } from "../utils/app-error.js";

// Sets req.appId, the app this request works on. Must run after authMiddleware.
export const appMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.auth) {
      throw new AppError(401, "Authentication required");
    }

    const { userId, type } = req.auth;

    const slug = req.headers["x-app"];

    if (type !== "STUDENT" && (typeof slug !== "string" || !slug)) {
      throw new AppError(400, "x-app header is required");
    }

    // Students belong to one app, so the header is ignored for them
    const app = await prisma.app.findUnique({
      where:
        type === "STUDENT"
          ? { id: (req.user as User).appId }
          : { slug: slug as string },
    });

    if (!app) {
      throw new AppError(404, "App not found");
    }

    if (!app.isActive) {
      throw new AppError(403, "App is inactive");
    }

    // ADMIN can only use the apps assigned to them
    if (type === "ADMIN") {
      const access = await prisma.adminAppAccess.findUnique({
        where: { adminId_appId: { adminId: userId, appId: app.id } },
      });

      if (!access) {
        throw new AppError(403, "You don't have access to this app");
      }
    }

    req.appId = app.id;

    next();
  } catch (error) {
    next(error);
  }
};
