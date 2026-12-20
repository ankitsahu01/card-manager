import crypto from "node:crypto";
import { getConfig } from "./config";

export const CURRENT_KEY_VERSION = 1;
const HKDF_INFO = Buffer.from("card-manager-v1", "utf8");
const IV_BYTES = 12;

export interface EncryptedCardPayload {
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
  notes: string;
  billDay?: number | null;
  dueDay?: number | null;
  paidForDueDate?: string | null;
}

export interface CipherRecord {
  encryptedPayload: string;
  iv: string;
  authTag: string;
  keyVersion: number;
}

const deriveUserKey = (userId: string): Buffer => {
  const { encryptionKey } = getConfig();
  const key = crypto.hkdfSync(
    "sha256",
    encryptionKey,
    Buffer.from(userId, "utf8"),
    HKDF_INFO,
    32
  );
  return Buffer.from(key);
};

const buildAad = (userId: string, cardId: string): Buffer =>
  Buffer.from(`${userId}:${cardId}`, "utf8");

export const encryptPayload = (
  userId: string,
  cardId: string,
  payload: EncryptedCardPayload
): CipherRecord => {
  const key = deriveUserKey(userId);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(buildAad(userId, cardId));

  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);

  return {
    encryptedPayload: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    keyVersion: CURRENT_KEY_VERSION,
  };
};

export const decryptPayload = (
  userId: string,
  cardId: string,
  record: CipherRecord
): EncryptedCardPayload => {
  const key = deriveUserKey(userId);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(record.iv, "base64")
  );
  decipher.setAAD(buildAad(userId, cardId));
  decipher.setAuthTag(Buffer.from(record.authTag, "base64"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(record.encryptedPayload, "base64")),
    decipher.final(),
  ]).toString("utf8");

  return JSON.parse(plaintext) as EncryptedCardPayload;
};
