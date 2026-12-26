import type { NextFunction, Request, Response } from "express";

import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../utils/app-error.js";
import { sendResponse } from "../utils/response.js";

// Turns database errors a client can act on into a proper response. Anything
// else returns null and stays a 500.
const fromPrismaError = (error: unknown, method: string): AppError | null => {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;

  // Unique constraint
  if (error.code === "P2002") {
    return new AppError(409, "A record with these details already exists");
  }

  // onDelete: Restrict. Newer Postgres versions report it as 23001, which
  // Prisma doesn't map to P2003.
  const isRestricted = error.message.includes("Code: `23001`");

  // Foreign key: on delete the record is still referenced, otherwise the
  // request points at a record that doesn't exist
  if (isRestricted || error.code === "P2003") {
    return isRestricted || method === "DELETE"
      ? new AppError(409, "This record is in use and cannot be deleted")
      : new AppError(409, "A related record does not exist");
  }

  // Record to update, delete or read is missing
  if (error.code === "P2025") {
    return new AppError(404, "Record not found");
  }

  return null;
};

export const errorMiddleware = (
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  console.error("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.error("❌ SERVER ERROR");
  console.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  console.error("📅 Time:", new Date().toISOString());
  console.error("📌 Method:", req.method);
  console.error("📌 URL:", req.originalUrl);
  console.error("📌 IP:", req.ip);

  if (Object.keys(req.params).length > 0) {
    console.error("📦 Params:", req.params);
  }

  if (Object.keys(req.query).length > 0) {
    console.error("🔍 Query:", req.query);
  }

  if (req.body && Object.keys(req.body).length > 0) {
    console.error("📨 Body:", req.body);
  }

  if (error instanceof AppError) {
    console.error("⚠️ AppError:", {
      statusCode: error.statusCode,
      message: error.message,
    });
  } else if (error instanceof Error) {
    console.error("⚠️ Error:", {
      name: error.name,
      message: error.message,
      stack: error.stack,
    });
  } else {
    console.error("⚠️ Unknown Error:", error);
  }

  console.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  const clientError =
    error instanceof AppError ? error : fromPrismaError(error, req.method);

  if (clientError) {
    return sendResponse(
      res,
      clientError.statusCode,
      false,
      clientError.message,
    );
  }

  return sendResponse(
    res,
    500,
    false,
    "Oops! Something went wrong.",
  );
};