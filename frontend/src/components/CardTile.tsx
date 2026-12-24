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
  ShareIcon,
  SparklesIcon,
  TrashIcon,
} from "./Icons";
import { BankLogo, getBankTheme } from "./BankLogo";

interface CardTileProps {
  card: Card;
  onEdit: (card: Card) => void;
  onDelete: (card: Card) => void;
  onTogglePaid: (card: Card, paidForDueDate: string | null) => Promise<void> | void;
  onOpenOffers: (card: Card) => void;
  onToast: (message: string) => void;
}

const formatCardNumber = (digits: string, revealed: boolean, last4: string) => {
  if (!revealed) {
    return `•••• •••• •••• ${last4}`;
  }
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
};

const AUTO_HIDE_MS = 30_000;

const formatOrdinal = (day: number): string => {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const mod10 = day % 10;
  if (mod10 === 1) return `${day}st`;
  if (mod10 === 2) return `${day}nd`;
  if (mod10 === 3) return `${day}rd`;
  return `${day}th`;
};

const getNextDueDate = (day: number): Date => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();

  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const targetThisMonth = Math.min(day, daysInMonth(y, m));
  if (targetThisMonth >= today) {
    return new Date(y, m, targetThisMonth);
  }
  const nextMonth = new Date(y, m + 1, 1);
  const targetNextMonth = Math.min(day, daysInMonth(nextMonth.getFullYear(), nextMonth.getMonth()));
  return new Date(nextMonth.getFullYear(), nextMonth.getMonth(), targetNextMonth);
};

export const daysUntilDay = (day: number): number => {
  const now = new Date();
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((getNextDueDate(day).getTime() - todayDate.getTime()) / 86_400_000);
};

export const getNextDueDateKey = (day: number): string => {
  const d = getNextDueDate(day);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

export const isCardExpired = (mmYY: string): boolean => {
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(mmYY)) return false;
  const [mmStr, yyStr] = mmYY.split("/");
  const mm = Number(mmStr);
  const yyyy = 2000 + Number(yyStr);
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  return yyyy < curYear || (yyyy === curYear && mm < curMonth);
};

type BadgeVariant = "default" | "urgent";

const getUpcomingBadge = (
  card: Card,
  expired: boolean,
  isPaid: boolean
): { text: string; variant: BadgeVariant } | null => {
  if (expired || card.cardType !== "Credit" || isPaid) return null;
  if (card.dueDay) {
    const d = daysUntilDay(card.dueDay);
    if (d === 0) return { text: "Due today", variant: "urgent" };
    if (d === 1) return { text: "Due tomorrow", variant: "urgent" };
    if (d <= 5) return { text: `Due in ${d}d`, variant: "urgent" };
  }
  if (card.billDay) {
    const d = daysUntilDay(card.billDay);
    if (d === 0) return { text: "Bill today", variant: "default" };
    if (d === 1) return { text: "Bill tomorrow", variant: "default" };
    if (d <= 3) return { text: `Bill in ${d}d`, variant: "default" };
  }
  return null;
};

export function CardTile({ card, onEdit, onDelete, onTogglePaid, onOpenOffers, onToast }: CardTileProps) {
  const [revealed, setRevealed] = useState(false);
  const [copiedField, setCopiedField] = useState<"number" | "expiry" | "cvv" | null>(null);
  const [savingPaid, setSavingPaid] = useState(false);
  const hideTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const maskOnLeave = () => {
      if (document.hidden || !document.hasFocus()) {
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        setRevealed(false);
      }
    };
    window.addEventListener("blur", maskOnLeave);
    window.addEventListener("pagehide", maskOnLeave);
    document.addEventListener("visibilitychange", maskOnLeave);
    return () => {
      window.removeEventListener("blur", maskOnLeave);
      window.removeEventListener("pagehide", maskOnLeave);
      document.removeEventListener("visibilitychange", maskOnLeave);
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

  const shareCard = async () => {
    const formattedNumber = card.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 ");
    const text = `${card.label} - ${card.network}\n${formattedNumber}\n${card.expiry}\n${card.cvv}`;
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      onToast("Card details copied to share");
    } catch {
      onToast("Could not share card details");
    }
  };

  const expired = isCardExpired(card.expiry);
  const currentDueKey = card.cardType === "Credit" && card.dueDay ? getNextDueDateKey(card.dueDay) : null;
  const isPaid = Boolean(currentDueKey && card.paidForDueDate === currentDueKey);
  const badge = getUpcomingBadge(card, expired, isPaid);

  const handleTogglePaid = async () => {
    if (!currentDueKey || savingPaid) return;
    setSavingPaid(true);
    try {
      await onTogglePaid(card, isPaid ? null : currentDueKey);
    } finally {
      setSavingPaid(false);
    }
  };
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
              {badge &&
                (currentDueKey && badge.variant === "urgent" ? (
                  <button
                    type="button"
                    className="card-due-badge card-due-badge-btn is-urgent"
                    onClick={handleTogglePaid}
                    disabled={savingPaid}
                    title="Mark bill as paid"
                  >
                    {badge.text}
                  </button>
                ) : (
                  <span className="card-due-badge">{badge.text}</span>
                ))}
            </div>
            <h2 className="card-label">{card.label}</h2>
          </div>
        </div>
        <div className="card-top-right">
          <button
            type="button"
            className="card-icon-btn"
            onClick={() => onOpenOffers(card)}
            aria-label={`AI offers for ${card.label}`}
            title="AI Offers"
          >
            <SparklesIcon size={15} />
          </button>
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

      <div className="card-center-block">
        <div className="card-center-info">
          <div className="card-middle">
            <div className="card-number-inline">
              <p className="card-number">{formatCardNumber(card.cardNumber, revealed, card.last4)}</p>
              <button
                type="button"
                className={`cvv-copy-btn ${copiedField === "number" ? "is-copied" : ""}`}
                onClick={() => copyText(card.cardNumber, "number", "Card number copied")}
                aria-label={`Copy card number ending in ${card.last4}`}
                title="Copy card number"
              >
                {copiedField === "number" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              </button>
            </div>
          </div>

          <div className="card-expiry-row">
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
        </div>

        <div className="card-actions-inline">
          <button
            type="button"
            className="card-icon-btn"
            onClick={toggleReveal}
            aria-label={revealed ? `Hide ${card.label} details` : `Reveal ${card.label} details`}
            title={revealed ? "Hide details" : "Show details (auto-hides in 30s)"}
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
          <button
            type="button"
            className="card-icon-btn"
            onClick={() => void shareCard()}
            aria-label={`Share ${card.label}`}
            title="Share card"
          >
            <ShareIcon size={15} />
          </button>
        </div>
      </div>

      <footer className="card-bottom">
        <span className="card-meta-value card-meta-holder">{card.cardholderName}</span>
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
          {currentDueKey && !expired && (
            <button
              type="button"
              className={`card-mark-paid-btn ${isPaid ? "is-paid" : ""}`}
              onClick={handleTogglePaid}
              disabled={savingPaid}
              title={isPaid ? "Click to mark bill unpaid" : "Click to mark bill as paid"}
            >
              {isPaid && <CheckIcon size={11} />}
              {isPaid ? "Paid" : "Mark paid"}
            </button>
          )}
        </div>
      ) : null}
    </article>
  );
}
