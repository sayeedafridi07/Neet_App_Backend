import prisma from "../../config/prisma.js";
import { trackUserActivity } from "../../utils/activity.js";
import { AppError } from "../../utils/app-error.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import * as msg91 from "../../utils/msg91.js";
import { removeToken } from "../notification/notification.service.js";

const ACCESS_TOKEN_TTL = "15m";
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Only the hash is stored, so a leaked database can't be used to log in
const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

// New access + refresh token pair; the caller saves the returned db fields
const createTokens = (payload: object) => {
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET as string, {
    expiresIn: ACCESS_TOKEN_TTL,
  });
  const refreshToken = crypto.randomBytes(48).toString("hex");

  return {
    tokens: { accessToken, refreshToken },
    data: {
      accessToken,
      refreshToken: hashToken(refreshToken),
      refreshTokenExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  };
};

const clearedSession = {
  accessToken: null,
  refreshToken: null,
  refreshTokenExpiresAt: null,
};

export const adminLogin = async (email: string, password: string) => {
  try {
    const admin = await prisma.admin.findUnique({
      where: {
        email,
      },
    });

    if (!admin) {
      throw new AppError(401, "Invalid credentials");
    }

    if (!admin.isActive) {
      throw new AppError(403, "Account disabled");
    }

    const isValid = await bcrypt.compare(password, admin.password);

    if (!isValid) {
      throw new AppError(401, "Invalid credentials");
    }

    const { tokens, data } = createTokens({
      userId: admin.id,
      email: admin.email,
      type: admin.role,
    });

    await prisma.admin.update({
      where: { id: admin.id },
      data,
    });

    return {
      ...tokens,
      user: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    };
  } catch (error) {
    throw error;
  }
};

export const adminLogout = async (adminId: string) => {
  try {
    await prisma.admin.update({
      where: { id: adminId },
      data: clearedSession,
    });
  } catch (error) {
    throw error;
  }
};

export const logout = async (userId: string) => {
  try {
    // Stop pushes to this device once the student logs out
    await removeToken(userId);

    await prisma.user.update({
      where: { id: userId },
      data: clearedSession,
    });
  } catch (error) {
    throw error;
  }
};

export const sendOtp = async (phone: string) => {
  const reqId = await msg91.sendOtp(phone);
  return { reqId };
};

export const verifyOtp = async (
  appId: string,
  otp: string,
  deviceId: string,
  reqId: string,
) => {
  // throws 401 on invalid/expired OTP
  const msg91Token = await msg91.verifyOtp(reqId, otp);
  const phone = await msg91.verifyAccessToken(msg91Token);

  let user = await prisma.user.findUnique({
    where: { appId_phone: { appId, phone } },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        appId,
        phone,
        lastActiveAt: new Date(),
      },
    });
  } else {
    if (!user.isActive) {
      throw new AppError(403, "Account disabled");
    }

    if (user.deviceId && user.deviceId !== deviceId) {
      throw new AppError(
        403,
        "Device mismatch. Please log in from your registered device.",
      );
    }

    user = await prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        // Users who haven't registered yet get their device bound in register
        deviceId:
          user.deviceId ?? (user.profileComplete ? deviceId : undefined),
        lastActiveAt: new Date(),
      },
    });
  }

  trackUserActivity(user.id, user.appId);

  const { tokens, data } = createTokens({
    userId: user.id,
    phone: user.phone,
    type: "STUDENT",
  });

  user = await prisma.user.update({
    where: {
      id: user.id,
    },
    data,
  });

  return {
    ...tokens,
    user: {
      id: user.id,
      phone: user.phone,
      name: user.name,
      targetYear: user.targetYear,
      city: user.city,
      schoolName: user.schoolName,
      profileComplete: user.profileComplete,
    },
  };
};

// Swaps a valid refresh token for a new token pair. The old refresh token
// stops working, so a stolen one can be used at most once.
export const refresh = async (refreshToken: string, deviceId?: string) => {
  const hash = hashToken(refreshToken);
  const now = new Date();

  const user = await prisma.user.findUnique({ where: { refreshToken: hash } });

  if (user) {
    if (!user.refreshTokenExpiresAt || user.refreshTokenExpiresAt < now) {
      throw new AppError(401, "Session expired");
    }

    if (!user.isActive) {
      throw new AppError(401, "Account disabled");
    }

    if (user.deviceId && user.deviceId !== deviceId) {
      throw new AppError(401, "Unauthorized device detected");
    }

    const { tokens, data } = createTokens({
      userId: user.id,
      phone: user.phone,
      type: "STUDENT",
    });

    // Matching on the old hash makes two refreshes racing with one token
    // produce a single winner
    const { count } = await prisma.user.updateMany({
      where: { id: user.id, refreshToken: hash },
      data,
    });

    if (!count) {
      throw new AppError(401, "Session expired");
    }

    return tokens;
  }

  const admin = await prisma.admin.findUnique({
    where: { refreshToken: hash },
  });

  if (!admin || !admin.refreshTokenExpiresAt || admin.refreshTokenExpiresAt < now) {
    throw new AppError(401, "Session expired");
  }

  if (!admin.isActive) {
    throw new AppError(401, "Account disabled");
  }

  const { tokens, data } = createTokens({
    userId: admin.id,
    email: admin.email,
    type: admin.role,
  });

  const { count } = await prisma.admin.updateMany({
    where: { id: admin.id, refreshToken: hash },
    data,
  });

  if (!count) {
    throw new AppError(401, "Session expired");
  }

  return tokens;
};

export const register = async (
  userId: string,
  name: string,
  targetYear?: number,
  city?: string,
  schoolName?: string,
  deviceId?: string,
) => {
  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        name,
        targetYear,
        city,
        schoolName,
        deviceId,
        profileComplete: true,
      },
    });

    return {
      id: user.id,
      phone: user.phone,
      name: user.name,
      targetYear: user.targetYear,
      city: user.city,
      schoolName: user.schoolName,
      profileComplete: user.profileComplete,
    };
  } catch (error) {
    throw error;
  }
};
