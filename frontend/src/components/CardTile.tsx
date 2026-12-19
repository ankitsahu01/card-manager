import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Card } from "../types";
import {
  CheckIcon,
  CopyIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  NetworkMark,
  TrashIcon,
} from "./Icons";
import { BankLogo, getBankTheme } from "./BankLogo";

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

export const daysUntilDay = (day: number): number => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();

  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const targetThisMonth = Math.min(day, daysInMonth(y, m));
  if (targetThisMonth >= today) {
    return targetThisMonth - today;
  }
  const nextMonth = new Date(y, m + 1, 1);
  const targetNextMonth = Math.min(day, daysInMonth(nextMonth.getFullYear(), nextMonth.getMonth()));
  const nextDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), targetNextMonth);
  const todayDate = new Date(y, m, today);
  return Math.round((nextDate.getTime() - todayDate.getTime()) / 86_400_000);
};

const isCardExpired = (mmYY: string): boolean => {
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(mmYY)) return false;
  const [mmStr, yyStr] = mmYY.split("/");
  const mm = Number(mmStr);
  const yyyy = 2000 + Number(yyStr);
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  return yyyy < curYear || (yyyy === curYear && mm < curMonth);
};

const getUpcomingBadge = (card: Card, expired: boolean): { text: string; urgent: boolean } | null => {
  if (expired || card.cardType !== "Credit") return null;
  if (card.dueDay) {
    const d = daysUntilDay(card.dueDay);
    if (d === 0) return { text: "Due today", urgent: true };
    if (d === 1) return { text: "Due tomorrow", urgent: true };
    if (d <= 5) return { text: `Due in ${d}d`, urgent: true };
  }
  if (card.billDay) {
    const d = daysUntilDay(card.billDay);
    if (d === 0) return { text: "Bill today", urgent: false };
    if (d === 1) return { text: "Bill tomorrow", urgent: false };
    if (d <= 3) return { text: `Bill in ${d}d`, urgent: false };
  }
  return null;
};

export function CardTile({ card, onEdit, onDelete, onToast }: CardTileProps) {
  const [revealed, setRevealed] = useState(false);
  const [copiedField, setCopiedField] = useState<"number" | "expiry" | "cvv" | null>(null);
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

  const copyText = async (value: string, field: "number" | "expiry" | "cvv", label: string) => {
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

  const expired = isCardExpired(card.expiry);
  const badge = getUpcomingBadge(card, expired);
  const theme = getBankTheme(card.label);
  const cardStyle = {
    "--card-primary": theme.primaryHex,
    "--card-accent": theme.accentHex,
  } as CSSProperties;

  return (
    <article className="card-tile" style={cardStyle}>
      {expired && (
        <span className="card-expired-watermark" aria-hidden="true">
          EXPIRED
        </span>
      )}
      <header className="card-top">
        <div className="card-brand-row">
          <BankLogo label={card.label} />
          <div className="card-top-text">
            <div className="card-type-row">
              <span className="card-type">{card.cardType}</span>
              {badge && (
                <span className={`card-due-badge ${badge.urgent ? "is-urgent" : ""}`}>
                  {badge.text}
                </span>
              )}
            </div>
            <h2 className="card-label">{card.label}</h2>
          </div>
        </div>
        <div className="card-top-right">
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
            <span className="cvv-inline card-meta-mono">
              {card.expiry}
              <button
                type="button"
                className="cvv-copy-btn"
                onClick={() => copyText(card.expiry, "expiry", "Expiry copied")}
                aria-label={`Copy expiry for ${card.label}`}
                title="Copy expiry"
              >
                {copiedField === "expiry" ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              </button>
            </span>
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
