import type { Request, Response, NextFunction } from "express";
import * as chapterService from "./chapter.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { getChapterSchema } from "./chapter.schema.js";

export const getChapters = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getChapterSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search, classId, subjectId } = query.data;

    const result = await chapterService.getChapters(
      req.appId!,
      page,
      limit,
      search,
      classId,
      subjectId,
    );

    return sendResponse(res, 200, true, "Chapters retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getChapterById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const chapter = await chapterService.getChapterById(
      req.appId!,
      req.params.id,
    );

    if (!chapter) {
      return sendResponse(res, 404, true, "Chapter not found");
    }

    return sendResponse(res, 200, true, "Chapter retrieved successfully", chapter);
  } catch (error) {
    next(error);
  }
};

export const getChapterBySlug = async (
  req: Request<{ slug: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const chapter = await chapterService.getChapterBySlug(
      req.appId!,
      req.params.slug,
    );

    if (!chapter) {
      return sendResponse(res, 404, true, "Chapter not found");
    }

    return sendResponse(res, 200, true, "Chapter retrieved successfully", chapter);
  } catch (error) {
    next(error);
  }
};

export const createChapter = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const chapter = await chapterService.createChapter(req.appId!, req.body);

    return sendResponse(res, 201, true, "Chapter created successfully", chapter);
  } catch (error) {
    next(error);
  }
};

export const updateChapter = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const chapter = await chapterService.updateChapter(
      req.appId!,
      req.params.id,
      req.body,
    );

    return sendResponse(res, 200, true, "Chapter updated successfully", chapter);
  } catch (error) {
    next(error);
  }
};

export const deleteChapter = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await chapterService.deleteChapter(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Chapter deleted successfully");
  } catch (error) {
    next(error);
  }
};
