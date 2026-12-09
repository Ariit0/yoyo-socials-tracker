import { Attendance, Payment, PricingMode, Social, SocialSummary } from '../types.js';

/** Round a numeric value to 2 decimal places for currency display and calculations. */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Resolve the effective pricing mode for a social record. */
export function resolvePricingMode(social: Partial<Social>): PricingMode {
  if (social.pricingMode === 'fixed' || social.pricingMode === 'distributed') {
    return social.pricingMode;
  }
  return typeof social.fixedPrice === 'number' && social.fixedPrice > 0 ? 'fixed' : 'distributed';
}

export function calculateCourtCost(social: Pick<Social, 'courtCostPerHour' | 'durationHours'>): number {
  return roundCurrency(social.courtCostPerHour * social.durationHours);
}

export function calculateTubesCost(social: Pick<Social, 'tubesCostPerSession' | 'tubesUsed'>): number {
  return roundCurrency(social.tubesCostPerSession * social.tubesUsed);
}

export function calculateTotalCost(
  social: Pick<Social, 'courtCostPerHour' | 'durationHours' | 'tubesCostPerSession' | 'tubesUsed'>
): number {
  return roundCurrency(calculateCourtCost(social) + calculateTubesCost(social));
}

/**
 * Distributed cost per person:
 * (court hire cost ($/hr * hours) + cost of tubes used per session) / number of attendees
 */
export function calculateDistributedCost(social: Social, participantCount: number): number {
  if (participantCount <= 0) return 0;
  return roundCurrency(calculateTotalCost(social) / participantCount);
}

export function calculateChargePerPerson(social: Social, participantCount: number): number {
  const mode = resolvePricingMode(social);
  if (mode === 'fixed' && typeof social.fixedPrice === 'number') {
    return roundCurrency(social.fixedPrice);
  }
  return calculateDistributedCost(social, participantCount);
}

export function calculatePotentialProfit(social: Social, participantCount: number): number {
  const mode = resolvePricingMode(social);
  if (mode !== 'fixed' || typeof social.fixedPrice !== 'number') {
    return 0;
  }
  const revenue = roundCurrency(social.fixedPrice * participantCount);
  const cost = calculateTotalCost(social);
  return roundCurrency(revenue - cost);
}

/** Update unpaid payment amounts for a social when distributed per-person cost changes. */
export function syncUnpaidDistributedPayments(allPayments: Payment[], social: Social): void {
  if (resolvePricingMode(social) !== 'distributed') return;
  const socialPayments = allPayments.filter((p) => p.socialId === social.id);
  const activePayments = socialPayments.filter((p) => p.waitlistPosition == null);
  const nextCharge = calculateDistributedCost(social, activePayments.length);
  for (const payment of socialPayments) {
    if (!payment.paid && payment.amount !== nextCharge) {
      payment.amount = nextCharge;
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
  const paymentIds = new Set(payments.map((p) => p.id));
  const attendedCount = attendances.filter((a) => a.attended && paymentIds.has(a.paymentId)).length;
  const totalCourtCost = calculateCourtCost(normalizedSocial);
  const totalTubesCost = calculateTubesCost(normalizedSocial);
  const totalCost = roundCurrency(totalCourtCost + totalTubesCost);
  const distributedCost = calculateDistributedCost(normalizedSocial, participants);
  const chargePerPerson = calculateChargePerPerson(normalizedSocial, participants);
  const projectedRevenue =
    pricingMode === 'fixed' && typeof normalizedSocial.fixedPrice === 'number'
      ? roundCurrency(normalizedSocial.fixedPrice * participants)
      : participants > 0
        ? totalCost
        : 0;
  const potentialProfit = calculatePotentialProfit(normalizedSocial, participants);

  let collectedAmount = 0;
  let outstandingAmount = 0;
  for (const payment of activePayments) {
    if (payment.paid) {
      collectedAmount += payment.amount;
    } else {
      outstandingAmount += payment.amount;
    }
  }

  return {
    ...normalizedSocial,
    participants,
    totalParticipants,
    attendedCount,
    totalCourtCost,
    totalTubesCost,
    totalCost,
    distributedCost,
    chargePerPerson,
    projectedRevenue,
    potentialProfit,
    collectedAmount: roundCurrency(collectedAmount),
    outstandingAmount: roundCurrency(outstandingAmount),
    payments,
  };
}
