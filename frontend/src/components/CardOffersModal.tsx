import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { Card, CardOffersResponse } from "../types";
import { CloseIcon, FlowerSpinner, RefreshIcon, SparklesIcon } from "./Icons";

interface CardOffersModalProps {
  card: Card | null;
  onClose: () => void;
  onSessionExpired: (message: string) => void;
  onLocked: () => void;
}

export function CardOffersModal({
  card,
  onClose,
  onSessionExpired,
  onLocked,
}: CardOffersModalProps) {
  const [data, setData] = useState<CardOffersResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOffers = useCallback(
    async (cardId: string, force: boolean) => {
      if (!force) setData(null);
      setLoading(true);
      setError(null);
      try {
        const res = await api.getCardOffers(cardId, force);
        setData(res);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          onClose();
          onSessionExpired(err.message);
          return;
        }
        if (err instanceof ApiError && err.status === 423) {
          onClose();
          onLocked();
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load offers");
      } finally {
        setLoading(false);
      }
    },
    [onClose, onLocked, onSessionExpired]
  );

  useEffect(() => {
    if (!card) {
      setData(null);
      setError(null);
      return;
    }
    void loadOffers(card.id, false);
  }, [card, loadOffers]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, onClose]);

  if (!card) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-offers-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 id="card-offers-title" className="modal-title offers-title-row">
              <SparklesIcon size={18} />
              <span>{card.label} Offers</span>
            </h2>
            <p className="modal-desc">
              {card.cardType} · {card.network} (only label &amp; network shared with AI)
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">
            <CloseIcon />
          </button>
        </header>

        <div className="modal-form offers-modal-body">
          {loading ? (
            <div className="offers-loading">
              <FlowerSpinner size={24} />
            </div>
          ) : error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : data ? (
            <>
              {data.summary && <p className="offers-summary">{data.summary}</p>}
              {data.offers.length > 0 && (
                <ul className="offers-list">
                  {data.offers.map((offer, idx) => (
                    <li key={`${offer.platform}-${idx}`} className="offer-item">
                      <span className="offer-platform">{offer.platform}</span>
                      <p className="offer-title">{offer.title}</p>
                      {offer.details && <p className="offer-details">{offer.details}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="offers-meta">
                {data.cached ? "Cached (24h)" : "Freshly fetched"} ·{" "}
                {data.liveSearch ? "Live web + AI" : "AI summary (verify at checkout)"}
              </p>
            </>
          ) : null}

          <footer className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={() => void loadOffers(card.id, true)}
            >
              <RefreshIcon size={14} />
              <span>Refetch fresh data</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
