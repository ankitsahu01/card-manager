export interface AppConfig {
  googleClientId: string;
  jwtSecret: string;
  encryptionKey: Buffer;
  tursoUrl: string;
  tursoAuthToken: string;
  corsOrigin: string | null;
  isProduction: boolean;
  groqApiKey: string | null;
  groqModel: string;
  tavilyApiKey: string | null;
  serperApiKey: string | null;
}

const normalizeOrigin = (value?: string): string | null => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "*") return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
};

const requireEnv = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

let cachedConfig: AppConfig | null = null;

export const getConfig = (): AppConfig => {
  if (cachedConfig) return cachedConfig;

  const isProduction =
    Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";
  const googleClientId = requireEnv("GOOGLE_CLIENT_ID");
  const jwtSecret = requireEnv("JWT_SECRET");
  const encryptionKeyHex = requireEnv("ENCRYPTION_KEY");
  const tursoUrl = requireEnv("TURSO_DATABASE_URL");
  const tursoAuthToken = requireEnv("TURSO_AUTH_TOKEN");
  const corsOrigin = normalizeOrigin(process.env.CORS_ORIGIN);

  if (jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters");
  }
  if (jwtSecret === encryptionKeyHex) {
    throw new Error("JWT_SECRET and ENCRYPTION_KEY must be distinct");
  }
  if (!/^[0-9a-fA-F]{64}$/.test(encryptionKeyHex)) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes)");
  }
  if (isProduction && !corsOrigin) {
    throw new Error("CORS_ORIGIN must be set to an explicit origin in production");
  }

  cachedConfig = {
    googleClientId,
    jwtSecret,
    encryptionKey: Buffer.from(encryptionKeyHex, "hex"),
    tursoUrl,
    tursoAuthToken,
    corsOrigin,
    isProduction,
    groqApiKey: process.env.GROQ_API_KEY?.trim() || null,
    groqModel: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    tavilyApiKey: process.env.TAVILY_API_KEY?.trim() || null,
    serperApiKey: process.env.SERPER_API_KEY?.trim() || null,
  };
  return cachedConfig;
};
