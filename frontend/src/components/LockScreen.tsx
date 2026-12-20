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
  const [showForgot, setShowForgot] = useState(false);
  const bioPromptedRef = useRef(false);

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
      if (err instanceof ApiError && err.status === 401) {
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Incorrect MPIN");
    } finally {
      setBusy(false);
    }
  };

  const handlePinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    setMpin(digits);
    setError(null);
    if (digits.length === 4) {
      void submitMpin(digits);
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

  return (
    <main className="login-page">
      <section className="login-card lock-card" aria-label="Unlock CC Manage">
        <div className="login-brand">
          <span className="brand-mark">
            <LockIcon size={22} />
          </span>
          <h1 className="login-title">CC Manage Locked</h1>
          <p className="login-subtitle">{user.email}</p>
        </div>

        <div className="lock-pin-wrap">
          <label htmlFor="unlock-mpin" className="lock-label">
            Enter 4-digit MPIN
          </label>
          <div className="mpin-dots" aria-hidden="true">
            {[0, 1, 2, 3].map((idx) => (
              <span key={idx} className={`mpin-dot ${idx < mpin.length ? "is-filled" : ""}`} />
            ))}
          </div>
          <input
            id="unlock-mpin"
            type="password"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            autoComplete="one-time-code"
            autoFocus={!hasPasskey}
            disabled={busy}
            value={mpin}
            onChange={(e) => handlePinChange(e.target.value)}
            className="mpin-input"
            aria-label="4-digit MPIN"
          />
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
          {!showForgot ? (
            <button
              type="button"
              className="lock-forgot-btn"
              onClick={() => setShowForgot(true)}
              disabled={busy}
            >
              Forgot MPIN? Verify with Google
            </button>
          ) : (
            <div className="lock-google-reset">
              <p className="lock-reset-hint">Verify your Google account to reset MPIN:</p>
              <GoogleLogin
                onSuccess={(res) => void handleGoogleRecovery(res.credential || "")}
                onError={() => void handleGoogleRecovery("")}
                text="continue_with"
                shape="pill"
                size="medium"
                theme="outline"
              />
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
