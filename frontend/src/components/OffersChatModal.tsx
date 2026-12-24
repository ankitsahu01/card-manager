import { FormEvent, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api";
import { OffersChatMessage } from "../types";
import { CloseIcon, FlowerSpinner, SparklesIcon } from "./Icons";

interface OffersChatModalProps {
  open: boolean;
  onClose: () => void;
  onSessionExpired: (message: string) => void;
  onLocked: () => void;
}

const STARTER_PROMPTS = [
  "Flight book karni hai, konsa card use kru?",
  "Amazon & Flipkart par best card?",
  "Swiggy / Zomato dining offers?",
];

const renderBold = (line: string) =>
  line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      part
    )
  );

const formatChatContent = (text: string) =>
  text.split("\n").map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="chat-spacer" />;
    const bullet = trimmed.match(/^[-•*]\s+(.*)$/);
    if (bullet) {
      return (
        <div key={idx} className="chat-bullet">
          <span>•</span>
          <span>{renderBold(bullet[1])}</span>
        </div>
      );
    }
    return (
      <p key={idx} className="chat-para">
        {renderBold(trimmed)}
      </p>
    );
  });

export function OffersChatModal({
  open,
  onClose,
  onSessionExpired,
  onLocked,
}: OffersChatModalProps) {
  const [messages, setMessages] = useState<OffersChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    threadEndRef.current?.scrollIntoView({ behavior: "auto" });
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, open]);

  if (!open) return null;

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const nextHistory = [...messages, { role: "user" as const, content: trimmed }];
    setMessages(nextHistory);
    setInput("");
    setError(null);
    setBusy(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 2500),
      }));
      const res = await api.chatOffers(trimmed, historyPayload);
      setMessages([...nextHistory, { role: "assistant", content: res.reply }]);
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
      setError(err instanceof Error ? err.message : "Could not fetch offers");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offers-chat-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 id="offers-chat-title" className="modal-title offers-title-row">
              <SparklesIcon size={18} />
              <span>AI Offers Assistant</span>
            </h2>
            <p className="modal-desc">
              Ask which of your cards has the best offer (no card numbers shared).
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">
            <CloseIcon />
          </button>
        </header>

        <div className="modal-form offers-chat-body">
          <div className="offers-chat-thread">
            {messages.length === 0 ? (
              <div className="offers-chat-empty">
                <p className="offers-chat-hint">Try asking:</p>
                <div className="offers-starters">
                  {STARTER_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="offers-starter-chip"
                      onClick={() => void sendMessage(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`chat-bubble ${m.role === "user" ? "is-user" : "is-assistant"}`}
                >
                  {m.role === "assistant" ? formatChatContent(m.content) : m.content}
                </div>
              ))
            )}
            {busy && (
              <div className="chat-bubble is-assistant chat-bubble-loading">
                <FlowerSpinner size={16} />
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="offers-chat-form">
            <input
              ref={inputRef}
              type="text"
              className="input"
              maxLength={400}
              placeholder="e.g., Flight book krni hai, konsa card use kru?"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()}>
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
