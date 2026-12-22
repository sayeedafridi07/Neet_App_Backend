import type { Request, Response, NextFunction } from "express";
import * as keywordRevisionService from "./keyword-revision.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import {
  getKeywordRevisionsSchema,
  getStudentKeywordRevisionsSchema,
  importKeywordRevisionsSchema,
  type BulkDeleteKeywordRevisionsData,
  type BulkUpdateKeywordRevisionStatusData,
} from "./keyword-revision.schema.js";
import { AppError } from "../../utils/app-error.js";
import {
  IMAGE_FIELD_NAME,
  discardUploadedFiles,
  getDocumentKind,
  getUploadedFile,
} from "../../config/multer.js";

export const getKeywordRevisions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getKeywordRevisionsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search, chapterId, classId, subjectId } = query.data;

    // Students only see active keyword revisions; admins see everything
    const isActive = req.auth?.type === "STUDENT" ? true : undefined;

    const result = await keywordRevisionService.getKeywordRevisions(
      req.appId!,
      page,
      limit,
      search,
      chapterId,
      classId,
      subjectId,
      isActive,
    );

    return sendResponse(res, 200, true, "Keyword revisions retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getKeywordRevisionById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const keywordRevision = await keywordRevisionService.getKeywordRevisionById(
      req.appId!,
      req.params.id,
      req.auth?.type === "STUDENT",
    );

    if (!keywordRevision) {
      return sendResponse(res, 404, true, "Keyword revision not found");
    }

    return sendResponse(res, 200, true, "Keyword revision retrieved successfully", keywordRevision);
  } catch (error) {
    next(error);
  }
};

export const createKeywordRevision = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const keywordRevision = await keywordRevisionService.createKeywordRevision(
      req.appId!,
      req.body,
      getUploadedFile(req, IMAGE_FIELD_NAME),
    );

    return sendResponse(res, 201, true, "Keyword revision created successfully", keywordRevision);
  } catch (error) {
    await discardUploadedFiles(req);
    next(error);
  }
};

export const updateKeywordRevision = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const keywordRevision = await keywordRevisionService.updateKeywordRevision(
      req.appId!,
      req.params.id,
      req.body,
      getUploadedFile(req, IMAGE_FIELD_NAME),
    );

    return sendResponse(res, 200, true, "Keyword revision updated successfully", keywordRevision);
  } catch (error) {
    await discardUploadedFiles(req);
    next(error);
  }
};

export const toggleStatus = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const keywordRevision = await keywordRevisionService.toggleStatus(req.appId!, req.params.id);

    return sendResponse(
      res,
      200,
      true,
      "Keyword revision status updated successfully",
      keywordRevision,
    );
  } catch (error) {
    next(error);
  }
};

export const deleteKeywordRevision = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await keywordRevisionService.deleteKeywordRevision(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "Keyword revision deleted successfully");
  } catch (error) {
    next(error);
  }
};

export const getStudentKeywordRevisions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getStudentKeywordRevisionsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { classId, subjectId } = query.data;

    const chapters = await keywordRevisionService.getStudentKeywordRevisions(
      req.appId!,
      classId,
      subjectId,
    );

    return sendResponse(
      res,
      200,
      true,
      "Keyword revisions retrieved successfully",
      chapters,
    );
  } catch (error) {
    next(error);
  }
};

export const importKeywordRevisions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'Upload a .docx or .xlsx file as "file"');
    }

    const kind = getDocumentKind(req.file.mimetype, req.file.originalname);

    if (!kind) {
      throw new AppError(415, "Only .docx and .xlsx files are supported");
    }

    const body = importKeywordRevisionsSchema.safeParse(req.body);

    if (!body.success) {
      return sendValidationError(res, body.error);
    }

    const { chapterId } = body.data;

    const result = await keywordRevisionService.importKeywordRevisions(
      req.appId!,
      chapterId,
      req.file.buffer,
      kind,
    );

    return sendResponse(
      res,
      201,
      true,
      result.skipped.length
        ? `${result.imported} of ${result.total} keyword(s) imported, ${result.skipped.length} skipped`
        : `${result.imported} of ${result.total} keyword(s) imported successfully`,
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { ids, isActive } = req.body as BulkUpdateKeywordRevisionStatusData;

    const result = await keywordRevisionService.bulkUpdateStatus(req.appId!, ids, isActive);

    return sendResponse(
      res,
      200,
      true,
      `${result.updated} keyword revision(s) ${isActive ? "activated" : "deactivated"}`,
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const bulkDeleteKeywordRevisions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { ids } = req.body as BulkDeleteKeywordRevisionsData;

    const result = await keywordRevisionService.bulkDeleteKeywordRevisions(req.appId!, ids);

    return sendResponse(
      res,
      200,
      true,
      `${result.deleted} keyword revision(s) deleted successfully`,
      result,
    );
  } catch (error) {
    next(error);
  }
};
