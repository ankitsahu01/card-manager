import { GoogleLogin } from "@react-oauth/google";
import { WalletIcon } from "./Icons";

interface LoginViewProps {
  onCredential: (credential: string) => void;
  error: string | null;
  busy: boolean;
}

export function LoginView({ onCredential, error, busy }: LoginViewProps) {
  return (
    <main className="login-page">
      <section className="login-card" aria-label="Sign in">
        <div className="login-brand">
          <span className="brand-mark">
            <WalletIcon size={24} />
          </span>
          <h1 className="login-title">CC Manage</h1>
          <p className="login-subtitle">Sign in with Google to access your cards.</p>
        </div>

        <div className="login-button-wrap">
          {busy ? (
            <span className="login-subtitle">Signing in…</span>
          ) : (
            <GoogleLogin
              onSuccess={(res) => {
                if (res.credential) onCredential(res.credential);
              }}
              onError={() => onCredential("")}
              text="continue_with"
              shape="pill"
              size="large"
              theme="outline"
            />
          )}
        </div>

        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
