import type { Request, Response, NextFunction } from "express";
import * as subjectService from "./subject.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { getSubjectsSchema } from "./subject.schema.js";

export const getSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getSubjectsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search } = query.data;

    const result = await subjectService.getSubjects(
      req.appId!,
      page,
      limit,
      search,
      req.auth?.type === "STUDENT",
    );

    return sendResponse(res, 200, true, "Subjects retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getSubjectById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subject = await subjectService.getSubjectById(
      req.appId!,
      req.params.id,
      req.auth?.type === "STUDENT",
    );

    if (!subject) {
      return sendResponse(res, 404, true, "Subject not found");
    }

    return sendResponse(res, 200, true, "Subject retrieved successfully", subject);
  } catch (error) {
    next(error);
  }
};

export const createSubject = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subject = await subjectService.createSubject(req.appId!, req.body);

    return sendResponse(res, 201, true, "Subject created successfully", subject);
  } catch (error) {
    next(error);
  }
};

export const updateSubject = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const subject = await subjectService.updateSubject(
      req.appId!,
      req.params.id,
      req.body,
    );

    return sendResponse(res, 200, true, "Subject updated successfully", subject);
  } catch (error) {
    next(error);
  }
};

export const deleteSubject = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await subjectService.deleteSubject(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Subject deleted successfully");
  } catch (error) {
    next(error);
  }
};
