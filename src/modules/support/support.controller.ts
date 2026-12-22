import type { Request, Response, NextFunction } from "express";
import * as supportService from "./support.service.js";
import { sendResponse, sendValidationError } from "../../utils/response.js";
import { getTicketsSchema } from "./support.schema.js";

export const createTicket = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ticket = await supportService.createTicket(req.appId!, req.user.id, req.body);

    return sendResponse(
      res,
      201,
      true,
      "Support request submitted successfully",
      ticket,
    );
  } catch (error) {
    next(error);
  }
};

export const getMyTickets = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const tickets = await supportService.getMyTickets(req.user.id);

    return sendResponse(
      res,
      200,
      true,
      "Support requests retrieved successfully",
      tickets,
    );
  } catch (error) {
    next(error);
  }
};

export const getTickets = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = getTicketsSchema.safeParse(req.query);

    if (!query.success) {
      return sendValidationError(res, query.error);
    }

    const result = await supportService.getTickets(req.appId!, query.data);

    return sendResponse(
      res,
      200,
      true,
      "Support requests retrieved successfully",
      result,
    );
  } catch (error) {
    next(error);
  }
};

export const updateTicket = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ticket = await supportService.updateTicket(req.appId!, req.params.id, req.body);

    return sendResponse(
      res,
      200,
      true,
      "Support request updated successfully",
      ticket,
    );
  } catch (error) {
    next(error);
  }
};
