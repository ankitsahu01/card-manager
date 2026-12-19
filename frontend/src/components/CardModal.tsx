import { FormEvent, useEffect, useState } from "react";
import { Card, CardFinish, CardNetwork, CardPayload, CardType } from "../types";
import { CloseIcon } from "./Icons";

interface CardModalProps {
  open: boolean;
  editingCard: Card | null;
  onClose: () => void;
  onSave: (payload: CardPayload, editingId?: string) => Promise<void>;
}

const FINISHES: { value: CardFinish; label: string }[] = [
  { value: "obsidian", label: "Obsidian" },
  { value: "titanium", label: "Titanium" },
  { value: "sapphire", label: "Sapphire" },
  { value: "emerald", label: "Emerald" },
];

const NETWORKS: CardNetwork[] = ["Visa", "Mastercard", "Amex", "RuPay", "Other"];

const formatNumberInput = (raw: string) =>
  raw
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

const formatExpiryInput = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

export function CardModal({ open, editingCard, onClose, onSave }: CardModalProps) {
  const [cardType, setCardType] = useState<CardType>("Credit");
  const [label, setLabel] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [network, setNetwork] = useState<CardNetwork>("Visa");
  const [finish, setFinish] = useState<CardFinish>("obsidian");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (editingCard) {
      setCardType(editingCard.cardType);
      setLabel(editingCard.label);
      setCardholderName(editingCard.cardholderName);
      setCardNumber("");
      setExpiry(editingCard.expiry);
      setCvv("");
      setNetwork(editingCard.network);
      setFinish(editingCard.finish);
      setNotes(editingCard.notes || "");
    } else {
      setCardType("Credit");
      setLabel("");
      setCardholderName("");
      setCardNumber("");
      setExpiry("");
      setCvv("");
      setNetwork("Visa");
      setFinish("obsidian");
      setNotes("");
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

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: CardPayload = {
        cardType,
        label: label.trim(),
        cardholderName: cardholderName.trim(),
        expiry: expiry.trim(),
        network,
        finish,
        notes: notes.trim(),
      };
      if (cardNumber.trim()) {
        payload.cardNumber = cardNumber.replace(/\D/g, "");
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
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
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

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="field">
            <span className="field-label">Card Type</span>
            <div className="type-toggle">
              {(["Credit", "Debit"] as CardType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={cardType === t ? "is-selected" : ""}
                  onClick={() => setCardType(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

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
              onChange={(e) => setCardNumber(formatNumberInput(e.target.value))}
            />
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
              <select
                className="input"
                value={network}
                onChange={(e) => setNetwork(e.target.value as CardNetwork)}
              >
                {NETWORKS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <div className="field">
              <span className="field-label">Card Finish</span>
              <div className="swatch-row">
                {FINISHES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`swatch-btn swatch-${item.value} ${
                      finish === item.value ? "is-selected" : ""
                    }`}
                    onClick={() => setFinish(item.value)}
                    aria-label={item.label}
                    title={item.label}
                  />
                ))}
              </div>
            </div>
          </div>

          <label className="field">
            <span className="field-label">
              Notes <span className="field-hint">(optional)</span>
            </span>
            <input
              className="input"
              type="text"
              maxLength={300}
              placeholder="e.g., Dining rewards, billing date 15th"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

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
              {saving ? "Saving…" : editingCard ? "Save Changes" : "Save Card"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
