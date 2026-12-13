import { DrinkOrder, DrinkOrderStatus } from '../types';

/**
 * Client mirror of server/src/utils/drinkOrderStatus.ts — decides which buttons to show.
 * The server enforces the rules; keep the two in sync.
 */
const ORGANISER_TRANSITIONS: Record<DrinkOrderStatus, readonly DrinkOrderStatus[]> = {
  tab: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  unpaid: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  paid: [DrinkOrderStatus.refunded],
  cancelled: [DrinkOrderStatus.unpaid], // undo a cancellation
  refunded: [],
};

export function organiserTransitions(from: DrinkOrderStatus): readonly DrinkOrderStatus[] {
  return ORGANISER_TRANSITIONS[from];
}

/** Open orders (tab/unpaid) can still be paid, or cancelled by the player before the cutoff. */
export function isOpenOrder(status: DrinkOrderStatus): boolean {
  return status === DrinkOrderStatus.tab || status === DrinkOrderStatus.unpaid;
}

export const ORDER_STATUS_LABEL: Record<DrinkOrderStatus, string> = {
  tab: 'On tab',
  unpaid: 'Pay in person',
  paid: 'Paid',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

export function orderTotalMinor(order: DrinkOrder): number {
  return order.qty * order.unitPriceMinor;
}
