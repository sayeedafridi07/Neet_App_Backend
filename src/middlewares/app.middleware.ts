import type { NextFunction, Request, Response } from "express";

import prisma from "../config/prisma.js";
import type { User } from "../generated/prisma/client.js";
import { AppError } from "../utils/app-error.js";

const getAppSlug = (req: Request) => {
  const slug = req.headers["x-app"];

  if (typeof slug !== "string" || !slug) {
    throw new AppError(400, "x-app header is required");
  }

  return slug;
};

const getActiveApp = async (where: { id: string } | { slug: string }) => {
  const app = await prisma.app.findUnique({ where });

  if (!app) {
    throw new AppError(404, "App not found");
  }

  if (!app.isActive) {
    throw new AppError(403, "App is inactive");
  }

  return app;
};

// Sets req.appId from the header on routes used before login (student OTP).
export const publicAppMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    const app = await getActiveApp({ slug: getAppSlug(req) });

    req.appId = app.id;

    next();
  } catch (error) {
    next(error);
  }
};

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

    // Students belong to one app, so the header is ignored for them
    const app = await getActiveApp(
      type === "STUDENT"
        ? { id: (req.user as User).appId }
        : { slug: getAppSlug(req) },
    );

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
