import express, { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { getConfig } from "./config";
import { getDb } from "./db";
import {
  clearSessionCookie,
  clearUnlockCookie,
  requireAuth,
  setSessionCookie,
  setUnlockCookie,
  signSessionToken,
  verifyGoogleCredential,
} from "./auth";
import { googleAuthSchema } from "./validation";
import { getLockStatus, lockRouter, requireUnlocked } from "./routes/lock";
import { cardsRouter } from "./routes/cards";
import { offersRouter } from "./routes/offers";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// Strict CORS only for explicit configured origin (no "*" fallback in production)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.setHeader("Vary", "Origin");
  if (origin) {
    let allowedOrigin: string | null = null;
    try {
      allowedOrigin = getConfig().corsOrigin;
    } catch {
      allowedOrigin = process.env.CORS_ORIGIN?.trim().replace(/\/+$/, "") || null;
    }
    if (allowedOrigin && origin === allowedOrigin) {
      res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
  }
  next();
});

// Public routes
app.get("/", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "card-manager-backend" });
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.post("/api/auth/google", async (req: Request, res: Response) => {
  const parsed = googleAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  try {
    const user = await verifyGoogleCredential(parsed.data.credential);
    const token = signSessionToken(user);
    setSessionCookie(res, token);
    setUnlockCookie(res, user.sub);
    const db = await getDb();
    await db.execute({
      sql: `UPDATE user_locks SET failed_attempts = 0 WHERE user_id = ?`,
      args: [user.sub],
    });
    const lock = await getLockStatus(req, user.sub);
    res.json({
      user: { email: user.email, name: user.name, picture: user.picture },
      lock: { ...lock, unlocked: true },
    });
  } catch {
    res.status(401).json({ error: "Authentication failed" });
  }
});

app.post("/api/auth/logout", (_req: Request, res: Response) => {
  clearSessionCookie(res);
  clearUnlockCookie(res);
  res.status(204).end();
});

// Deny by default: every endpoint below requires a valid HttpOnly session cookie
app.use(requireAuth);

app.get("/api/auth/me", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sub, email, name, picture } = req.user!;
    const lock = await getLockStatus(req, sub);
    res.json({ user: { email, name, picture }, lock });
  } catch (err) {
    next(err);
  }
});

app.use("/api/lock", lockRouter);
app.use("/api/cards", requireUnlocked, cardsRouter);
app.use("/api", requireUnlocked, offersRouter);

// Unknown routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Safe error handler: never leak stack traces, DB errors, or sensitive payloads
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.too.large"
  ) {
    res.status(413).json({ error: "Payload too large" });
    return;
  }
  console.error("Unhandled request error");
  res.status(500).json({ error: "Internal server error" });
});

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`Backend listening on http://localhost:${port}`);
  });
}

export default app;
