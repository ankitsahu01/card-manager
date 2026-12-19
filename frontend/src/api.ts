import { AuthUser, Card, CardPayload } from "./types";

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
  me: () => request<{ user: AuthUser }>("/api/auth/me"),
  loginWithGoogle: (credential: string) =>
    request<{ user: AuthUser }>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),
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
};
