export type PricingMode = 'distributed' | 'fixed';

/** Drink order statuses — used to track the lifecycle of each order. */
export const DrinkOrderStatus = {
  pending: 'pending',
  paid: 'paid',
  refunded: 'refunded',
  expired: 'expired',
  tab: 'tab',
  unpaid: 'unpaid',
  cancelled: 'cancelled',
} as const;

export type DrinkOrderStatus = (typeof DrinkOrderStatus)[keyof typeof DrinkOrderStatus];

/** Drink kind — separates beverages from add-ons like extra toppings. */
export type DrinkKind = 'drink' | 'topping';

/** A master drink template (shared across all socials). */
export interface MasterDrink {
  id: string;
  name: string;
  priceCents: number;
  kind: DrinkKind;
  active: boolean;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

/** A drink assigned to a specific social (price snapshot from master + optional custom name). */
export interface SocialDrink {
  id: string;
  socialId: string;
  masterDrinkId: string | null; // null = custom one-off drink
  name: string;
  priceCents: number;
  kind: DrinkKind;
  active: boolean;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

/** A drink order placed by an attendee at a specific social. */
export interface DrinkOrder {
  id: string;
  socialId: string;
  attendeeId: string; // UUID referencing the attendee
  attendeeName: string;
  drinkId: string;
  qty: number;
  unitCents: number; // price snapshot at order time
  status: DrinkOrderStatus;
  note: string | null; // e.g. "less sugar"
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

/** Per-social drinks data stored in data/drinks/{socialId}.json. */
export interface DrinksStoreData {
  socialId: string;
  masterDrinks: MasterDrink[];
  socialDrinks: SocialDrink[];
  orders: DrinkOrder[];
}

export interface Social {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD — always the LOCAL date of the event
  startTime?: string; // HH:MM — session start time (local)
  endTime?: string; // HH:MM — session end time (local)
  timezone?: string; // IANA timezone (e.g. "Australia/Sydney"). Used for registration cutoffs.
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number; // cost per tube
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  headcountLimit?: number; // optional max registered attendees; excess go to waitlist
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
  participantNames?: string[];
}

export interface Attendance {
  paymentId: string;
  attended: boolean;
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amount: number;
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  waitlistPosition?: number | null; // null = registered attendee, positive int = waitlist position
  version: number; // optimistic lock counter — incremented on every mutation
}

export interface SocialSummary extends Social {
  participants: number;
  totalParticipants: number;
  attendedCount: number;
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

export interface StoreData {
  socials: Social[];
  payments: Payment[];
  attendances: Attendance[];
  masterDrinks: MasterDrink[];
  socialDrinksBySocial: Map<string, SocialDrink[]>;
}
