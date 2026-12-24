import crypto from "node:crypto";
import { Router, Request, Response, NextFunction } from "express";
import { getDb } from "../db";
import { decryptPayload, encryptPayload } from "../crypto";
import {
  CardFinish,
  CardNetwork,
  CardType,
  createCardSchema,
  detectNetwork,
  updateCardSchema,
  uuidParamSchema,
} from "../validation";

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

const CARD_COLUMNS = `id, user_id, card_type, label, network, finish, last4,
                    encrypted_payload, iv, auth_tag, key_version, created_at, updated_at`;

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

const getCardRow = async (
  db: Awaited<ReturnType<typeof getDb>>,
  cardId: string,
  userId: string
): Promise<CardRow | null> => {
  const res = await db.execute({
    sql: `SELECT ${CARD_COLUMNS} FROM cards WHERE id = ? AND user_id = ?`,
    args: [cardId, userId],
  });
  return (res.rows[0] as unknown as CardRow) ?? null;
};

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

export const cardsRouter = Router();

cardsRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.sub;
    const db = await getDb();
    const result = await db.execute({
      sql: `SELECT ${CARD_COLUMNS}
            FROM cards
            WHERE user_id = ?
            ORDER BY created_at DESC`,
      args: [userId],
    });
    const cards = (result.rows as unknown as CardRow[]).map((row) => toCardDto(row, userId));
    res.json({ cards });
  } catch (err) {
    next(err);
  }
});

cardsRouter.post("/", async (req: Request, res: Response, next: NextFunction) => {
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

    const created = await getCardRow(db, id, userId);
    res.status(201).json({
      card: toCardDto(created!, userId),
    });
  } catch (err) {
    next(err);
  }
});

cardsRouter.put("/:id", async (req: Request, res: Response, next: NextFunction) => {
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

    const existingRow = await getCardRow(db, cardId, userId);
    if (!existingRow) {
      res.status(404).json({ error: "Card not found" });
      return;
    }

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

    const refreshed = await getCardRow(db, cardId, userId);
    res.json({
      card: toCardDto(refreshed!, userId),
    });
  } catch (err) {
    next(err);
  }
});

cardsRouter.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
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
