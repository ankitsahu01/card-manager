import crypto from "node:crypto";
import { Router, Request, Response, NextFunction } from "express";
import { getDb } from "../db";
import {
  clearSessionCookie,
  clearUnlockCookie,
  hasValidUnlockCookie,
  hashMpin,
  setUnlockCookie,
  signPasskeyChallenge,
  verifyGoogleCredential,
  verifyMpinHash,
  verifyPasskeyChallenge,
} from "../auth";
import {
  googleAuthSchema,
  mpinSchema,
  passkeyRegisterSchema,
  passkeyVerifySchema,
  setMpinSchema,
} from "../validation";

export const getLockStatus = async (req: Request, userId: string) => {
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

export const requireUnlocked = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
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

export const lockRouter = Router();

lockRouter.post("/lock", (_req: Request, res: Response) => {
  clearUnlockCookie(res);
  res.status(204).end();
});

lockRouter.post("/mpin", async (req: Request, res: Response, next: NextFunction) => {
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

lockRouter.post("/mpin/verify", async (req: Request, res: Response, next: NextFunction) => {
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

lockRouter.post("/disable", async (req: Request, res: Response, next: NextFunction) => {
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

lockRouter.post("/reset", async (req: Request, res: Response, next: NextFunction) => {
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

lockRouter.post("/passkey/challenge", async (req: Request, res: Response, next: NextFunction) => {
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

lockRouter.post("/passkey/register", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = passkeyRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid passkey" });
    return;
  }
  try {
    const userId = req.user!.sub;
    const db = await getDb();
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

lockRouter.delete("/passkey", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    await db.execute({ sql: `DELETE FROM user_passkeys WHERE user_id = ?`, args: [userId] });
    res.json({ lock: await getLockStatus(req, userId) });
  } catch (err) {
    next(err);
  }
});

lockRouter.post("/passkey/verify", async (req: Request, res: Response, next: NextFunction) => {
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
