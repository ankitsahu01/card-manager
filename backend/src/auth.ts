import crypto from "node:crypto";
import { Request, Response, NextFunction } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { getConfig } from "./config";

export const SESSION_COOKIE_NAME = "vc_session";
export const UNLOCK_COOKIE_NAME = "vc_unlock";
const SESSION_TTL_SECONDS = 72 * 60 * 60; // 72h inactivity timeout
const MAX_SESSION_SECONDS = 15 * 24 * 60 * 60; // 15d absolute max lifetime
const UNLOCK_TTL_SECONDS = 15 * 60; // 15m server-side cap (client enforces 2m idle lock)

export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

let oauthClient: OAuth2Client | null = null;

export const getCookieOptions = () => {
  const { isProduction } = getConfig();
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
  };
};

export const verifyGoogleCredential = async (credential: string): Promise<AuthUser> => {
  const { googleClientId } = getConfig();
  if (!oauthClient) {
    oauthClient = new OAuth2Client(googleClientId);
  }
  const ticket = await oauthClient.verifyIdToken({
    idToken: credential,
    audience: googleClientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    throw new Error("Invalid Google account payload");
  }
  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name || payload.email,
    picture: payload.picture,
  };
};

export const signSessionToken = (
  user: AuthUser,
  authTime: number = Math.floor(Date.now() / 1000)
): string => {
  const { jwtSecret } = getConfig();
  return jwt.sign(
    {
      sub: user.sub,
      email: user.email,
      name: user.name,
      picture: user.picture,
      authTime,
    },
    jwtSecret,
    { algorithm: "HS256", expiresIn: SESSION_TTL_SECONDS }
  );
};

export const setSessionCookie = (res: Response, token: string): void => {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
};

export const clearSessionCookie = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions());
};

export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof token !== "string" || !token) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const { jwtSecret } = getConfig();
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof decoded.sub !== "string" ||
      typeof decoded.email !== "string"
    ) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const now = Math.floor(Date.now() / 1000);
    const authTime =
      typeof decoded.authTime === "number"
        ? decoded.authTime
        : typeof decoded.iat === "number"
          ? decoded.iat
          : now;
    if (now - authTime > MAX_SESSION_SECONDS) {
      clearSessionCookie(res);
      res.status(401).json({ error: "Session expired" });
      return;
    }

    const user: AuthUser = {
      sub: decoded.sub,
      email: decoded.email,
      name: typeof decoded.name === "string" ? decoded.name : decoded.email,
      picture: typeof decoded.picture === "string" ? decoded.picture : undefined,
    };
    req.user = user;

    // Slide the inactivity window forward (throttled to >60s since last issue)
    if (typeof decoded.iat !== "number" || now - decoded.iat >= 60) {
      const remaining = Math.min(SESSION_TTL_SECONDS, MAX_SESSION_SECONDS - (now - authTime));
      if (remaining > 0) {
        setSessionCookie(res, signSessionToken(user, authTime));
      }
    }

    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
};

export const signUnlockToken = (sub: string): string => {
  const { jwtSecret } = getConfig();
  return jwt.sign({ sub, purpose: "unlock" }, jwtSecret, {
    algorithm: "HS256",
    expiresIn: UNLOCK_TTL_SECONDS,
  });
};

export const setUnlockCookie = (res: Response, sub: string): void => {
  res.cookie(UNLOCK_COOKIE_NAME, signUnlockToken(sub), {
    ...getCookieOptions(),
    maxAge: UNLOCK_TTL_SECONDS * 1000,
  });
};

export const clearUnlockCookie = (res: Response): void => {
  res.clearCookie(UNLOCK_COOKIE_NAME, getCookieOptions());
};

export const hasValidUnlockCookie = (req: Request, sub: string): boolean => {
  const token = req.cookies?.[UNLOCK_COOKIE_NAME];
  if (typeof token !== "string" || !token) return false;
  try {
    const { jwtSecret } = getConfig();
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    return (
      typeof decoded === "object" &&
      decoded !== null &&
      decoded.sub === sub &&
      decoded.purpose === "unlock"
    );
  } catch {
    return false;
  }
};

export const hashMpin = (mpin: string): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(mpin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
};

export const verifyMpinHash = (mpin: string, stored: string): boolean => {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = crypto.scryptSync(mpin, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

export const signPasskeyChallenge = (sub: string, challengeB64Url: string): string => {
  const { jwtSecret } = getConfig();
  return jwt.sign({ sub, challenge: challengeB64Url, purpose: "passkey" }, jwtSecret, {
    algorithm: "HS256",
    expiresIn: 120,
  });
};

export const verifyPasskeyChallenge = (token: string, sub: string): string | null => {
  try {
    const { jwtSecret } = getConfig();
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    if (
      typeof decoded === "object" &&
      decoded !== null &&
      decoded.sub === sub &&
      decoded.purpose === "passkey" &&
      typeof decoded.challenge === "string"
    ) {
      return decoded.challenge;
    }
    return null;
  } catch {
    return null;
  }
};
