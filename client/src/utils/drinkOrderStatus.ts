import { DrinkOrder, DrinkOrderStatus } from '../types';

/**
 * Client mirror of server/src/utils/drinkOrderStatus.ts — decides which buttons to show.
 * The server enforces the rules; keep the two in sync.
 */
const ORGANISER_TRANSITIONS: Record<DrinkOrderStatus, readonly DrinkOrderStatus[]> = {
  tab: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  unpaid: [DrinkOrderStatus.paid, DrinkOrderStatus.cancelled],
  paid: [DrinkOrderStatus.refunded, DrinkOrderStatus.tab, DrinkOrderStatus.unpaid], // refund, or un-mark paid
  cancelled: [DrinkOrderStatus.unpaid, DrinkOrderStatus.tab], // undo a cancellation, back to its payment mode
  refunded: [],
};

export function organiserTransitions(from: DrinkOrderStatus): readonly DrinkOrderStatus[] {
  return ORGANISER_TRANSITIONS[from];
}

/** Open orders (tab/unpaid) can still be paid, or cancelled by the player before the cutoff. */
export function isOpenOrder(status: DrinkOrderStatus): boolean {
  return status === DrinkOrderStatus.tab || status === DrinkOrderStatus.unpaid;
}

/** Where un-marking a paid order goes: back to its payment mode (pay in person if unknown). */
export function unpaidStatusFor(order: DrinkOrder): DrinkOrderStatus {
  return order.paidFrom && isOpenOrder(order.paidFrom) ? order.paidFrom : DrinkOrderStatus.unpaid;
}

export const ORDER_STATUS_LABEL: Record<DrinkOrderStatus, string> = {
  tab: 'On tab',
  unpaid: 'Pay in person',
  paid: 'Paid',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

/** Price of one drink including its toppings (minor units). */
export function orderUnitMinor(order: DrinkOrder): number {
  return order.unitPriceMinor + order.toppings.reduce((sum, t) => sum + t.unitPriceMinor, 0);
}

/** qty × (drink + toppings), in minor units. */
export function orderTotalMinor(order: DrinkOrder): number {
  return order.qty * orderUnitMinor(order);
}

/** "Taro + Pearls, Pudding". Legacy orders have no name snapshot: falls back to `menuNames`. */
export function orderLabel(order: DrinkOrder, menuNames?: Map<string, string>): string {
  const name = order.drinkName ?? menuNames?.get(order.drinkId) ?? 'Removed drink';
  return order.toppings.length > 0 ? `${name} + ${order.toppings.map((t) => t.name).join(', ')}` : name;
}
