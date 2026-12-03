import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { sendValidationError } from "../utils/response.js";
import { discardUploadedFiles } from "../config/multer.js";

export const validate = (schema: ZodType) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      // multipart uploads are written to disk before this runs, so a rejected
      // payload would otherwise leave the file behind unreferenced
      void discardUploadedFiles(req);

      return sendValidationError(res, result.error);
    }

    req.body = result.data;

    next();
  };
};
