import { Router, Request, Response, NextFunction } from "express";
import { getDb } from "../db";
import { chatCardOffers, fetchCardOffers, type CardOffersResult } from "../ai";
import { cardOffersRequestSchema, offersChatSchema, uuidParamSchema } from "../validation";

const handleAiError = (err: unknown, res: Response, next: NextFunction): void => {
  if (
    err instanceof Error &&
    (err.message.includes("not configured") ||
      err.message.includes("temporarily unavailable") ||
      err.message.includes("rate limit"))
  ) {
    res.status(err.message.includes("rate limit") ? 429 : 503).json({ error: err.message });
    return;
  }
  next(err);
};

export const offersRouter = Router();

offersRouter.post("/cards/:id/offers", async (req: Request, res: Response, next: NextFunction) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(404).json({ error: "Card not found" });
    return;
  }

  const parsed = cardOffersRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  try {
    const userId = req.user!.sub;
    const db = await getDb();
    // Only read non-sensitive metadata (never encrypted_payload)
    const cardRes = await db.execute({
      sql: `SELECT card_type, label, network FROM cards WHERE id = ? AND user_id = ?`,
      args: [idParsed.data, userId],
    });
    if (cardRes.rows.length === 0) {
      res.status(404).json({ error: "Card not found" });
      return;
    }

    const row = cardRes.rows[0] as unknown as {
      card_type: string;
      label: string;
      network: string;
    };
    const cacheKey = `${row.card_type}|${row.label}|${row.network}`.trim().toLowerCase();

    if (!parsed.data.force) {
      const cachedRes = await db.execute({
        sql: `SELECT offers_json, live_search, fetched_at
              FROM card_offers_cache
              WHERE cache_key = ? AND live_search = 1 AND fetched_at >= datetime('now', '-1 day')`,
        args: [cacheKey],
      });
      if (cachedRes.rows.length > 0) {
        const cached = cachedRes.rows[0] as unknown as {
          offers_json: string;
          live_search: number;
          fetched_at: string;
        };
        const payload = JSON.parse(cached.offers_json) as Pick<CardOffersResult, "summary" | "offers">;
        res.json({
          summary: payload.summary,
          offers: payload.offers,
          liveSearch: cached.live_search === 1,
          cached: true,
          fetchedAt: cached.fetched_at,
        });
        return;
      }
    }

    const result = await fetchCardOffers({
      cardType: row.card_type,
      label: row.label,
      network: row.network,
    });
    if (result.liveSearch && result.offers.length > 0) {
      const serialized = JSON.stringify({ summary: result.summary, offers: result.offers });
      await db.execute({
        sql: `INSERT INTO card_offers_cache (cache_key, offers_json, live_search, fetched_at)
              VALUES (?, ?, 1, datetime('now'))
              ON CONFLICT(cache_key) DO UPDATE SET
                offers_json = excluded.offers_json,
                live_search = 1,
                fetched_at = datetime('now')`,
        args: [cacheKey, serialized],
      });
    }

    res.json({
      summary: result.summary,
      offers: result.offers,
      liveSearch: result.liveSearch,
      cached: false,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleAiError(err, res, next);
  }
});

offersRouter.post("/offers/chat", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = offersChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid message" });
    return;
  }

  try {
    const userId = req.user!.sub;
    const db = await getDb();
    // Only read non-sensitive metadata (never encrypted_payload)
    const cardsRes = await db.execute({
      sql: `SELECT card_type, label, network FROM cards WHERE user_id = ? ORDER BY created_at DESC`,
      args: [userId],
    });
    const cards = (
      cardsRes.rows as unknown as Array<{ card_type: string; label: string; network: string }>
    ).map((r) => ({ cardType: r.card_type, label: r.label, network: r.network }));

    const result = await chatCardOffers({
      message: parsed.data.message,
      cards,
      history: parsed.data.history,
    });

    res.json(result);
  } catch (err) {
    handleAiError(err, res, next);
  }
});
