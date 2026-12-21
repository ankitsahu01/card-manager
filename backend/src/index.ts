import crypto from "node:crypto";
import express, { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { getConfig } from "./config";
import { getDb } from "./db";
import { decryptPayload, encryptPayload } from "./crypto";
import {
  clearSessionCookie,
  clearUnlockCookie,
  hasValidUnlockCookie,
  hashMpin,
  requireAuth,
  setSessionCookie,
  setUnlockCookie,
  signPasskeyChallenge,
  signSessionToken,
  verifyGoogleCredential,
  verifyMpinHash,
  verifyPasskeyChallenge,
} from "./auth";
import {
  CardFinish,
  CardNetwork,
  CardType,
  createCardSchema,
  detectNetwork,
  googleAuthSchema,
  mpinSchema,
  passkeyRegisterSchema,
  passkeyVerifySchema,
  setMpinSchema,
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

const getLockStatus = async (req: Request, userId: string) => {
  const db = await getDb();
  const [lockRes, passkeyRes] = await Promise.all([
    db.execute({ sql: `SELECT 1 FROM user_locks WHERE user_id = ?`, args: [userId] }),
    db.execute({ sql: `SELECT 1 FROM user_passkeys WHERE user_id = ? LIMIT 1`, args: [userId] }),
  ]);
  const hasMpin = lockRes.rows.length > 0;
  const hasPasskey = passkeyRes.rows.length > 0;
  const unlocked = !hasMpin || hasValidUnlockCookie(req, userId);
  return { hasMpin, hasPasskey, unlocked };
};

const requireUnlocked = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const lockRes = await db.execute({
      sql: `SELECT 1 FROM user_locks WHERE user_id = ?`,
      args: [userId],
    });
    if (lockRes.rows.length > 0) {
      if (!hasValidUnlockCookie(req, userId)) {
        res.status(423).json({ error: "App is locked" });
        return;
      }
      // Slide unlock window while user is actively using the app
      setUnlockCookie(res, userId);
    }
    next();
  } catch (err) {
    next(err);
  }
};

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

app.post("/api/lock/lock", (_req: Request, res: Response) => {
  clearUnlockCookie(res);
  res.status(204).end();
});

const verifyMpinOrLockout = async (
  db: Awaited<ReturnType<typeof getDb>>,
  res: Response,
  userId: string,
  mpin: string | undefined
): Promise<"ok" | "no_lock" | "handled"> => {
  const rowRes = await db.execute({
    sql: `SELECT mpin_hash, failed_attempts FROM user_locks WHERE user_id = ?`,
    args: [userId],
  });
  if (rowRes.rows.length === 0) return "no_lock";

  const row = rowRes.rows[0] as unknown as { mpin_hash: string; failed_attempts: number };
  if (!mpin || !verifyMpinHash(mpin, row.mpin_hash)) {
    const nextAttempts = Number(row.failed_attempts || 0) + 1;
    if (nextAttempts >= 5) {
      await db.execute({
        sql: `UPDATE user_locks SET failed_attempts = 0 WHERE user_id = ?`,
        args: [userId],
      });
      clearSessionCookie(res);
      clearUnlockCookie(res);
      res.status(401).json({ error: "Too many wrong attempts. Please sign in with Google." });
      return "handled";
    }
    await db.execute({
      sql: `UPDATE user_locks SET failed_attempts = ? WHERE user_id = ?`,
      args: [nextAttempts, userId],
    });
    res.status(403).json({
      error: `Incorrect MPIN (${5 - nextAttempts} attempts left)`,
      attemptsLeft: 5 - nextAttempts,
    });
    return "handled";
  }

  await db.execute({
    sql: `UPDATE user_locks SET failed_attempts = 0 WHERE user_id = ?`,
    args: [userId],
  });
  return "ok";
};

app.post("/api/lock/mpin", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = setMpinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid MPIN" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const check = await verifyMpinOrLockout(db, res, userId, parsed.data.currentMpin);
    if (check === "handled") return;
    const mpinHash = hashMpin(parsed.data.mpin);
    await db.execute({
      sql: `INSERT INTO user_locks (user_id, mpin_hash, failed_attempts)
            VALUES (?, ?, 0)
            ON CONFLICT(user_id) DO UPDATE SET
              mpin_hash = excluded.mpin_hash,
              failed_attempts = 0,
              updated_at = datetime('now')`,
      args: [userId, mpinHash],
    });
    setUnlockCookie(res, userId);
    res.json({ lock: await getLockStatus(req, userId) });
  } catch (err) {
    next(err);
  }
});

app.post("/api/lock/mpin/verify", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = mpinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid MPIN" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const check = await verifyMpinOrLockout(db, res, userId, parsed.data.mpin);
    if (check === "handled") return;
    setUnlockCookie(res, userId);
    res.json({ unlocked: true });
  } catch (err) {
    next(err);
  }
});

app.post("/api/lock/disable", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = mpinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Current MPIN is required" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const check = await verifyMpinOrLockout(db, res, userId, parsed.data.mpin);
    if (check === "handled") return;
    await Promise.all([
      db.execute({ sql: `DELETE FROM user_locks WHERE user_id = ?`, args: [userId] }),
      db.execute({ sql: `DELETE FROM user_passkeys WHERE user_id = ?`, args: [userId] }),
    ]);
    setUnlockCookie(res, userId);
    res.json({ lock: { hasMpin: false, hasPasskey: false, unlocked: true } });
  } catch (err) {
    next(err);
  }
});

