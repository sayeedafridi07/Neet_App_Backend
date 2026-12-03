import type { Request, Response, NextFunction } from "express";
import * as analyticsService from "./analytics.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import {
  analyticsQuerySchema,
  chapterAnalyticsQuerySchema,
  trendsQuerySchema,
} from "./analytics.schema.js";

export const getOverview = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = analyticsQuerySchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await analyticsService.getOverview(req.auth!.userId, query.data);

    return sendResponse(
      res,
      200,
      true,
      "Analytics overview retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

// export const getSubjectAnalytics = async (
//   req: Request,
//   res: Response,
//   next: NextFunction,
// ) => {
//   try {
//     const query = analyticsQuerySchema.safeParse(req.query);

//     if (!query.success) {
//       return sendValidationError(res, query.error);
//     }

//     const result = await analyticsService.getSubjectAnalytics(req.auth!.userId, query.data);

//     return sendResponse(
//       res,
//       200,
//       true,
//       "Subject analytics retrieved successfully",
//       result,
//     );
//   } catch (error) {
//     next(error);
//   }
// };

// export const getChapterAnalytics = async (
//   req: Request,
//   res: Response,
//   next: NextFunction,
// ) => {
//   try {
//     const query = chapterAnalyticsQuerySchema.safeParse(req.query);

//     if (!query.success) {
//       return sendValidationError(res, query.error);
//     }

//     const result = await analyticsService.getChapterAnalytics(req.auth!.userId, query.data);

//     return sendResponse(
//       res,
//       200,
//       true,
//       "Chapter analytics retrieved successfully",
//       result,
//     );
//   } catch (error) {
//     next(error);
//   }
// };

// export const getTrends = async (
//   req: Request,
//   res: Response,
//   next: NextFunction,
// ) => {
//   try {
//     const query = trendsQuerySchema.safeParse(req.query);

//     if (!query.success) {
//       return sendValidationError(res, query.error);
//     }

//     const result = await analyticsService.getTrends(req.auth!.userId, query.data);

//     return sendResponse(
//       res,
//       200,
//       true,
//       "Performance trends retrieved successfully",
//       result,
//     );
//   } catch (error) {
//     next(error);
//   }
// };
