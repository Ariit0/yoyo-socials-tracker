export type PricingMode = 'distributed' | 'fixed';

// ---------------------------------------------------------------------------
// Drink types
// ---------------------------------------------------------------------------

/**
 * Drink order statuses. Orders start as `tab` or `unpaid`; allowed transitions
 * are enforced server-side (server/src/utils/drinkOrderStatus.ts).
 */
export const DrinkOrderStatus = {
  tab: 'tab', // on card tab, charged with court share later
  unpaid: 'unpaid', // pay in person at the session
  paid: 'paid', // payment received
  refunded: 'refunded', // money returned after payment
  cancelled: 'cancelled', // cancelled by the player or organiser
} as const;

export type DrinkOrderStatus = (typeof DrinkOrderStatus)[keyof typeof DrinkOrderStatus];

/** Drink kind — separates beverages from add-ons like extra toppings. */
export type DrinkKind = 'drink' | 'topping';

/** A reusable catalog drink (shared across all socials). */
export interface CatalogDrink {
  id: string;
  name: string;
  priceCents: number; // base price in integer cents
  kind: DrinkKind;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

/** A drink on one social's menu. */
export interface SocialDrink {
  id: string;
  socialId: string;
  catalogDrinkId: string | null; // catalog drink it was copied from; null = custom one-off drink
  name: string; // snapshot of the catalog name, or a custom name
  priceCents: number; // price snapshot in integer cents, frozen at assignment
  kind: DrinkKind;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

/** A drink order placed by an attendee at a social. */
export interface DrinkOrder {
  id: string;
  socialId: string;
  attendeeId: string; // Payment.id of the attendee who ordered
  attendeeName: string; // snapshot of Payment.participantName at order time
  drinkId: string; // references SocialDrink.id
  qty: number; // positive integer
  unitCents: number; // price snapshot in integer cents at order time
  status: DrinkOrderStatus;
  note?: string; // e.g. "less sugar"
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

export interface Attendance {
  paymentId: string;
  attended: boolean;
  updatedUTC: string;
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amount: number;
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
  waitlistPosition?: number | null; // null = registered, positive int = waitlist position
  version?: number; // optimistic lock counter (server-side, not used by client)
}

export interface SocialSummary {
  id: string;
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  note?: string;
  headcountLimit?: number;
  participants: number;
  totalParticipants: number;
  attendedCount: number;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  createdUTC: string;
  updatedUTC: string;
  deletedUTC?: string | null;
  totalCourtCost: number;
  totalTubesCost: number;
  totalCost: number;
  distributedCost: number;
  chargePerPerson: number;
  projectedRevenue: number;
  potentialProfit: number;
  collectedAmount: number;
  outstandingAmount: number;
  payments: Payment[];
}

export interface CreateSocialInput {
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  headcountLimit?: number;
}

export interface UpdateSocialInput {
  note?: string;
  startTime?: string;
  endTime?: string;
  pricingMode?: PricingMode;
  fixedPrice?: number;
  courtCostPerHour?: number;
  durationHours?: number;
  tubesCostPerSession?: number;
  tubesUsed?: number;
  headcountLimit?: number;
}

export interface PublicSocialInfo {
  id: string;
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  timezone?: string;
  note?: string;
  headcountLimit?: number;
  durationHours: number;
  participants: number;
  attendees: Array<{ id: string; name: string; paid: boolean; waitlistPosition?: number | null }>;
}
