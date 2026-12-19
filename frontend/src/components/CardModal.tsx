import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { Card, CardFinish, CardPayload, CardType } from "../types";
import { CameraIcon, CloseIcon, EmvChip, NetworkMark } from "./Icons";
import { BankLogo } from "./BankLogo";
import { scanCardImage } from "../utils/cardScan";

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

const formatNumberInput = (raw: string) =>
  raw
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

const formatExpiryInput = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

const isExpiryInPast = (mmYY: string): boolean => {
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(mmYY)) return false;
  const [mmStr, yyStr] = mmYY.split("/");
  const mm = Number(mmStr);
  const yyyy = 2000 + Number(yyStr);
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  return yyyy < curYear || (yyyy === curYear && mm < curMonth);
};

const detectPreviewNetwork = (digits: string): string => {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^(60|65|81|82|508)/.test(digits)) return "RuPay";
  return "Visa Platinum";
};

export function CardModal({ open, editingCard, onClose, onSave }: CardModalProps) {
  const [cardType, setCardType] = useState<CardType>("Credit");
  const [label, setLabel] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [network, setNetwork] = useState("");
  const [finish, setFinish] = useState<CardFinish>("obsidian");
  const [notes, setNotes] = useState("");
  const [billDay, setBillDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setScanNote(null);
    setScanning(false);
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
      setFinish("obsidian");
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
    const handleScanFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setScanNote(null);
    setScanning(true);
    try {
      const result = await scanCardImage(file);
      if (!result.cardNumber && !result.expiry && !result.cardholderName) {
        setError("Could not read card details clearly. Try better lighting or enter manually.");
        return;
      }
      if (result.cardNumber) {
        setCardNumber(formatNumberInput(result.cardNumber));
        if (!network.trim()) {
          const guessed = detectPreviewNetwork(result.cardNumber);
          if (guessed !== "Visa Platinum") setNetwork(guessed);
        }
      }
      if (result.expiry) setExpiry(result.expiry);
      if (result.cardholderName && !cardholderName.trim()) {
        setCardholderName(result.cardholderName);
      }
      setScanNote("Scanned locally in your browser — please review before saving.");
    } catch {
      setError("Could not scan card image. Please enter details manually.");
    } finally {
      setScanning(false);
    }
  };

  return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const digits = cardNumber.replace(/\D/g, "");
  const previewNumber = cardNumber
    ? cardNumber
    : editingCard
      ? `•••• •••• •••• ${editingCard.last4}`
      : "•••• •••• •••• 0000";
  const previewNetwork = network.trim() || (digits ? detectPreviewNetwork(digits) : "Visa Platinum");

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
      if (isExpiryInPast(trimmedExpiry)) {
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

      const payload: CardPayload = {
        cardType,
        label: label.trim(),
        cardholderName: cardholderName.trim(),
        expiry: expiry.trim(),
        network: network.trim() || undefined,
        finish,
        notes: notes.trim(),
        billDay: parsedBill,
        dueDay: parsedDue,
      };
      if (digits) {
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

  const handleScanFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setScanNote(null);
    setScanning(true);
    try {
      const result = await scanCardImage(file);
      if (!result.cardNumber && !result.expiry && !result.cardholderName) {
        setError("Could not read card details clearly. Try better lighting or enter manually.");
        return;
      }
      if (result.cardNumber) {
        setCardNumber(formatNumberInput(result.cardNumber));
        if (!network.trim()) {
          const guessed = detectPreviewNetwork(result.cardNumber);
          if (guessed !== "Visa Platinum") setNetwork(guessed);
        }
      }
      if (result.expiry) setExpiry(result.expiry);
      if (result.cardholderName && !cardholderName.trim()) {
        setCardholderName(result.cardholderName);
      }
      setScanNote("Scanned locally in your browser — please review before saving.");
    } catch {
      setError("Could not scan card image. Please enter details manually.");
    } finally {
      setScanning(false);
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
            <div className={`card-tile card-tile-preview card-finish-${finish}`}>
              <header className="card-top">
                <div className="card-brand-row">
                  <BankLogo label={label} />
                  <div className="card-top-text">
                    <span className="card-type">{cardType}</span>
                    <h3 className="card-label">{label.trim() || "Card Label"}</h3>
                  </div>
                </div>
                <EmvChip light={finish === "titanium"} />
              </header>

              <div className="card-middle">
                <p className="card-number">{previewNumber}</p>
              </div>

              <footer className="card-bottom">
                <div className="card-meta-group">
                  <div>
                    <span className="card-meta-label">Cardholder</span>
                    <span className="card-meta-value card-meta-holder">
                      {cardholderName.trim() || "Your Name"}
                    </span>
                  </div>
                  <div>
                    <span className="card-meta-label">Expires</span>
                    <span className="card-meta-mono">{expiry || "MM/YY"}</span>
                  </div>
                  <div>
                    <span className="card-meta-label">CVV</span>
                    <span className="card-meta-mono">{cvv ? "•".repeat(cvv.length) : "•••"}</span>
                  </div>
                </div>
                <NetworkMark network={previewNetwork} />
              </footer>
            </div>

            <div className="preview-finish-picker">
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
          </aside>

          <form className="modal-form" onSubmit={handleSubmit}>
            <div className="field-inline-row field-inline-split">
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

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={handleScanFile}
              />
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={scanning || saving}
                onClick={() => fileInputRef.current?.click()}
                title="Scan card photo locally in your browser (never uploaded)"
              >
                <CameraIcon size={15} />
                <span>{scanning ? "Scanning…" : "Scan Card"}</span>
              </button>
            </div>

            {scanNote && (
              <p className="scan-note" role="status">
                {scanNote}
              </p>
            )}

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
                <input
                  className="input"
                  type="text"
                  maxLength={40}
                  placeholder="Visa Platinum"
                  value={network}
                  onChange={(e) => setNetwork(e.target.value)}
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
                {saving ? "Saving…" : editingCard ? "Save Changes" : "Save Card"}
              </button>
            </footer>
          </form>
        </div>
      </div>
    </div>
  );
}
