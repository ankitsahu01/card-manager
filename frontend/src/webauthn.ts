import { api } from "./api";

const toBase64Url = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const toBase64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
};

const fromBase64Url = (b64url: string): ArrayBuffer => {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
};

export const isBiometricSupported = (): boolean =>
  typeof window !== "undefined" && Boolean(window.PublicKeyCredential && navigator.credentials);

export const registerDeviceBiometric = async (email: string) => {
  const { challenge } = await api.passkeyChallenge();
  const userId = new TextEncoder().encode(email.slice(0, 64));
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        challenge: fromBase64Url(challenge),
        rp: { name: "CC Manage", id: window.location.hostname },
        user: { id: userId, name: email, displayName: email },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
  } catch (err) {
    if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) {
      throw new Error("Biometric setup cancelled");
    }
    throw err;
  }

  if (!cred) throw new Error("Biometric setup cancelled");
  const resp = cred.response as AuthenticatorAttestationResponse;
  const spki = resp.getPublicKey?.();
  const alg = resp.getPublicKeyAlgorithm?.();
  if (!spki || (alg !== -7 && alg !== -257)) {
    throw new Error("Biometric key format not supported on this browser");
  }

  return api.registerPasskey({
    credentialId: toBase64Url(cred.rawId),
    publicKeySpki: toBase64(spki),
    alg,
  });
};

export const verifyDeviceBiometric = async (): Promise<boolean> => {
  const { challenge, challengeToken, allowCredentials } = await api.passkeyChallenge();
  if (allowCredentials.length === 0) {
    throw new Error("No biometric credential registered");
  }
  let assertion: PublicKeyCredential | null;
  try {
    assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: fromBase64Url(challenge),
        rpId: window.location.hostname,
        allowCredentials: allowCredentials.map((id) => ({
          type: "public-key",
          id: fromBase64Url(id),
        })),
        userVerification: "required",
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
  } catch (err) {
    if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) {
      throw new Error("Biometric unlock cancelled. Enter MPIN or try again.");
    }
    throw err;
  }

  if (!assertion) throw new Error("Biometric unlock cancelled");
  const resp = assertion.response as AuthenticatorAssertionResponse;
  const res = await api.verifyPasskey({
    credentialId: toBase64Url(assertion.rawId),
    authenticatorData: toBase64Url(resp.authenticatorData),
    clientDataJSON: toBase64Url(resp.clientDataJSON),
    signature: toBase64Url(resp.signature),
    challengeToken,
  });
  return res.unlocked;
};
