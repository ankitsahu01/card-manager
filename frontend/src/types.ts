export type CardType = "Credit" | "Debit";
export type CardFinish = "obsidian" | "titanium" | "sapphire" | "emerald";
export type CardNetwork = string;

export interface AuthUser {
  email: string;
  name: string;
  picture?: string;
}

export interface LockStatus {
  hasMpin: boolean;
  hasPasskey: boolean;
  unlocked: boolean;
}

export interface Card {
  id: string;
  cardType: CardType;
  label: string;
  network: CardNetwork;
  finish: CardFinish;
  last4: string;
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
  notes: string;
  billDay: number | null;
  dueDay: number | null;
  paidForDueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CardPayload {
  cardType: CardType;
  label: string;
  cardholderName: string;
  cardNumber?: string;
  expiry: string;
  cvv?: string;
  network?: CardNetwork;
  finish?: CardFinish;
  notes?: string;
  billDay?: number | null;
  dueDay?: number | null;
  paidForDueDate?: string | null;
}

export interface CardOfferItem {
  platform: string;
  title: string;
  details: string;
}

export interface CardOffersResponse {
  summary: string;
  offers: CardOfferItem[];
  liveSearch: boolean;
  cached: boolean;
  fetchedAt: string;
}

export interface OffersChatMessage {
  role: "user" | "assistant";
  content: string;
}
