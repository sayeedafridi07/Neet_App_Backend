import cron from "node-cron";

import { finalizeAllExpiredAttempts } from "./quiz-attempt.service.js";

let isProcessing = false;

export const startQuizAttemptJobs = () => {
  // Auto-submit attempts whose timer ran out without a submit. The flag stops
  // overlapping runs here; finalizeAttempt only updates rows still IN_PROGRESS,
  // so other instances or concurrent requests can't double-finalize.
  cron.schedule("*/5 * * * *", async () => { // Every 5 minutes
    if (isProcessing) return;
    isProcessing = true;

    try {
      await finalizeAllExpiredAttempts();
    } catch (error) {
      console.error("Failed to auto-submit expired quiz attempts", error);
    } finally {
      isProcessing = false;
    }
  });
};
