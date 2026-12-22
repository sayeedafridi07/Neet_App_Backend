import prisma from "../../config/prisma.js";
import { trackUserActivity } from "../../utils/activity.js";
import { AppError } from "../../utils/app-error.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import * as msg91 from "../../utils/msg91.js";
import { removeToken } from "../notification/notification.service.js";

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

    const token = jwt.sign(
      { userId: admin.id, email: admin.email, type: admin.role },
      process.env.JWT_SECRET as string,
    );

    await prisma.admin.update({
      where: { id: admin.id },
      data: { accessToken: token },
    });

    return {
      accessToken: token,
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
      data: { accessToken: null },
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
      data: { accessToken: null },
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

  const token = jwt.sign(
    {
      userId: user.id,
      phone: user.phone,
      type: "STUDENT",
    },
    process.env.JWT_SECRET as string,
  );

  user = await prisma.user.update({
    where: {
      id: user.id,
    },
    data: {
      accessToken: token,
    },
  });

  return {
    accessToken: token,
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
