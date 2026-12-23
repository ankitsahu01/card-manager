import { FormEvent, useEffect, useRef, useState, type CSSProperties } from "react";
import { Card, CardPayload, CardType } from "../types";
import { CloseIcon, FlowerSpinner, NetworkMark } from "./Icons";
import { BankLogo, getBankTheme } from "./BankLogo";
import { isCardExpired } from "./CardTile";

interface CardModalProps {
  open: boolean;
  editingCard: Card | null;
  onClose: () => void;
  onSave: (payload: CardPayload, editingId?: string) => Promise<void>;
}

const formatNumberInput = (raw: string) =>
  raw
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

const formatExpiryInput = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

const detectNetworkFromDigits = (digits: string): string => {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^6011/.test(digits)) return "Discover";
  if (/^(6521|6522|60|81|82|508|353|356)/.test(digits)) return "RuPay";
  if (/^6(4[4-9]|5)/.test(digits)) return "Discover";
  if (/^(30[0-5]|36|38)/.test(digits)) return "Diners";
  return "";
};

const isValidLuhn = (digits: string): boolean => {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
};

export function CardModal({ open, editingCard, onClose, onSave }: CardModalProps) {
  const [cardType, setCardType] = useState<CardType>("Credit");
  const [label, setLabel] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [network, setNetwork] = useState("");
  const [notes, setNotes] = useState("");
  const [billDay, setBillDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const networkManualRef = useRef(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setVisible(false);
    const timer = window.setTimeout(() => setRendered(false), 220);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    networkManualRef.current = Boolean(editingCard);
    if (editingCard) {
      setCardType(editingCard.cardType);
      setLabel(editingCard.label);
      setCardholderName(editingCard.cardholderName);
      setCardNumber("");
      setExpiry(editingCard.expiry);
      setCvv("");
      setNetwork(editingCard.network);
      setNotes(editingCard.notes || "");
      setBillDay(editingCard.billDay ? String(editingCard.billDay) : "");
      setDueDay(editingCard.dueDay ? String(editingCard.dueDay) : "");
    } else {
      setCardType("Credit");
      setLabel("");
      setCardholderName("");
      setCardNumber("");
      setExpiry("");
      setCvv("");
      setNetwork("");
      setNotes("");
      setBillDay("");
      setDueDay("");
    }
  }, [open, editingCard]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  const digits = cardNumber.replace(/\D/g, "");
  const previewNumber = cardNumber
    ? cardNumber
    : editingCard
      ? `•••• •••• •••• ${editingCard.last4}`
      : "•••• •••• •••• 0000";
  const previewNetwork = network.trim() || "Network";
  const previewTheme = getBankTheme(label);
  const previewStyle = {
    "--card-primary": previewTheme.primaryHex,
    "--card-accent": previewTheme.accentHex,
  } as CSSProperties;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const trimmedExpiry = expiry.trim();
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(trimmedExpiry)) {
        setError("Expiry must be MM/YY");
        setSaving(false);
        return;
      }
      if (isCardExpired(trimmedExpiry)) {
        setError("Expiry date cannot be in the past");
        setSaving(false);
        return;
      }

      const parseDay = (raw: string): number | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const n = Number(trimmed);
        return Number.isInteger(n) && n >= 1 && n <= 31 ? n : NaN;
      };
      const parsedBill = cardType === "Credit" ? parseDay(billDay) : null;
      const parsedDue = cardType === "Credit" ? parseDay(dueDay) : null;
      if (Number.isNaN(parsedBill) || Number.isNaN(parsedDue)) {
        setError("Bill & due days must be between 1 and 31");
        setSaving(false);
        return;
      }

      if (!network.trim()) {
        setError("Network is required");
        setSaving(false);
        return;
      }

      const payload: CardPayload = {
        cardType,
        label: label.trim(),
        cardholderName: cardholderName.trim(),
        expiry: expiry.trim(),
        network: network.trim(),
        notes: notes.trim(),
        billDay: parsedBill,
        dueDay: parsedDue,
      };
      if (digits) {
        if (!isValidLuhn(digits)) {
          setError("Invalid card number");
          setSaving(false);
          return;
        }
        payload.cardNumber = digits;
      } else if (!editingCard) {
        setError("Card number is required");
        setSaving(false);
        return;
      }
      if (cvv.trim()) {
        payload.cvv = cvv.trim();
      } else if (!editingCard) {
        setError("CVV is required");
        setSaving(false);
        return;
      }
      await onSave(payload, editingCard?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save card");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`modal-backdrop modal-animated ${visible ? "is-open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!visible}
      aria-labelledby="card-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel-wide">
        <header className="modal-header">
          <div>
            <h2 id="card-modal-title" className="modal-title">
              {editingCard ? "Edit Card Details" : "Add Card Details"}
            </h2>
            <p className="modal-desc">
              {editingCard
                ? `Updating ${editingCard.label} (•••• ${editingCard.last4}).`
                : "Save a new Credit or Debit card to your vault."}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">
            <CloseIcon />
          </button>
        </header>

        <div className="modal-layout">
          <aside className="modal-preview-col" aria-label="Card preview">
            <span className="field-label preview-heading">Live Preview</span>
            <div className="card-tile card-tile-preview" style={previewStyle}>
              <header className="card-top">
                <div className="card-brand-row">
                  <BankLogo label={label} />
                  <div className="card-top-text">
                    <span className="card-type">{cardType}</span>
                    <h3 className="card-label">{label.trim() || "Card Label"}</h3>
                  </div>
                </div>
              </header>

              <div className="card-center-block">
                <div className="card-center-info">
                  <div className="card-middle">
                    <p className="card-number">{previewNumber}</p>
                  </div>

                  <div className="card-expiry-row">
                    <div>
                      <span className="card-meta-label">Expires</span>
                      <span className="card-meta-mono">{expiry || "MM/YY"}</span>
                    </div>
                    <div>
                      <span className="card-meta-label">CVV</span>
                      <span className="card-meta-mono">{cvv ? "•".repeat(cvv.length) : "•••"}</span>
                    </div>
                  </div>
                </div>
              </div>

              <footer className="card-bottom">
                <span className="card-meta-value card-meta-holder">
                  {cardholderName.trim() || "Your Name"}
                </span>
                <NetworkMark network={previewNetwork} />
              </footer>
            </div>
          </aside>

          <form className="modal-form" onSubmit={handleSubmit}>
            <div className="field-inline-row">
              <div className="radio-row" role="radiogroup" aria-label="Card Type">
                {(["Credit", "Debit"] as CardType[]).map((t) => (
                  <label key={t} className="radio-option">
                    <input
                      type="radio"
                      name="cardType"
                      value={t}
                      checked={cardType === t}
                      onChange={() => setCardType(t)}
                    />
                    <span>{t} Card</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="field-row-2">
              <label className="field">
                <span className="field-label">Card Label</span>
                <input
                  className="input"
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g., HDFC Millennia"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>

              <label className="field">
                <span className="field-label">Cardholder Name</span>
                <input
                  className="input"
                  type="text"
                  required
                  maxLength={80}
                  placeholder="Name on card"
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">
                Card Number{" "}
                {editingCard && (
                  <span className="field-hint">(leave blank to keep •••• {editingCard.last4})</span>
                )}
              </span>
              <input
                className="input input-mono"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={23}
                required={!editingCard}
                placeholder={editingCard ? `•••• •••• •••• ${editingCard.last4}` : "4532 8910 4421 9084"}
                value={cardNumber}
                onChange={(e) => {
                  const formatted = formatNumberInput(e.target.value);
                  setCardNumber(formatted);
                  if (!editingCard && !networkManualRef.current) {
                    setNetwork(detectNetworkFromDigits(formatted.replace(/\D/g, "")));
                  }
                }}
              />
              {digits.length >= 12 && !isValidLuhn(digits) && (
                <span className="field-error">Invalid card number</span>
              )}
            </label>

            <div className="field-row-2">
              <label className="field">
                <span className="field-label">Expiry Date</span>
                <input
                  className="input input-mono"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={5}
                  required
                  placeholder="MM/YY"
                  value={expiry}
                  onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                />
              </label>
              <label className="field">
                <span className="field-label">
                  Security Code {editingCard && <span className="field-hint">(optional)</span>}
                </span>
                <input
                  className="input input-mono"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={4}
                  required={!editingCard}
                  placeholder={editingCard ? "Keep existing" : "CVV"}
                  value={cvv}
                  onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </label>
            </div>

            <div className="field-row-2">
              <label className="field">
                <span className="field-label">Network</span>
                <input
                  className="input"
                  type="text"
                  required
                  maxLength={40}
                  placeholder="e.g., Visa Platinum"
                  value={network}
                  onChange={(e) => {
                    const next = e.target.value;
                    networkManualRef.current = !editingCard ? next.trim().length > 0 : true;
                    setNetwork(next);
                  }}
                />
              </label>

              <label className="field">
                <span className="field-label">
                  Notes <span className="field-hint">(optional)</span>
                </span>
                <input
                  className="input"
                  type="text"
                  maxLength={300}
                  placeholder="e.g., Dining rewards"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </div>

            {cardType === "Credit" && (
              <div className="field-row-2">
                <label className="field">
                  <span className="field-label">
                    Bill generates on <span className="field-hint">(optional)</span>
                  </span>
                  <input
                    className="input input-mono"
                    type="number"
                    min={1}
                    max={31}
                    inputMode="numeric"
                    placeholder="e.g., 18"
                    value={billDay}
                    onChange={(e) => setBillDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  />
                </label>
                <label className="field">
                  <span className="field-label">
                    Due day <span className="field-hint">(optional)</span>
                  </span>
                  <input
                    className="input input-mono"
                    type="number"
                    min={1}
                    max={31}
                    inputMode="numeric"
                    placeholder="e.g., 5"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  />
                </label>
              </div>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <footer className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <FlowerSpinner size={16} /> : editingCard ? "Save Changes" : "Save Card"}
              </button>
            </footer>
          </form>
        </div>
      </div>
    </div>
  );
}
