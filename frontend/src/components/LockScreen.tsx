import { useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { api, ApiError } from "../api";
import { AuthUser, LockStatus } from "../types";
import { verifyDeviceBiometric } from "../webauthn";
import { FingerprintIcon, FlowerSpinner, LockIcon } from "./Icons";

interface LockScreenProps {
  user: AuthUser;
  hasPasskey: boolean;
  onUnlocked: () => void;
  onResetLock: (lock: LockStatus) => void;
  onSessionExpired: (message: string) => void;
}

export function LockScreen({
  user,
  hasPasskey,
  onUnlocked,
  onResetLock,
  onSessionExpired,
}: LockScreenProps) {
  const [mpin, setMpin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bioPromptedRef = useRef(false);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  const handleBiometric = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await verifyDeviceBiometric();
      onUnlocked();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Biometric unlock failed");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (hasPasskey && !bioPromptedRef.current) {
      bioPromptedRef.current = true;
      void handleBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPasskey]);

  const submitMpin = async (pin: string) => {
    if (busy || pin.length !== 4) return;
    setBusy(true);
    setError(null);
    try {
      await api.verifyMpin(pin);
      onUnlocked();
    } catch (err) {
      setMpin("");
      if (!hasPasskey) digitRefs.current[0]?.focus();
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Incorrect MPIN");
    } finally {
      setBusy(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    setError(null);
    if (cleaned.length > 1) {
      const next = cleaned.slice(0, 4);
      setMpin(next);
      const targetIdx = Math.min(3, next.length);
      digitRefs.current[targetIdx]?.focus();
      if (next.length === 4) void submitMpin(next);
      return;
    }
    const chars = mpin.padEnd(4, " ").split("");
    chars[index] = cleaned || " ";
    const next = chars.join("").trimEnd().replace(/ /g, "");
    setMpin(next);
    if (cleaned && index < 3) {
      digitRefs.current[index + 1]?.focus();
    }
    if (next.length === 4) {
      void submitMpin(next);
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !mpin[index] && index > 0) {
      const next = mpin.slice(0, index - 1);
      setMpin(next);
      digitRefs.current[index - 1]?.focus();
    }
  };

  const handleGoogleRecovery = async (credential: string) => {
    if (!credential) {
      setError("Google verification cancelled");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { lock } = await api.resetLockWithGoogle(credential);
      onResetLock(lock);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify Google account");
    } finally {
      setBusy(false);
    }
  };

  const firstName = (user.name || user.email.split("@")[0] || "").trim().split(/\s+/)[0];

  return (
    <main className="login-page">
      <section className="login-card lock-card" aria-label="Unlock CC Manage">
        <div className="login-brand">
          <span className="brand-mark">
            <LockIcon size={22} />
          </span>
          <h1 className="login-title">CC Manage Locked</h1>
          <p className="login-subtitle">{firstName}</p>
        </div>

        <div className="lock-pin-wrap">
          <span className="lock-label">Enter 4-digit MPIN</span>
          <div className="mpin-boxes" role="group" aria-label="4-digit MPIN">
            {[0, 1, 2, 3].map((idx) => (
              <input
                key={idx}
                ref={(el) => {
                  digitRefs.current[idx] = el;
                }}
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                autoFocus={!hasPasskey && idx === 0}
                disabled={busy}
                value={mpin[idx] || ""}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                className="mpin-box"
                aria-label={`MPIN digit ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        {busy && (
          <div className="lock-busy">
            <FlowerSpinner size={20} />
          </div>
        )}

        {hasPasskey && !busy && (
          <button
            type="button"
            className="btn btn-secondary lock-bio-btn"
            onClick={() => void handleBiometric()}
          >
            <FingerprintIcon size={17} />
            <span>Unlock with Biometrics</span>
          </button>
        )}

        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        <div className="lock-forgot-wrap">
          <div className="lock-google-reset">
            <p className="lock-reset-hint">Forgot MPIN? Reset with Google:</p>
            <GoogleLogin
              onSuccess={(res) => void handleGoogleRecovery(res.credential || "")}
              onError={() => void handleGoogleRecovery("")}
              text="continue_with"
              shape="pill"
              size="medium"
              theme="outline"
            />
          </div>
        </div>
      </section>
    </main>
  );
}
