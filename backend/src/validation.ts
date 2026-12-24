import { z } from "zod";

export const CARD_TYPES = ["Credit", "Debit"] as const;
export const CARD_FINISHES = ["obsidian", "titanium", "sapphire", "emerald"] as const;

export type CardType = (typeof CARD_TYPES)[number];
export type CardFinish = (typeof CARD_FINISHES)[number];
export type CardNetwork = string;

export const googleAuthSchema = z
  .object({
    credential: z.string().trim().min(10).max(4096),
  })
  .strict();

export const uuidParamSchema = z.string().uuid();

const cardNumberSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine((v) => v.length >= 12 && v.length <= 19, "Card number must be 12-19 digits");

const isExpiryInPast = (mmYY: string): boolean => {
  const [mmStr, yyStr] = mmYY.split("/");
  const mm = Number(mmStr);
  const yyyy = 2000 + Number(yyStr);
  const now = new Date();
  const curYear = now.getUTCFullYear();
  const curMonth = now.getUTCMonth() + 1;
  return yyyy < curYear || (yyyy === curYear && mm < curMonth);
};

const expirySchema = z
  .string()
  .trim()
  .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "Expiry must be MM/YY")
  .refine((v) => !isExpiryInPast(v), "Expiry date cannot be in the past");

const cvvSchema = z
  .string()
  .trim()
  .regex(/^\d{3,4}$/, "CVV must be 3 or 4 digits");

const networkSchema = z
  .string()
  .trim()
  .min(1, "Network is required")
  .max(40, "Network must be 40 characters or fewer");

const dayOfMonthSchema = z
  .number()
  .int()
  .min(1, "Day must be between 1 and 31")
  .max(31, "Day must be between 1 and 31")
  .nullable()
  .optional();

const paidForDueDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid paid date")
  .nullable()
  .optional();

export const createCardSchema = z
  .object({
    cardType: z.enum(CARD_TYPES),
    label: z.string().trim().min(1).max(60),
    cardholderName: z.string().trim().min(1).max(80),
    cardNumber: cardNumberSchema,
    expiry: expirySchema,
    cvv: cvvSchema,
    network: networkSchema,
    finish: z.enum(CARD_FINISHES).optional().default("obsidian"),
    notes: z.string().trim().max(300).optional().default(""),
    billDay: dayOfMonthSchema,
    dueDay: dayOfMonthSchema,
    paidForDueDate: paidForDueDateSchema,
  })
  .strict();

export const updateCardSchema = z
  .object({
    cardType: z.enum(CARD_TYPES),
    label: z.string().trim().min(1).max(60),
    cardholderName: z.string().trim().min(1).max(80),
    cardNumber: z
      .string()
      .optional()
      .transform((v) => {
        if (v === undefined) return undefined;
        const digits = v.replace(/\D/g, "");
        return digits.length === 0 ? undefined : digits;
      })
      .refine(
        (v) => v === undefined || (v.length >= 12 && v.length <= 19),
        "Card number must be 12-19 digits"
      ),
    expiry: expirySchema,
    cvv: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === "" ? undefined : v))
      .refine(
        (v) => v === undefined || /^\d{3,4}$/.test(v),
        "CVV must be 3 or 4 digits"
      ),
    network: networkSchema,
    finish: z.enum(CARD_FINISHES).optional().default("obsidian"),
    notes: z.string().trim().max(300).optional().default(""),
    billDay: dayOfMonthSchema,
    dueDay: dayOfMonthSchema,
    paidForDueDate: paidForDueDateSchema,
  })
  .strict();

export const mpinSchema = z
  .object({
    mpin: z.string().regex(/^\d{4}$/, "MPIN must be 4 digits"),
  })
  .strict();

export const setMpinSchema = z
  .object({
    currentMpin: z.string().regex(/^\d{4}$/, "Current MPIN must be 4 digits").optional(),
    mpin: z.string().regex(/^\d{4}$/, "MPIN must be 4 digits"),
  })
  .strict();

export const passkeyRegisterSchema = z
  .object({
    credentialId: z.string().min(1).max(512),
    publicKeySpki: z.string().min(1).max(2048),
    alg: z.number().int().refine((a) => a === -7 || a === -257, "Unsupported key algorithm"),
  })
  .strict();

export const passkeyVerifySchema = z
  .object({
    credentialId: z.string().min(1).max(512),
    authenticatorData: z.string().min(1).max(1024),
    clientDataJSON: z.string().min(1).max(2048),
    signature: z.string().min(1).max(1024),
    challengeToken: z.string().min(1).max(2048),
  })
  .strict();

export const cardOffersRequestSchema = z
  .object({
    force: z.boolean().optional().default(false),
  })
  .strict();

export const offersChatSchema = z
  .object({
    message: z.string().trim().min(1, "Message is required").max(400),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(2500),
        })
      )
      .max(6)
      .optional()
      .default([]),
  })
  .strict();

export const detectNetwork = (digits: string): CardNetwork => {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^(60|65|81|82|508)/.test(digits)) return "RuPay";
  return "Other";
};
