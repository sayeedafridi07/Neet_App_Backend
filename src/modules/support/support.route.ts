import { Router } from "express";

import {
  createTicket,
  getMyTickets,
  getTickets,
  updateTicket,
} from "./support.controller.js";

import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { appMiddleware } from "../../middlewares/app.middleware.js";
import { allowRoles } from "../../middlewares/allow-role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { createTicketSchema, updateTicketSchema } from "./support.schema.js";

const router = Router();

// Authenticate all requests and resolve the app they work on
router.use(authMiddleware, appMiddleware);

// Student
router.post(
  "/tickets",
  allowRoles("STUDENT"),
  validate(createTicketSchema),
  createTicket,
);

router.get("/tickets/me", allowRoles("STUDENT"), getMyTickets);

// Admin + Super Admin
router.get("/tickets", allowRoles("ADMIN", "SUPER_ADMIN"), getTickets);

router.patch(
  "/tickets/:id",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  validate(updateTicketSchema),
  updateTicket,
);

export default router;
