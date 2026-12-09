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
  const nextCharge = calculateDistributedCost(social, socialPayments.length);
  for (const payment of socialPayments) {
    if (!payment.paid) {
      payment.amount = nextCharge;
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
  const participants = payments.length;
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
  for (const payment of payments) {
    if (payment.paid) {
      collectedAmount += payment.amount;
    } else {
      outstandingAmount += payment.amount;
    }
  }

  return {
    ...normalizedSocial,
    participants,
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
