import { AppError } from "./app-error.js";

// In development, MSG91 is never called: send-otp returns a fake reqId and
// "000000" is the only accepted OTP.
const isDev = process.env.NODE_ENV === "development";
const DEV_OTP = "000000";
const DEV_PREFIX = "dev-";

type Msg91Response = { type?: string; message?: string };

const msg91 = async (path: string, body: Record<string, unknown>) => {
  const res = await fetch(`${process.env.MSG91_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      authkey: process.env.MSG91_AUTH_KEY as string,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ widgetId: process.env.MSG91_WIDGET_ID, ...body }),
    signal: AbortSignal.timeout(10000),
  });

  const raw = await res.text();
  console.log(`[MSG91] ${path} -> ${res.status}`, raw);

  try {
    return JSON.parse(raw) as Msg91Response;
  } catch {
    return {};
  }
};

export const sendOtp = async (phone: string) => {
  if (isDev) return `${DEV_PREFIX}${phone}`;

  const data = await msg91("/sendOtp", { identifier: `91${phone}` });

  if (data.type !== "success") {
    throw new AppError(502, "Failed to send OTP");
  }

  return data.message; // Request ID
};

export const verifyOtp = async (requestId: string, otp: string) => {
  if (isDev) {
    if (otp !== DEV_OTP || !requestId.startsWith(DEV_PREFIX)) {
      throw new AppError(401, "Invalid or expired OTP");
    }
    return requestId; // fake access token carries the phone
  }

  const data = await msg91("/verifyOtp", { reqId: requestId, otp });

  if (data.type !== "success") {
    throw new AppError(401, "Invalid or expired OTP");
  }

  if (!data.message) {
    throw new AppError(502, "OTP verified but no access token returned");
  }

  return data.message; // MSG91 access token
};

// Exchanges the MSG91 access token (from verifyOtp) for the verified phone
// number, so the phone is taken from MSG91 rather than trusted from the client.
export const verifyAccessToken = async (accessToken: string) => {
  if (isDev) {
    const phone = accessToken.slice(DEV_PREFIX.length);
    if (!accessToken.startsWith(DEV_PREFIX) || !/^[6-9]\d{9}$/.test(phone)) {
      throw new AppError(401, "Invalid or expired OTP session");
    }
    return phone;
  }

  const data = await msg91("/verifyAccessToken", {
    authkey: process.env.MSG91_AUTH_KEY,
    "access-token": accessToken,
  });

  if (data.type !== "success" || !data.message) {
    throw new AppError(401, "Invalid or expired OTP session");
  }

  // MSG91 returns the identifier with country code, e.g. "917079476636"
  const phone = String(data.message).replace(/\D/g, "").slice(-10);

  if (!/^[6-9]\d{9}$/.test(phone)) {
    throw new AppError(502, "Could not read phone number from MSG91");
  }

  return phone;
};
