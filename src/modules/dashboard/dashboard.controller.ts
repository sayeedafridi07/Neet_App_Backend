import type { Request, Response, NextFunction } from "express";
import * as dashboardService from "./dashboard.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { activeUsersQuerySchema, userTrendsQuerySchema } from "./dashboard.schema.js";

export const getOverview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await dashboardService.getOverview(req.appId!);
    return sendResponse(res, 200, true, "Dashboard overview retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getUserTrends = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = userTrendsQuerySchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { year } = query.data;
    const result = await dashboardService.getUserTrends(req.appId!, year);
    return sendResponse(res, 200, true, "User trends retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getActiveUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = activeUsersQuerySchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { days, inactiveAfterDays } = query.data;
    const result = await dashboardService.getActiveUsers(req.appId!, days, inactiveAfterDays);
    return sendResponse(res, 200, true, "Active users retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};
