import crypto from "node:crypto";
import express, { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { getConfig } from "./config";
import { getDb } from "./db";
import { decryptPayload, encryptPayload } from "./crypto";
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyGoogleCredential,
} from "./auth";
import {
  CardFinish,
  CardNetwork,
  CardType,
  createCardSchema,
  detectNetwork,
  googleAuthSchema,
  updateCardSchema,
  uuidParamSchema,
} from "./validation";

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
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// Prevent caching of all API responses
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

interface CardRow {
  id: string;
  user_id: string;
  card_type: CardType;
  label: string;
  network: CardNetwork;
  finish: CardFinish;
  last4: string;
  encrypted_payload: string;
  iv: string;
  auth_tag: string;
  key_version: number;
  created_at: string;
  updated_at: string;
}

const toCardDto = (row: CardRow, userId: string) => {
  const secret = decryptPayload(userId, row.id, {
    encryptedPayload: row.encrypted_payload,
    iv: row.iv,
    authTag: row.auth_tag,
    keyVersion: row.key_version,
  });
  return {
    id: row.id,
    cardType: row.card_type,
    label: row.label,
    network: row.network,
    finish: row.finish,
    last4: row.last4,
    cardholderName: secret.cardholderName,
    cardNumber: secret.cardNumber,
    expiry: secret.expiry,
    cvv: secret.cvv,
    notes: secret.notes,
    billDay: row.card_type === "Credit" ? (secret.billDay ?? null) : null,
    dueDay: row.card_type === "Credit" ? (secret.dueDay ?? null) : null,
    paidForDueDate: row.card_type === "Credit" ? (secret.paidForDueDate ?? null) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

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
    res.json({
      user: { email: user.email, name: user.name, picture: user.picture },
    });
  } catch {
    res.status(401).json({ error: "Authentication failed" });
  }
});

app.post("/api/auth/logout", (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.status(204).end();
});

// Deny by default: every endpoint below requires a valid HttpOnly session cookie
app.use(requireAuth);

app.get("/api/auth/me", (req: Request, res: Response) => {
  const { email, name, picture } = req.user!;
  res.json({ user: { email, name, picture } });
});

app.get("/api/cards", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const result = await db.execute({
      sql: `SELECT id, user_id, card_type, label, network, finish, last4,
                   encrypted_payload, iv, auth_tag, key_version, created_at, updated_at
            FROM cards
            WHERE user_id = ?
            ORDER BY created_at DESC`,
      args: [userId],
    });
    const cards = (result.rows as unknown as CardRow[]).map((row) =>
      toCardDto(row, userId)
    );
    res.json({ cards });
  } catch (err) {
    next(err);
  }
});

