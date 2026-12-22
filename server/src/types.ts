export type PricingMode = 'distributed' | 'fixed';

/**
 * Drink order statuses. Orders start as `tab` or `unpaid`; allowed transitions
 * live in utils/drinkOrderStatus.ts.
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

/** A reusable catalog drink (shared across all socials). Stored in drinks/catalog.json. */
export interface CatalogDrink {
  id: string;
  name: string;
  priceMinor: number; // base price in integer minor units of `currency` (650 = $6.50 AUD)
  currency: string; // ISO 4217 code, e.g. 'AUD'
  kind: DrinkKind;
  /** Put on a new social's menu when it is created with `addDefaultDrinks`. */
  isDefault?: boolean;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

/** A drink on one social's menu. Stored in drinks/menus/{socialId}.json. */
export interface SocialDrink {
  id: string;
  socialId: string;
  catalogDrinkId: string | null; // catalog drink it was copied from; null = custom one-off drink
  name: string; // snapshot of the catalog name, or a custom name
  priceMinor: number; // price snapshot in integer minor units, frozen at assignment
  currency: string; // ISO 4217 code — always the social's currency
  kind: DrinkKind;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

/** A drink order placed by an attendee at a social. Stored in drinks/orders/{socialId}.json. */
/** A topping added to an ordered drink — a snapshot of the menu topping at order time. */
export interface OrderTopping {
  drinkId: string; // SocialDrink.id of a kind 'topping' menu item
  name: string;
  unitPriceMinor: number; // added once per drink
}

export interface DrinkOrder {
  id: string;
  socialId: string;
  attendeeId: string; // Payment.id of the attendee who ordered
  attendeeName: string; // snapshot of Payment.participantName at order time
  drinkId: string; // references SocialDrink.id (a 'drink'; legacy orders may reference a topping)
  drinkName?: string; // snapshot of the drink's name; missing on orders placed before toppings
  toppings: OrderTopping[]; // add-ons, each once per drink; [] for legacy orders (backfilled on read)
  qty: number; // positive integer
  unitPriceMinor: number; // the drink's price snapshot (minor units), excluding toppings
  currency: string; // ISO 4217 code — snapshot of the drink's currency
  status: DrinkOrderStatus;
  /** The open status ('tab' | 'unpaid') an order had when marked paid, so un-marking restores it. */
  paidFrom?: DrinkOrderStatus;
  /** When the organiser ticked the drink off as made (prep queue); null/missing = still to make. */
  preparedUTC?: string | null;
  note?: string; // e.g. "less sugar"
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

export interface Social {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD — always the LOCAL date of the event
  startTime?: string; // HH:MM — session start time (local)
  endTime?: string; // HH:MM — session end time (local)
  timezone?: string; // IANA timezone (e.g. "Australia/Sydney"). Used for registration cutoffs.
  note?: string;
  // Money is integer minor units of `currency` (2500 = $25.00 AUD), like drinks.
  courtCostPerHourMinor: number;
  tubesCostPerSessionMinor: number; // cost per tube
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPriceMinor?: number;
  headcountLimit?: number; // optional max registered attendees; excess go to waitlist
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
  currency?: string; // ISO 4217 code for all of the social's money; missing = 'AUD' (see utils/currency.ts)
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
  amountMinor: number; // integer minor units of the social's currency
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  waitlistPosition?: number | null; // null = registered attendee, positive int = waitlist position
  version: number; // optimistic lock counter — incremented on every mutation
  registrationTokenHash?: string; // SHA-256 of the return-link token; server-only, stripped from all responses
}

/** A payment as sent to the organiser: with the attendee's attendance mark (not stored on the payment). */
export interface PaymentSummary extends Payment {
  attended: boolean;
}

export interface SocialSummary extends Social {
  currency: string; // resolved (never missing)
  participants: number;
  totalParticipants: number;
  attendedCount: number;
  // All money in integer minor units of `currency`.
  totalCourtCostMinor: number;
  totalTubesCostMinor: number;
  totalCostMinor: number;
  distributedCostMinor: number;
  chargePerPersonMinor: number;
  projectedRevenueMinor: number;
  potentialProfitMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
  payments: PaymentSummary[];
}

export interface StoreData {
  socials: Social[];
  payments: Payment[];
  attendances: Attendance[];
}
