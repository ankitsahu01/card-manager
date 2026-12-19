import { useEffect, useRef, useState } from "react";
import { Card } from "../types";
import {
  CheckIcon,
  CopyIcon,
  EditIcon,
  EmvChip,
  EyeIcon,
  EyeOffIcon,
  NetworkMark,
  TrashIcon,
} from "./Icons";
import { BankLogo } from "./BankLogo";

interface CardTileProps {
  card: Card;
  onEdit: (card: Card) => void;
  onDelete: (card: Card) => void;
  onToast: (message: string) => void;
}

const formatCardNumber = (digits: string, revealed: boolean, last4: string) => {
  if (!revealed) {
    return `•••• •••• •••• ${last4}`;
  }
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
};

const AUTO_HIDE_MS = 20_000;

const formatOrdinal = (day: number): string => {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const mod10 = day % 10;
  if (mod10 === 1) return `${day}st`;
  if (mod10 === 2) return `${day}nd`;
  if (mod10 === 3) return `${day}rd`;
  return `${day}th`;
};

export function CardTile({ card, onEdit, onDelete, onToast }: CardTileProps) {
  const [revealed, setRevealed] = useState(false);
  const [copiedField, setCopiedField] = useState<"number" | "cvv" | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const toggleReveal = () => {
    setRevealed((prev) => {
      const next = !prev;
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (next) {
        hideTimerRef.current = window.setTimeout(() => setRevealed(false), AUTO_HIDE_MS);
      }
      return next;
    });
  };

  const copyText = async (value: string, field: "number" | "cvv", label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onToast(label);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      onToast("Could not copy to clipboard");
    }
  };

  const isLight = card.finish === "titanium";

  return (
    <article className={`card-tile card-finish-${card.finish}`}>
      <header className="card-top">
        <div className="card-brand-row">
          <BankLogo label={card.label} />
          <div className="card-top-text">
            <span className="card-type">{card.cardType}</span>
            <h2 className="card-label">{card.label}</h2>
          </div>
        </div>
        <div className="card-top-right">
          <EmvChip light={isLight} />
          <button
            type="button"
            className="card-icon-btn"
            onClick={() => onEdit(card)}
            aria-label={`Edit ${card.label}`}
            title="Edit card"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            className="card-icon-btn"
            onClick={() => onDelete(card)}
            aria-label={`Delete ${card.label}`}
            title="Delete card"
          >
            <TrashIcon />
          </button>
        </div>
      </header>

      <div className="card-middle">
        <p className="card-number">{formatCardNumber(card.cardNumber, revealed, card.last4)}</p>
        <div className="card-actions-inline">
          <button
            type="button"
            className="card-icon-btn"
            onClick={toggleReveal}
            aria-label={revealed ? `Hide ${card.label} details` : `Reveal ${card.label} details`}
            title={revealed ? "Hide details" : "Show details (auto-hides in 20s)"}
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
          <button
            type="button"
            className={`card-icon-btn ${copiedField === "number" ? "is-copied" : ""}`}
            onClick={() => copyText(card.cardNumber, "number", "Card number copied")}
            aria-label={`Copy card number ending in ${card.last4}`}
            title="Copy card number"
          >
            {copiedField === "number" ? <CheckIcon /> : <CopyIcon />}
          </button>
        </div>
      </div>

      <footer className="card-bottom">
        <div className="card-meta-group">
          <div>
            <span className="card-meta-label">Cardholder</span>
            <span className="card-meta-value card-meta-holder">{card.cardholderName}</span>
          </div>
          <div>
            <span className="card-meta-label">Expires</span>
            <span className="card-meta-mono">{card.expiry}</span>
          </div>
          <div>
            <span className="card-meta-label">CVV</span>
            <span className="cvv-inline card-meta-mono">
              {revealed ? card.cvv : "•••"}
              <button
                type="button"
                className="cvv-copy-btn"
                onClick={() => copyText(card.cvv, "cvv", "CVV copied")}
                aria-label={`Copy CVV for ${card.label}`}
                title="Copy CVV"
              >
                {copiedField === "cvv" ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              </button>
            </span>
          </div>
        </div>
        <NetworkMark network={card.network} />
      </footer>

      {(card.cardType === "Credit" && (card.billDay || card.dueDay)) || card.notes ? (
        <div className="card-notes-bar" title={card.notes || undefined}>
          {card.cardType === "Credit" && card.billDay && (
            <span className="card-note-item">Bill: {formatOrdinal(card.billDay)}</span>
          )}
          {card.cardType === "Credit" && card.dueDay && (
            <span className="card-note-item">Due: {formatOrdinal(card.dueDay)}</span>
          )}
          {card.notes && <span className="card-note-text">{card.notes}</span>}
        </div>
      ) : null}
    </article>
  );
}
