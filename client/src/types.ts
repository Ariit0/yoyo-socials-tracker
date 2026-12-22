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
  priceMinor: number; // base price in integer minor units of `currency` (650 = $6.50 AUD)
  currency: string; // ISO 4217 code, e.g. 'AUD'
  kind: DrinkKind;
  /** Put on a new social's menu when it is created with `addDefaultDrinks`. */
  isDefault?: boolean;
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
  priceMinor: number; // price snapshot in integer minor units, frozen at assignment
  currency: string; // ISO 4217 code — always the social's currency
  kind: DrinkKind;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

/** A topping added to an ordered drink — a snapshot of the menu topping at order time. */
export interface OrderTopping {
  drinkId: string; // SocialDrink.id of a kind 'topping' menu item
  name: string;
  unitPriceMinor: number; // added once per drink
}

/** A drink order placed by an attendee at a social. */
export interface DrinkOrder {
  id: string;
  socialId: string;
  attendeeId: string; // Payment.id of the attendee who ordered
  attendeeName: string; // snapshot of Payment.participantName at order time
  drinkId: string; // references SocialDrink.id (a 'drink'; legacy orders may reference a topping)
  drinkName?: string; // snapshot of the drink's name; missing on orders placed before toppings
  toppings: OrderTopping[]; // add-ons, each once per drink ([] for legacy orders)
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

export interface Attendance {
  paymentId: string;
  attended: boolean;
  updatedUTC: string;
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amountMinor: number; // integer minor units of the social's currency
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
  waitlistPosition?: number | null; // null = registered, positive int = waitlist position
  version?: number; // optimistic lock counter (server-side, not used by client)
  attended?: boolean; // marked present; in organiser responses (SocialSummary.payments) only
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
  // All money is integer minor units of `currency` (2500 = $25.00 AUD).
  courtCostPerHourMinor: number;
  tubesCostPerSessionMinor: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPriceMinor?: number;
  createdUTC: string;
  updatedUTC: string;
  deletedUTC?: string | null;
  currency: string; // ISO 4217 code for all of the social's money
  totalCourtCostMinor: number;
  totalTubesCostMinor: number;
  totalCostMinor: number;
  distributedCostMinor: number;
  chargePerPersonMinor: number;
  projectedRevenueMinor: number;
  potentialProfitMinor: number;
  collectedMinor: number;
  outstandingMinor: number;
  payments: Payment[];
}

export interface CreateSocialInput {
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  note?: string;
  courtCostPerHourMinor: number;
  tubesCostPerSessionMinor: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPriceMinor?: number;
  headcountLimit?: number;
  currency?: string; // ISO 4217; server defaults to AUD
  /** Put the catalog's default drinks on the new social's menu. */
  addDefaultDrinks?: boolean;
}

export interface UpdateSocialInput {
  note?: string;
  startTime?: string;
  endTime?: string;
  pricingMode?: PricingMode;
  fixedPriceMinor?: number;
  courtCostPerHourMinor?: number;
  durationHours?: number;
  tubesCostPerSessionMinor?: number;
  tubesUsed?: number;
  headcountLimit?: number;
  currency?: string; // ISO 4217; locked once the social has drinks or drink orders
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
  currency: string; // ISO 4217 — for all of the social's money
  /** Distributed costs are only final after the session, so they're left out of cost breakdowns. */
  pricingMode: PricingMode;
  durationHours: number;
  participants: number;
  attendees: Array<{ id: string; name: string; paid: boolean; waitlistPosition?: number | null }>;
}

/** POST /socials/:id/register response. `registrationToken` is present only when a new group was created. */
export interface SelfRegisterResponse {
  payment: Payment; // first created payment
  payments: Payment[]; // every payment created by this request
  registrationToken?: string; // return-link token — shown once, never retrievable again
  social: PublicSocialInfo;
}

/** One member of a return-link registration group (GET /socials/:id/registration). */
export interface MyRegistration {
  id: string; // Payment.id
  name: string;
  waitlistPosition: number | null;
  amountMinor: number; // court share in minor units of the social's currency — only ever the caller's own group
  paid: boolean;
}

/** POST /socials/:socialId/payments/:paymentId/return-link response (organiser only). */
export interface ReturnLinkResponse {
  registrationToken: string;
  path: string; // `/register/{socialId}#t={token}` — prefix with the frontend origin
}

/** Who is signed in: `admin` sees everything; `drinks` can only manage drinks (interim role). */
export type AuthRole = 'admin' | 'drinks';

/** A social as the drinks pages see it (GET /drinks/socials): no attendees or amounts. */
/** Counts for a social's entry in the drinks socials list: people and drinks, no money. */
export interface DrinkActivitySummary {
  menuItems: number; // live drinks and toppings on the menu
  people: number; // attendees with a live order (not cancelled or refunded)
  peoplePaid: number; // of those, nothing left to pay
  peopleToPay: number; // of those, an open (tab or unpaid) order
  drinksOrdered: number; // sum of qty over live orders
  drinksToMake: number; // not yet ticked off in the prep queue
}

/** A social as the drinks pages see it (GET /drinks/socials): no attendees or amounts. */
export interface DrinkSocial {
  id: string;
  name: string;
  date: string;
  currency: string;
  drinks: DrinkActivitySummary;
}