app.post("/api/cards", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = createCardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid card details",
    });
    return;
  }

  try {
    const userId = req.user!.sub;
    const id = crypto.randomUUID();
    const input = parsed.data;
    const network = input.network ?? detectNetwork(input.cardNumber);
    const last4 = input.cardNumber.slice(-4);

    const cipher = encryptPayload(userId, id, {
      cardholderName: input.cardholderName,
      cardNumber: input.cardNumber,
      expiry: input.expiry,
      cvv: input.cvv,
      notes: input.notes,
      billDay: input.cardType === "Credit" ? (input.billDay ?? null) : null,
      dueDay: input.cardType === "Credit" ? (input.dueDay ?? null) : null,
      paidForDueDate: input.cardType === "Credit" ? (input.paidForDueDate ?? null) : null,
    });

    const db = await getDb();
    await db.execute({
      sql: `INSERT INTO cards (
              id, user_id, card_type, label, network, finish, last4,
              encrypted_payload, iv, auth_tag, key_version
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        userId,
        input.cardType,
        input.label,
        network,
        input.finish,
        last4,
        cipher.encryptedPayload,
        cipher.iv,
        cipher.authTag,
        cipher.keyVersion,
      ],
    });

    const created = await db.execute({
      sql: `SELECT id, user_id, card_type, label, network, finish, last4,
                   encrypted_payload, iv, auth_tag, key_version, created_at, updated_at
            FROM cards
            WHERE id = ? AND user_id = ?`,
      args: [id, userId],
    });

    res.status(201).json({
      card: toCardDto(created.rows[0] as unknown as CardRow, userId),
    });
  } catch (err) {
    next(err);
  }
});

app.put("/api/cards/:id", async (req: Request, res: Response, next: NextFunction) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(404).json({ error: "Card not found" });
    return;
  }

  const parsed = updateCardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid card details",
    });
    return;
  }

  try {
    const userId = req.user!.sub;
    const cardId = idParsed.data;
    const input = parsed.data;
    const db = await getDb();

    const existingRes = await db.execute({
      sql: `SELECT id, user_id, card_type, label, network, finish, last4,
                   encrypted_payload, iv, auth_tag, key_version, created_at, updated_at
            FROM cards
            WHERE id = ? AND user_id = ?`,
      args: [cardId, userId],
    });

    if (existingRes.rows.length === 0) {
      res.status(404).json({ error: "Card not found" });
      return;
    }

    const existingRow = existingRes.rows[0] as unknown as CardRow;
    const existingSecret = decryptPayload(userId, cardId, {
      encryptedPayload: existingRow.encrypted_payload,
      iv: existingRow.iv,
      authTag: existingRow.auth_tag,
      keyVersion: existingRow.key_version,
    });

    const cardNumber = input.cardNumber ?? existingSecret.cardNumber;
    const cvv = input.cvv ?? existingSecret.cvv;
    const network = input.network ?? detectNetwork(cardNumber);
    const last4 = cardNumber.slice(-4);

    const nextDueDay = input.cardType === "Credit" ? (input.dueDay ?? null) : null;
    const dueDayChanged = nextDueDay !== (existingSecret.dueDay ?? null);
    const paidForDueDate =
      input.cardType !== "Credit"
        ? null
        : input.paidForDueDate !== undefined
          ? input.paidForDueDate
          : dueDayChanged
            ? null
            : (existingSecret.paidForDueDate ?? null);

    const cipher = encryptPayload(userId, cardId, {
      cardholderName: input.cardholderName,
      cardNumber,
      expiry: input.expiry,
      cvv,
      notes: input.notes,
      billDay: input.cardType === "Credit" ? (input.billDay ?? null) : null,
      dueDay: nextDueDay,
      paidForDueDate,
    });

    const updateRes = await db.execute({
      sql: `UPDATE cards
            SET card_type = ?, label = ?, network = ?, finish = ?, last4 = ?,
                encrypted_payload = ?, iv = ?, auth_tag = ?, key_version = ?,
                updated_at = datetime('now')
            WHERE id = ? AND user_id = ?`,
      args: [
        input.cardType,
        input.label,
        network,
        input.finish,
        last4,
        cipher.encryptedPayload,
        cipher.iv,
        cipher.authTag,
        cipher.keyVersion,
        cardId,
        userId,
      ],
    });

    if (updateRes.rowsAffected === 0) {
      res.status(404).json({ error: "Card not found" });
      return;
    }

    const refreshed = await db.execute({
      sql: `SELECT id, user_id, card_type, label, network, finish, last4,
                   encrypted_payload, iv, auth_tag, key_version, created_at, updated_at
            FROM cards
            WHERE id = ? AND user_id = ?`,
      args: [cardId, userId],
    });

    res.json({
      card: toCardDto(refreshed.rows[0] as unknown as CardRow, userId),
    });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/cards/:id", async (req: Request, res: Response, next: NextFunction) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(404).json({ error: "Card not found" });
    return;
  }

  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const delRes = await db.execute({
      sql: `DELETE FROM cards WHERE id = ? AND user_id = ?`,
      args: [idParsed.data, userId],
    });
    if (delRes.rowsAffected === 0) {
      res.status(404).json({ error: "Card not found" });
      return;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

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
