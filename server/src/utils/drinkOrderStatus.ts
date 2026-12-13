import { DrinkOrderStatus } from '../types.js';

/** Statuses a player may choose when placing an order (card tab, or pay in person). */
export const INITIAL_ORDER_STATUSES: readonly DrinkOrderStatus[] = [DrinkOrderStatus.tab, DrinkOrderStatus.unpaid];

/** Every valid order status. */
export const ORDER_STATUSES: readonly DrinkOrderStatus[] = Object.values(DrinkOrderStatus);

/** Type guard: true if `value` is a valid order status. */
export function isOrderStatus(value: unknown): value is DrinkOrderStatus {
  return ORDER_STATUSES.some((status) => status === value);
}

/** Type guard: true if `value` is a status a player may place an order with. */
export function isInitialOrderStatus(value: unknown): value is DrinkOrderStatus {
  return INITIAL_ORDER_STATUSES.some((status) => status === value);
}

/** Open orders: placed but not yet paid, refunded or cancelled. */
const OPEN_STATUSES: readonly DrinkOrderStatus[] = [DrinkOrderStatus.tab, DrinkOrderStatus.unpaid];

/** Allowed organiser transitions, keyed by current status. Anything else is rejected. */
const ORGANISER_TRANSITIONS: Record<DrinkOrderStatus, readonly DrinkOrderStatus[]> = {
  tab: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  unpaid: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  paid: [DrinkOrderStatus.refunded, DrinkOrderStatus.tab, DrinkOrderStatus.unpaid], // refund, or un-mark paid
  cancelled: [DrinkOrderStatus.unpaid, DrinkOrderStatus.tab], // undo a cancellation, back to its payment mode
  refunded: [],
};

/** True if the organiser may move an order from `from` to `to`. */
export function canOrganiserTransition(from: DrinkOrderStatus, to: DrinkOrderStatus): boolean {
  return ORGANISER_TRANSITIONS[from].includes(to);
}

/** True for open statuses (tab / unpaid). */
export function isOpenStatus(status: DrinkOrderStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** True if a player may cancel an order in this status (open orders only). */
export function canPlayerCancel(status: DrinkOrderStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** Counts for a social's drinks list entry: people and drinks only, no money. */
export interface DrinkActivitySummary {
  /** Live (not deleted) drinks and toppings on the menu. */
  menuItems: number;
  /** Attendees with at least one live order (not cancelled or refunded). */
  people: number;
  /** Of those, attendees with nothing left to pay. */
  peoplePaid: number;
  /** Of those, attendees with an open (tab or unpaid) order. */
  peopleToPay: number;
  /** Drinks ordered (sum of qty over live orders). */
  drinksOrdered: number;
  /** Drinks not yet ticked off in the prep queue. */
  drinksToMake: number;
}

/** Summarise a social's menu and orders for the drinks socials list. */
export function summariseDrinkActivity(
  menu: Array<{ deletedUTC?: string | null }>,
  orders: Array<{ attendeeId: string; status: DrinkOrderStatus; qty: number; preparedUTC?: string | null }>
): DrinkActivitySummary {
  const live = orders.filter((o) => isOpenStatus(o.status) || o.status === DrinkOrderStatus.paid);
  const people = new Set(live.map((o) => o.attendeeId));
  const toPay = new Set(live.filter((o) => isOpenStatus(o.status)).map((o) => o.attendeeId));
  return {
    menuItems: menu.filter((d) => !d.deletedUTC).length,
    people: people.size,
    peoplePaid: people.size - toPay.size,
    peopleToPay: toPay.size,
    drinksOrdered: live.reduce((n, o) => n + o.qty, 0),
    drinksToMake: live.filter((o) => !o.preparedUTC).reduce((n, o) => n + o.qty, 0),
  };
}
