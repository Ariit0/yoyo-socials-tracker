import { Attendance, Payment, PricingMode, Social, SocialSummary } from '../types.js';
import { socialCurrency } from './currency.js';

/*
 * All money here is integer minor units of the social's currency (cents for AUD). Only
 * multiplying by hours/tubes or dividing by headcount can produce fractions; those round
 * to the nearest minor unit, once, at that step.
 */

/** Resolve the effective pricing mode for a social record. */
export function resolvePricingMode(social: Partial<Social>): PricingMode {
  if (social.pricingMode === 'fixed' || social.pricingMode === 'distributed') {
    return social.pricingMode;
  }
  return typeof social.fixedPriceMinor === 'number' && social.fixedPriceMinor > 0 ? 'fixed' : 'distributed';
}

export function calculateCourtCost(social: Pick<Social, 'courtCostPerHourMinor' | 'durationHours'>): number {
  return Math.round(social.courtCostPerHourMinor * social.durationHours);
}

export function calculateTubesCost(social: Pick<Social, 'tubesCostPerSessionMinor' | 'tubesUsed'>): number {
  return Math.round(social.tubesCostPerSessionMinor * social.tubesUsed);
}

export function calculateTotalCost(
  social: Pick<Social, 'courtCostPerHourMinor' | 'durationHours' | 'tubesCostPerSessionMinor' | 'tubesUsed'>
): number {
  return calculateCourtCost(social) + calculateTubesCost(social);
}

/**
 * Distributed cost per person: (court hire + tubes) / number of attendees, each share rounded
 * to the nearest minor unit (so the shares can sum to a cent or two off the total).
 */
export function calculateDistributedCost(social: Social, participantCount: number): number {
  if (participantCount <= 0) return 0;
  return Math.round(calculateTotalCost(social) / participantCount);
}

export function calculateChargePerPerson(social: Social, participantCount: number): number {
  const mode = resolvePricingMode(social);
  if (mode === 'fixed' && typeof social.fixedPriceMinor === 'number') {
    return social.fixedPriceMinor;
  }
  return calculateDistributedCost(social, participantCount);
}

export function calculatePotentialProfit(social: Social, participantCount: number): number {
  const mode = resolvePricingMode(social);
  if (mode !== 'fixed' || typeof social.fixedPriceMinor !== 'number') {
    return 0;
  }
  return social.fixedPriceMinor * participantCount - calculateTotalCost(social);
}

/** Update unpaid payment amounts for a social when distributed per-person cost changes. */
export function syncUnpaidDistributedPayments(allPayments: Payment[], social: Social): void {
  if (resolvePricingMode(social) !== 'distributed') return;
  const socialPayments = allPayments.filter((p) => p.socialId === social.id);
  const activePayments = socialPayments.filter((p) => p.waitlistPosition == null);
  const nextCharge = calculateDistributedCost(social, activePayments.length);
  for (const payment of socialPayments) {
    if (!payment.paid && payment.amountMinor !== nextCharge) {
      payment.amountMinor = nextCharge;
    }
  }
}

/**
 * Reassign waitlist positions after a payment is removed.
 * Payments within the headcount limit get waitlistPosition = null.
 * Payments beyond the limit are shifted to sequential waitlist positions.
 */
export function reassignWaitlistPositions(payments: Payment[], limit: number): void {
  const sorted = [...payments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let position = 1;
  for (let i = 0; i < sorted.length; i++) {
    if (i >= limit) {
      sorted[i].waitlistPosition = position;
      sorted[i].updatedUTC = new Date().toISOString();
      position++;
    } else {
      sorted[i].waitlistPosition = null;
    }
  }
}

/** Build a full cost, profit, and payment summary for a social session. */
export function buildSocialSummary(
  social: Social,
  payments: Payment[],
  attendances: Attendance[] = []
): SocialSummary {
  const pricingMode = resolvePricingMode(social);
  const normalizedSocial: Social = { ...social, pricingMode };
  const activePayments = payments.filter((p) => p.waitlistPosition == null);
  const participants = activePayments.length;
  const totalParticipants = payments.length;
  const attendedIds = new Set(attendances.filter((a) => a.attended).map((a) => a.paymentId));
  const attendedCount = payments.filter((p) => attendedIds.has(p.id)).length;
  const totalCourtCostMinor = calculateCourtCost(normalizedSocial);
  const totalTubesCostMinor = calculateTubesCost(normalizedSocial);
  const totalCostMinor = totalCourtCostMinor + totalTubesCostMinor;
  const distributedCostMinor = calculateDistributedCost(normalizedSocial, participants);
  const chargePerPersonMinor = calculateChargePerPerson(normalizedSocial, participants);
  const projectedRevenueMinor =
    pricingMode === 'fixed' && typeof normalizedSocial.fixedPriceMinor === 'number'
      ? normalizedSocial.fixedPriceMinor * participants
      : participants > 0
        ? totalCostMinor
        : 0;
  const potentialProfitMinor = calculatePotentialProfit(normalizedSocial, participants);

  let collectedMinor = 0;
  let outstandingMinor = 0;
  for (const payment of activePayments) {
    if (payment.paid) {
      collectedMinor += payment.amountMinor;
    } else {
      outstandingMinor += payment.amountMinor;
    }
  }

  return {
    ...normalizedSocial,
    currency: socialCurrency(social),
    participants,
    totalParticipants,
    attendedCount,
    totalCourtCostMinor,
    totalTubesCostMinor,
    totalCostMinor,
    distributedCostMinor,
    chargePerPersonMinor,
    projectedRevenueMinor,
    potentialProfitMinor,
    collectedMinor,
    outstandingMinor,
    payments: payments.map((p) => ({ ...p, attended: attendedIds.has(p.id) })),
  };
}
