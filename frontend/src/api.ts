import { AuthUser, Card, CardOffersResponse, CardPayload, LockStatus, OffersChatMessage } from "./types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    ...init,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      typeof data?.error === "string" ? data.error : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }

  return data as T;
}

export const api = {
  me: () => request<{ user: AuthUser; lock: LockStatus }>("/api/auth/me"),
  loginWithGoogle: (credential: string) =>
    request<{ user: AuthUser; lock: LockStatus }>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),
  lockApp: () => request<void>("/api/lock/lock", { method: "POST" }),
  setMpin: (mpin: string, currentMpin?: string) =>
    request<{ lock: LockStatus }>("/api/lock/mpin", {
      method: "POST",
      body: JSON.stringify(currentMpin ? { mpin, currentMpin } : { mpin }),
    }),
  verifyMpin: (mpin: string) =>
    request<{ unlocked: boolean }>("/api/lock/mpin/verify", {
      method: "POST",
      body: JSON.stringify({ mpin }),
    }),
  disableLock: (mpin: string) =>
    request<{ lock: LockStatus }>("/api/lock/disable", {
      method: "POST",
      body: JSON.stringify({ mpin }),
    }),
  resetLockWithGoogle: (credential: string) =>
    request<{ lock: LockStatus }>("/api/lock/reset", {
      method: "POST",
      body: JSON.stringify({ credential }),
    }),
  passkeyChallenge: () =>
    request<{ challenge: string; challengeToken: string; allowCredentials: string[] }>(
      "/api/lock/passkey/challenge",
      { method: "POST" }
    ),
  registerPasskey: (payload: { credentialId: string; publicKeySpki: string; alg: number }) =>
    request<{ lock: LockStatus }>("/api/lock/passkey/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  removePasskey: () =>
    request<{ lock: LockStatus }>("/api/lock/passkey", { method: "DELETE" }),
  verifyPasskey: (payload: {
    credentialId: string;
    authenticatorData: string;
    clientDataJSON: string;
    signature: string;
    challengeToken: string;
  }) =>
    request<{ unlocked: boolean }>("/api/lock/passkey/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listCards: () => request<{ cards: Card[] }>("/api/cards"),
  createCard: (payload: CardPayload) =>
    request<{ card: Card }>("/api/cards", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCard: (id: string, payload: CardPayload) =>
    request<{ card: Card }>(`/api/cards/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCard: (id: string) =>
    request<void>(`/api/cards/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getCardOffers: (id: string, force = false) =>
    request<CardOffersResponse>(`/api/cards/${encodeURIComponent(id)}/offers`, {
      method: "POST",
      body: JSON.stringify({ force }),
    }),
  chatOffers: (message: string, history: OffersChatMessage[]) =>
    request<{ reply: string; liveSearch: boolean }>("/api/offers/chat", {
      method: "POST",
      body: JSON.stringify({ message, history }),
    }),
};
