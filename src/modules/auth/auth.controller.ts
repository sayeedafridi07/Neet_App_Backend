import type { NextFunction, Request, Response } from "express";
import { sendResponse } from "../../utils/response.js";
import { AppError } from "../../utils/app-error.js";
import * as authService from "./auth.service.js";

// Students are bound to one device, so login and registration must send its id
const getDeviceId = (req: Request): string => {
  const deviceId = req.headers["x-device-id"];

  if (typeof deviceId !== "string" || !deviceId.trim()) {
    throw new AppError(400, "x-device-id header is required");
  }

  return deviceId;
};

export const adminLogin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { email, password } = req.body;

    const result = await authService.adminLogin(email, password);

    return sendResponse(res, 200, true, "Logged in successfully", result);
  } catch (error) {
    next(error);
  }
};

export const adminLogout = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await authService.adminLogout(req.user?.id as string);
    return sendResponse(res, 200, true, "Logged out successfully");
  } catch (error) {
    next(error);
  }
};

export const logout = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await authService.logout(req.user?.id as string);
    return sendResponse(res, 200, true, "Logged out successfully");
  } catch (error) {
    next(error);
  }
};

// Public: the access token may already have expired. Students send
// x-device-id too, checked against their bound device
export const refresh = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { refreshToken } = req.body;
    const deviceId = req.headers["x-device-id"];

    const result = await authService.refresh(
      refreshToken,
      typeof deviceId === "string" ? deviceId : undefined,
    );

    return sendResponse(res, 200, true, "Token refreshed successfully", result);
  } catch (error) {
    next(error);
  }
};

export const sendOtp = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { phone } = req.body;

    const result = await authService.sendOtp(phone);

    return sendResponse(res, 200, true, "OTP sent successfully", result);
  } catch (error) {
    next(error);
  }
};

export const verifyOtp = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { otp, reqId } = req.body;
    const deviceId = getDeviceId(req);
    const result = await authService.verifyOtp(
      req.appId!,
      otp,
      deviceId,
      reqId,
    );

    return sendResponse(res, 200, true, "OTP verified successfully", result);
  } catch (error) {
    next(error);
  }
};

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name, targetYear, city, schoolName } = req.body;
    const deviceId = getDeviceId(req);
    const userId = req.user?.id as string;

    const result = await authService.register(
      userId,
      name,
      targetYear,
      city,
      schoolName,
      deviceId,
    );

    return sendResponse(res, 201, true, "User registered successfully", result);
  } catch (error) {
    next(error);
  }
};
