import { DrinkOrderStatus } from '../types.js';

/** Statuses a player may choose when placing an order (card tab, or pay in person). */
export const INITIAL_ORDER_STATUSES: readonly DrinkOrderStatus[] = [DrinkOrderStatus.tab, DrinkOrderStatus.unpaid];

/** Open orders: placed but not yet paid, refunded or cancelled. */
const OPEN_STATUSES: readonly DrinkOrderStatus[] = [DrinkOrderStatus.tab, DrinkOrderStatus.unpaid];

/** Allowed organiser transitions, keyed by current status. Anything else is rejected. */
const ORGANISER_TRANSITIONS: Record<DrinkOrderStatus, readonly DrinkOrderStatus[]> = {
  tab: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  unpaid: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  paid: [DrinkOrderStatus.refunded],
  cancelled: [DrinkOrderStatus.unpaid], // undo a cancellation
  refunded: [],
};

/** True if the organiser may move an order from `from` to `to`. */
export function canOrganiserTransition(from: DrinkOrderStatus, to: DrinkOrderStatus): boolean {
  return ORGANISER_TRANSITIONS[from].includes(to);
}

/** True if a player may cancel an order in this status (open orders only). */
export function canPlayerCancel(status: DrinkOrderStatus): boolean {
  return OPEN_STATUSES.includes(status);
}