app.post("/api/lock/reset", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = googleAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  try {
    const googleUser = await verifyGoogleCredential(parsed.data.credential);
    const userId = req.user!.sub;
    if (googleUser.sub !== userId) {
      res.status(403).json({ error: "Google account does not match signed-in user" });
      return;
    }
    const db = await getDb();
    await Promise.all([
      db.execute({ sql: `DELETE FROM user_locks WHERE user_id = ?`, args: [userId] }),
      db.execute({ sql: `DELETE FROM user_passkeys WHERE user_id = ?`, args: [userId] }),
    ]);
    setUnlockCookie(res, userId);
    res.json({ lock: { hasMpin: false, hasPasskey: false, unlocked: true } });
  } catch {
    res.status(401).json({ error: "Google verification failed" });
  }
});

app.post("/api/lock/passkey/challenge", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.sub;
    const challengeB64Url = crypto.randomBytes(32).toString("base64url");
    const challengeToken = signPasskeyChallenge(userId, challengeB64Url);
    const db = await getDb();
    const passkeys = await db.execute({
      sql: `SELECT credential_id FROM user_passkeys WHERE user_id = ?`,
      args: [userId],
    });
    res.json({
      challenge: challengeB64Url,
      challengeToken,
      allowCredentials: passkeys.rows.map((r) => (r as unknown as { credential_id: string }).credential_id),
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/lock/passkey/register", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = passkeyRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid passkey" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    // Validate SPKI key can be parsed by Node crypto before storing
    crypto.createPublicKey({
      key: Buffer.from(parsed.data.publicKeySpki, "base64"),
      format: "der",
      type: "spki",
    });
    await db.execute({
      sql: `INSERT INTO user_passkeys (credential_id, user_id, public_key_spki, alg)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(credential_id) DO UPDATE SET
              public_key_spki = excluded.public_key_spki,
              alg = excluded.alg`,
      args: [parsed.data.credentialId, userId, parsed.data.publicKeySpki, parsed.data.alg],
    });
    res.json({ lock: await getLockStatus(req, userId) });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/lock/passkey", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    await db.execute({ sql: `DELETE FROM user_passkeys WHERE user_id = ?`, args: [userId] });
    res.json({ lock: await getLockStatus(req, userId) });
  } catch (err) {
    next(err);
  }
});

app.post("/api/lock/passkey/verify", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = passkeyVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid passkey assertion" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const expectedChallenge = verifyPasskeyChallenge(parsed.data.challengeToken, userId);
    if (!expectedChallenge) {
      res.status(400).json({ error: "Biometric challenge expired" });
      return;
    }

    const clientDataBuf = Buffer.from(parsed.data.clientDataJSON, "base64url");
    const clientData = JSON.parse(clientDataBuf.toString("utf8")) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
    if (clientData.type !== "webauthn.get" || clientData.challenge !== expectedChallenge) {
      res.status(400).json({ error: "Invalid biometric response" });
      return;
    }

    const authData = Buffer.from(parsed.data.authenticatorData, "base64url");
    if (authData.length < 37 || (authData[32] & 0x05) !== 0x05) {
      res.status(403).json({ error: "Biometric user verification required" });
      return;
    }

    const db = await getDb();
    const keyRes = await db.execute({
      sql: `SELECT public_key_spki FROM user_passkeys WHERE credential_id = ? AND user_id = ?`,
      args: [parsed.data.credentialId, userId],
    });
    if (keyRes.rows.length === 0) {
      res.status(404).json({ error: "Biometric key not registered" });
      return;
    }
    const { public_key_spki } = keyRes.rows[0] as unknown as { public_key_spki: string };
    const publicKey = crypto.createPublicKey({
      key: Buffer.from(public_key_spki, "base64"),
      format: "der",
      type: "spki",
    });

    const clientDataHash = crypto.createHash("sha256").update(clientDataBuf).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);
    const signature = Buffer.from(parsed.data.signature, "base64url");
    const ok = crypto.verify("sha256", signedData, publicKey, signature);
    if (!ok) {
      res.status(403).json({ error: "Biometric verification failed" });
      return;
    }

    await db.execute({
      sql: `UPDATE user_locks SET failed_attempts = 0 WHERE user_id = ?`,
      args: [userId],
    });
    setUnlockCookie(res, userId);
    res.json({ unlocked: true });
  } catch (err) {
    next(err);
  }
});

app.use("/api/cards", requireUnlocked);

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

const hasDuplicateCardNumber = async (
  db: Awaited<ReturnType<typeof getDb>>,
  userId: string,
  cardNumber: string,
  excludeCardId?: string
): Promise<boolean> => {
  const last4 = cardNumber.slice(-4);
  const candidates = await db.execute({
    sql: `SELECT id, encrypted_payload, iv, auth_tag, key_version
          FROM cards
          WHERE user_id = ? AND last4 = ?`,
    args: [userId, last4],
  });
  for (const row of candidates.rows as unknown as CardRow[]) {
    if (excludeCardId && row.id === excludeCardId) continue;
    const secret = decryptPayload(userId, row.id, {
      encryptedPayload: row.encrypted_payload,
      iv: row.iv,
      authTag: row.auth_tag,
      keyVersion: row.key_version,
    });
    if (secret.cardNumber === cardNumber) return true;
  }
  return false;
};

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
    if (await hasDuplicateCardNumber(db, userId, input.cardNumber)) {
      res.status(409).json({ error: "This card is already saved" });
      return;
    }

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
    if (
      cardNumber !== existingSecret.cardNumber &&
      (await hasDuplicateCardNumber(db, userId, cardNumber, cardId))
    ) {
      res.status(409).json({ error: "This card is already saved" });
      return;
    }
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
