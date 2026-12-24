import { createClient, Client } from "@libsql/client";
import { getConfig } from "./config";

let client: Client | null = null;
let schemaReady: Promise<void> | null = null;

export const getDb = async (): Promise<Client> => {
  if (!client) {
    const { tursoUrl, tursoAuthToken } = getConfig();
    client = createClient({ url: tursoUrl, authToken: tursoAuthToken });
  }
  if (!schemaReady) {
    schemaReady = (async () => {
      await client!.execute(`
        CREATE TABLE IF NOT EXISTS cards (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          card_type TEXT NOT NULL CHECK (card_type IN ('Credit', 'Debit')),
          label TEXT NOT NULL,
          network TEXT NOT NULL,
          finish TEXT NOT NULL CHECK (finish IN ('obsidian', 'titanium', 'sapphire', 'emerald')),
          last4 TEXT NOT NULL,
          encrypted_payload TEXT NOT NULL,
          iv TEXT NOT NULL,
          auth_tag TEXT NOT NULL,
          key_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      await client!.execute(
        `CREATE INDEX IF NOT EXISTS idx_cards_user_id ON cards(user_id)`
      );
      await client!.execute(`
        CREATE TABLE IF NOT EXISTS user_locks (
          user_id TEXT PRIMARY KEY,
          mpin_hash TEXT NOT NULL,
          failed_attempts INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      await client!.execute(`
        CREATE TABLE IF NOT EXISTS user_passkeys (
          credential_id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          public_key_spki TEXT NOT NULL,
          alg INTEGER NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      await client!.execute(
        `CREATE INDEX IF NOT EXISTS idx_passkeys_user_id ON user_passkeys(user_id)`
      );
      await client!.execute(`
        CREATE TABLE IF NOT EXISTS card_offers_cache (
          cache_key TEXT PRIMARY KEY,
          offers_json TEXT NOT NULL,
          live_search INTEGER NOT NULL DEFAULT 0,
          fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
  return client;
};
