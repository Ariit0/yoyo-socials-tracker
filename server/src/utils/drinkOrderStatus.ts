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
