import cron from "node-cron";

import {
  notifyAllStudents,
  processScheduledNotifications,
} from "./notification.service.js";

let isProcessing = false;

export const startNotificationJobs = () => {
  // Send due scheduled notifications. The flag stops overlapping runs in this
  // process; the atomic status claim in dispatchNotification covers other instances.
  cron.schedule("* * * * *", async () => { // Every minute
    if (isProcessing) return;
    isProcessing = true;

    try {
      await processScheduledNotifications();
    } catch (error) {
      console.error("Failed to process scheduled notifications", error);
    } finally {
      isProcessing = false;
    }
  });

  // Daily practice reminder for everyone. Personalised reminder times are
  // handled on the device with local notifications.
  cron.schedule( // Every day at 7:00 PM IST
    "0 19 * * *",
    () => {
      notifyAllStudents(
        "Practice Time 🎯",
        "Chalo, aaj kuch MCQs solve karte hain aur apni preparation ko strong banate hain!",
        { type: "PRACTICE_REMINDER" },
      );
    },
    { timezone: "Asia/Kolkata" },
  );
};
