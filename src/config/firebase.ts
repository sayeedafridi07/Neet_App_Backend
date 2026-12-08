import "dotenv/config";
import { cert, initializeApp } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
// .env files store the key with escaped newlines
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

let messaging: Messaging | null = null;

if (projectId && clientEmail && privateKey) {
  const app = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });

  messaging = getMessaging(app);
} else {
  console.warn("⚠️ Firebase credentials missing, push notifications are disabled");
}

export default messaging;
