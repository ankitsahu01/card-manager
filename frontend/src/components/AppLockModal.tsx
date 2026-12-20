import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { AuthUser, LockStatus } from "../types";
import { isBiometricSupported, registerDeviceBiometric } from "../webauthn";
import { CloseIcon, FingerprintIcon, FlowerSpinner, LockIcon } from "./Icons";

interface AppLockModalProps {
  open: boolean;
  user: AuthUser;
  lockStatus: LockStatus;
  onClose: () => void;
  onLockUpdated: (lock: LockStatus) => void;
  onLockNow: () => void;
  onSessionExpired: (message: string) => void;
  onToast: (message: string) => void;
}

export function AppLockModal({
  open,
  user,
  lockStatus,
  onClose,
  onLockUpdated,
  onLockNow,
  onSessionExpired,
  onToast,
}: AppLockModalProps) {
  const [currentMpin, setCurrentMpin] = useState("");
  const [mpin, setMpin] = useState("");
  const [confirmMpin, setConfirmMpin] = useState("");
  const [saving, setSaving] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [enableBioOnSetup, setEnableBioOnSetup] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentMpin("");
    setMpin("");
    setConfirmMpin("");
    setError(null);
    setSaving(false);
    setBioBusy(false);
    setEnableBioOnSetup(true);
  }, [open]);

  if (!open) return null;

  const biometricAvailable = isBiometricSupported();

  const handleSaveMpin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (lockStatus.hasMpin && !/^\d{4}$/.test(currentMpin)) {
      setError("Current MPIN must be 4 digits");
      return;
    }
    if (!/^\d{4}$/.test(mpin)) {
      setError("MPIN must be 4 digits");
      return;
    }
    if (mpin !== confirmMpin) {
      setError("MPINs do not match");
      return;
    }
    setSaving(true);
    try {
      const { lock } = await api.setMpin(mpin, lockStatus.hasMpin ? currentMpin : undefined);
      sessionStorage.setItem("cc_unlocked", "1");
      if (!lockStatus.hasMpin && enableBioOnSetup && biometricAvailable) {
        try {
          const { lock: bioLock } = await registerDeviceBiometric(user.email);
          onLockUpdated(bioLock);
          onToast("App Lock & Biometrics enabled");
          onClose();
          return;
        } catch {
          onLockUpdated(lock);
          onToast("MPIN enabled (biometrics skipped)");
          onClose();
          return;
        }
      }
      onLockUpdated(lock);
      onToast(lockStatus.hasMpin ? "MPIN updated" : "App Lock enabled (2m timeout)");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onClose();
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save MPIN");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveLock = async () => {
    if (saving) return;
    setError(null);
    if (!/^\d{4}$/.test(currentMpin)) {
      setError("Enter current 4-digit MPIN to remove lock");
      return;
    }
    setSaving(true);
    try {
      const { lock } = await api.disableLock(currentMpin);
      sessionStorage.setItem("cc_unlocked", "1");
      onLockUpdated(lock);
      onToast("App Lock removed");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onClose();
        onSessionExpired(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not remove App Lock");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBiometric = async () => {
    if (bioBusy) return;
    setError(null);
    setBioBusy(true);
    try {
      if (lockStatus.hasPasskey) {
        const { lock } = await api.removePasskey();
        onLockUpdated(lock);
        onToast("Biometric unlock disabled");
      } else {
        const { lock } = await registerDeviceBiometric(user.email);
        onLockUpdated(lock);
        onToast("Biometric unlock enabled");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update biometric setting");
    } finally {
      setBioBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-lock-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            <h2 id="app-lock-title" className="modal-title">
              App Lock
            </h2>
            <p className="modal-desc">Auto-locks after 2 minutes of inactivity.</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </header>

        <form onSubmit={handleSaveMpin} className="modal-form">
          {lockStatus.hasMpin && (
            <div className="field">
              <label htmlFor="current-mpin" className="field-label">
                Current 4-digit MPIN
              </label>
              <input
                id="current-mpin"
                className="input input-mono"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                value={currentMpin}
                onChange={(e) => setCurrentMpin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="set-mpin" className="field-label">
              {lockStatus.hasMpin ? "New 4-digit MPIN" : "Set 4-digit MPIN"}
            </label>
            <input
              id="set-mpin"
              className="input input-mono"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={mpin}
              onChange={(e) => setMpin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </div>

          <div className="field">
            <label htmlFor="confirm-mpin" className="field-label">
              Confirm 4-digit MPIN
            </label>
            <input
              id="confirm-mpin"
              className="input input-mono"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={confirmMpin}
              onChange={(e) => setConfirmMpin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </div>

          {biometricAvailable && (
            <div className="lock-bio-row">
              <div>
                <p className="lock-bio-title">Biometric Unlock</p>
                <p className="lock-bio-sub">Face ID, Touch ID, or Fingerprint</p>
              </div>
              {lockStatus.hasMpin ? (
                <button
                  type="button"
                  className={`btn ${lockStatus.hasPasskey ? "btn-secondary" : "btn-primary"}`}
                  onClick={() => void handleToggleBiometric()}
                  disabled={bioBusy}
                >
                  {bioBusy ? (
                    <FlowerSpinner size={15} />
                  ) : (
                    <>
                      <FingerprintIcon size={15} />
                      <span>{lockStatus.hasPasskey ? "Disable" : "Enable"}</span>
                    </>
                  )}
                </button>
              ) : (
                <input
                  type="checkbox"
                  checked={enableBioOnSetup}
                  onChange={(e) => setEnableBioOnSetup(e.target.checked)}
                  aria-label="Enable Biometric Unlock"
                  style={{ width: 18, height: 18, accentColor: "var(--primary)", cursor: "pointer" }}
                />
              )}
            </div>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <footer className="modal-footer">
            {lockStatus.hasMpin && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void handleRemoveLock()}
                  disabled={saving}
                >
                  Remove Lock
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                >
                  <LockIcon size={15} />
                  <span>Lock Now</span>
                </button>
              </>
            )}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <FlowerSpinner size={16} /> : lockStatus.hasMpin ? "Update MPIN" : "Enable Lock"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
