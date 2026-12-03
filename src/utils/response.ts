import type { Response } from "express";
import type { ZodError } from "zod";

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  error: unknown | null;
}

export const sendResponse = <T>(
  res: Response,
  statusCode: number,
  success: boolean,
  message: string,
  data: T | null = null,
  error: unknown | null = null,
) => {
  const response: ApiResponse<T> = {
    success,
    message,
    data,
    error,
  };

  return res.status(statusCode).json(response);
};

// 400 response for a failed Zod safeParse (query, body or params)
export const sendValidationError = (res: Response, error: ZodError) =>
  sendResponse(
    res,
    400,
    false,
    "Validation failed",
    null,
    error.issues.map((issue) => ({
      field: issue.path[0],
      message: issue.message,
    })),
  );
