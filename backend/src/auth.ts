import { Request, Response, NextFunction } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { getConfig } from "./config";

export const SESSION_COOKIE_NAME = "vc_session";
const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24h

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

export const signSessionToken = (user: AuthUser): string => {
  const { jwtSecret } = getConfig();
  return jwt.sign(
    {
      sub: user.sub,
      email: user.email,
      name: user.name,
      picture: user.picture,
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
    req.user = {
      sub: decoded.sub,
      email: decoded.email,
      name: typeof decoded.name === "string" ? decoded.name : decoded.email,
      picture: typeof decoded.picture === "string" ? decoded.picture : undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
};
