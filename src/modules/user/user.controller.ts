import type { Request, Response, NextFunction } from "express";
import * as userService from "./user.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { getUsersSchema } from "./user.schema.js";
import { getUploadedFile, IMAGE_FIELD_NAME } from "../../config/multer.js";

// export const getUsers = async (
//   req: Request,
//   res: Response,
//   next: NextFunction,
// ) => {
//   try {
//     const users = await userService.getUsers();

//     return sendResponse(res, 200, true, "Users retrieved successfully", users);
//   } catch (error) {
//     next(error);
//   }
// };

// export const getUsers = async (
//   req: Request,
//   res: Response,
//   next: NextFunction,
// ) => {
//   try {
//     const page = Math.max(Number(req.query.page) || 1, 1);

//     const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);

//     const search =
//       typeof req.query.search === "string"
//         ? req.query.search.trim()
//         : undefined;

//     const result = await userService.getUsers(page, limit, search);

//     return sendResponse(res, 200, true, "Users retrieved successfully", result);
//   } catch (error) {
//     next(error);
//   }
// };

export const getUsers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getUsersSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const { page, limit, search } = query.data;

    const result = await userService.getUsers(req.appId!, page, limit, search);

    return sendResponse(res, 200, true, "Users retrieved successfully", result);
  } catch (error) {
    next(error);
  }
};

export const getUserById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.getUserById(req.appId!, req.params.id);

    if (!user) {
      return sendResponse(res, 404, true, "User not found");
    }

    return sendResponse(res, 200, true, "User retrieved successfully", user);
  } catch (error) {
    next(error);
  }
};

export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.createUser(req.appId!, req.body);

    return sendResponse(res, 201, true, "User created successfully", user);
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.updateUser(req.appId!, req.params.id, req.body);

    return sendResponse(res, 200, true, "User updated successfully", user);
  } catch (error) {
    next(error);
  }
};

export const toggleStatus = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.toggleStatus(req.appId!, req.params.id);

    return sendResponse(
      res,
      200,
      true,
      "User status updated successfully",
      user,
    );
  } catch (error) {
    next(error);
  }
};

export const resetDevice = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.resetDevice(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "User device reset successfully", user);
  } catch (error) {
    next(error);
  }
};

export const deleteUser = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    await userService.deleteUser(req.appId!, req.params.id);

    return sendResponse(res, 200, true, "User deleted successfully");
  } catch (error) {
    next(error);
  }
};

export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user;
    const profile = await userService.getUserById(user.appId, user.id);

    return sendResponse(res, 200, true, "User profile fetched successfully", {
      id: user.id,
      phone: user.phone,
      name: user.name,
      targetYear: user.targetYear,
      city: user.city,
      schoolName: user.schoolName,
      profileComplete: user.profileComplete,
      profileImageUrl: profile?.profileImageUrl ?? null,
      isPremium: profile?.isPremium ?? false,
      subscription: profile?.subscription ?? null,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMe = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await userService.updateProfile(
      req.user.id,
      req.body,
      getUploadedFile(req, IMAGE_FIELD_NAME),
    );

    return sendResponse(res, 200, true, "Profile updated successfully", {
      id: user.id,
      phone: user.phone,
      name: user.name,
      targetYear: user.targetYear,
      city: user.city,
      schoolName: user.schoolName,
      profileComplete: user.profileComplete,
      profileImageUrl: user.profileImageUrl,
      isPremium: user.isPremium,
      subscription: user.subscription,
    });
  } catch (error) {
    next(error);
  }
};
