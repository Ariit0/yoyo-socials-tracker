export type PricingMode = 'distributed' | 'fixed';

export interface Social {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD — always the LOCAL date of the event
  timezone?: string; // IANA timezone (e.g. "Australia/Sydney"). Used for registration cutoffs.
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number; // cost per tube
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amount: number;
  paid: boolean;
  paidAt?: string;
  createdAt: string;
}

export interface SocialSummary extends Social {
  participants: number;
  totalCourtCost: number;
  totalTubesCost: number;
  totalCost: number;
  distributedCost: number;
  chargePerPerson: number;
  projectedRevenue: number;
  potentialProfit: number;
  collectedAmount: number;
  outstandingAmount: number;
  payments: Payment[];
}

export interface StoreData {
  socials: Social[];
  payments: Payment[];
}
