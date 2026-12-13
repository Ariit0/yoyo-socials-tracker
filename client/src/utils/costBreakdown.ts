import { DrinkOrder, DrinkOrderStatus, PricingMode } from '../types';
import { isOpenOrder, orderTotalMinor } from './drinkOrderStatus';

/**
 * Per-attendee cost breakdown: social (court) cost and drinks, which may be paid to different
 * people, plus a combined total. Pure; used by the organiser's drinks page and the player's
 * register page.
 *
 * Court money is still float AUD dollars (see the drinks plan's currency follow-up), so the
 * combined total is only computed when the social's drinks currency is AUD.
 *
 * Distributed socials leave the social cost out entirely (`includeSocial: false`): their
 * per-person share is only final after the session, so totals are drinks only.
 */

export interface BreakdownPerson {
  id: string; // Payment.id
  name: string;
  amount: number; // court share, AUD dollars
  paid: boolean; // court share paid
  waitlisted: boolean; // waitlisted people aren't charged
}

export interface AttendeeBreakdown {
  id: string;
  name: string;
  /** null = not charged (waitlisted), no longer registered, or social cost left out. */
  socialMinor: number | null;
  socialPaid: boolean;
  drinksOwedMinor: number; // tab + pay-in-person orders
  drinksPaidMinor: number;
  drinksMinor: number; // owed + paid (cancelled/refunded excluded)
  /** Social + drinks; null when the currencies differ. */
  totalMinor: number | null;
  /** What's still unpaid across both; null when the currencies differ. */
  owedMinor: number | null;
  orders: DrinkOrder[]; // every order, oldest first, including cancelled/refunded
  removed: boolean; // has orders but is no longer on the social
}

export interface BreakdownTotals {
  socialMinor: number;
  socialOwedMinor: number;
  drinksMinor: number;
  drinksOwedMinor: number;
  totalMinor: number | null;
  owedMinor: number | null;
}

/** Court dollars → minor units. Only valid for AUD (2 decimal places). */
export function courtAmountToMinor(amount: number): number {
  return Math.round(amount * 100);
}

export function canCombine(currency: string): boolean {
  return currency === 'AUD';
}

/** Distributed pricing is only finalised after the session, so it isn't part of breakdowns. */
export function includesSocialCost(pricingMode: PricingMode): boolean {
  return pricingMode !== 'distributed';
}

export function buildBreakdown(
  people: BreakdownPerson[],
  orders: DrinkOrder[],
  currency: string,
  { includeSocial = true }: { includeSocial?: boolean } = {}
): { rows: AttendeeBreakdown[]; totals: BreakdownTotals } {
  // Without a social cost the totals are drinks only, so currencies never mix.
  const combine = !includeSocial || canCombine(currency);
  const byAttendee = new Map<string, DrinkOrder[]>();
  for (const order of [...orders].sort((a, b) => a.createdUTC.localeCompare(b.createdUTC))) {
    byAttendee.set(order.attendeeId, [...(byAttendee.get(order.attendeeId) ?? []), order]);
  }

  const row = (id: string, name: string, socialMinor: number | null, socialPaid: boolean, removed: boolean): AttendeeBreakdown => {
    const own = byAttendee.get(id) ?? [];
    const sum = (list: DrinkOrder[]) => list.reduce((total, o) => total + orderTotalMinor(o), 0);
    const drinksOwedMinor = sum(own.filter((o) => isOpenOrder(o.status)));
    const drinksPaidMinor = sum(own.filter((o) => o.status === DrinkOrderStatus.paid));
    const drinksMinor = drinksOwedMinor + drinksPaidMinor;
    const social = socialMinor ?? 0;
    return {
      id,
      name,
      socialMinor,
      socialPaid,
      drinksOwedMinor,
      drinksPaidMinor,
      drinksMinor,
      totalMinor: combine ? social + drinksMinor : null,
      owedMinor: combine ? (socialPaid ? 0 : social) + drinksOwedMinor : null,
      orders: own,
      removed,
    };
  };

  const known = new Set(people.map((p) => p.id));
  const rows = people.map((p) =>
    row(p.id, p.name, p.waitlisted || !includeSocial ? null : courtAmountToMinor(p.amount), p.paid, false)
  );
  // Orders from attendees who have since been removed still count.
  for (const [attendeeId, list] of byAttendee) {
    if (!known.has(attendeeId)) rows.push(row(attendeeId, list[0].attendeeName, null, false, true));
  }

  const totals: BreakdownTotals = {
    socialMinor: rows.reduce((t, r) => t + (r.socialMinor ?? 0), 0),
    socialOwedMinor: rows.reduce((t, r) => t + (r.socialPaid ? 0 : r.socialMinor ?? 0), 0),
    drinksMinor: rows.reduce((t, r) => t + r.drinksMinor, 0),
    drinksOwedMinor: rows.reduce((t, r) => t + r.drinksOwedMinor, 0),
    totalMinor: combine ? rows.reduce((t, r) => t + (r.totalMinor ?? 0), 0) : null,
    owedMinor: combine ? rows.reduce((t, r) => t + (r.owedMinor ?? 0), 0) : null,
  };
  return { rows, totals };
}
