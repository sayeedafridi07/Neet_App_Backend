import express from "express";
import cors from "cors";
import helmet from "helmet";

import routes from "./routes/index.js";

import { errorMiddleware } from "./middlewares/error.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { sendResponse } from "./utils/response.js";
import { globalLimiter } from "./middlewares/rate-limit.middleware.js";
import { razorpayWebhook } from "./modules/subscription/subscription.controller.js";

const app = express();

// Use the client IP from X-Forwarded-For set by the one proxy in front of the app
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors());

// Before express.json: the signature is checked against the raw body. Also
// outside the rate limiter, since every event comes from Razorpay's few IPs.
app.post(
  "/api/v1/subscriptions/webhook",
  express.raw({ type: "application/json" }),
  razorpayWebhook,
);

app.use(express.json());

app.get("/health", (_req, res) => {
  sendResponse(res, 200, true, "NEET Backend is running");
});

// API routes
app.use("/api/v1", globalLimiter, routes);

// Error handlers
app.use(errorMiddleware);
app.use(notFoundMiddleware);

export default app;