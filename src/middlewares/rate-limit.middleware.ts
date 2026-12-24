import type { Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { sendResponse } from "../utils/response.js";

// Counts are kept in memory, which is fine while we run a single instance
const limiter = (windowMinutes: number, limit: number, message: string, keyGenerator?: (req: Request) => string) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(keyGenerator && { keyGenerator }),
    handler: (_req: Request, res: Response) => sendResponse(res, 429, false, message),
  });

const TOO_MANY = "Too many requests, please try again later";

// Every API request, per IP
export const globalLimiter = limiter(1, 100, TOO_MANY);

// Each OTP costs an SMS: limit per IP, and per phone so one number can't be spammed from many IPs
export const sendOtpIpLimiter = limiter(10, 500, "Too many OTP requests, please try again later");
export const sendOtpPhoneLimiter = limiter(
  10,
  300,
  "Too many OTP requests for this number, please try again later",
  // Runs after validation, so body.phone is a valid number
  (req) => `phone:${req.headers["x-app"] ?? ""}:${req.body.phone}`,
);

// Slows down OTP guessing
export const verifyOtpLimiter = limiter(10, 10, "Too many attempts, please try again later");

// Slows down password guessing
export const adminLoginLimiter = limiter(15, 5, "Too many login attempts, please try again later");


// globalLimiter: 100 calls per 1 minute
// sendOtpIpLimiter: 5 calls per 10 minutes
// sendOtpPhoneLimiter: 3 calls per 10 minutes
// verifyOtpLimiter: 10 calls per 10 minutes
// adminLoginLimiter: 5 calls per 15 minutes