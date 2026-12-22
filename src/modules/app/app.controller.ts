import type { Request, Response, NextFunction } from "express";
import * as appService from "./app.service.js";
import { sendResponse } from "../../utils/response.js";

export const getApps = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, type } = req.auth!;

    const apps = await appService.getApps(userId, type);

    return sendResponse(res, 200, true, "Apps retrieved successfully", apps);
  } catch (error) {
    next(error);
  }
};

export const getAppById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId, type } = req.auth!;

    const app = await appService.getAppById(req.params.id, userId, type);

    return sendResponse(res, 200, true, "App retrieved successfully", app);
  } catch (error) {
    next(error);
  }
};

export const createApp = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const app = await appService.createApp(req.body);

    return sendResponse(res, 201, true, "App created successfully", app);
  } catch (error) {
    next(error);
  }
};

export const updateApp = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const app = await appService.updateApp(req.params.id, req.body);

    return sendResponse(res, 200, true, "App updated successfully", app);
  } catch (error) {
    next(error);
  }
};

export const toggleStatus = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const app = await appService.toggleStatus(req.params.id);

    return sendResponse(res, 200, true, "App status updated successfully", app);
  } catch (error) {
    next(error);
  }
};

export const deleteApp = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await appService.deleteApp(req.params.id);

    return sendResponse(res, 200, true, "App deleted successfully");
  } catch (error) {
    next(error);
  }
};
