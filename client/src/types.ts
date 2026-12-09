export type PricingMode = 'distributed' | 'fixed';

export interface Attendance {
  paymentId: string;
  attended: boolean;
  updatedUTC: string;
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

export interface SocialSummary {
  id: string;
  name: string;
  date: string;
  note?: string;
  participants: number;
  attendedCount: number;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  createdUTC: string;
  updatedUTC: string;
  deletedUTC?: string | null;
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

export interface CreateSocialInput {
  name: string;
  date: string;
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
}

export interface UpdateSocialInput {
  note?: string;
  pricingMode?: PricingMode;
  fixedPrice?: number;
  syncUnpaidAmounts?: boolean;
  courtCostPerHour?: number;
  durationHours?: number;
  tubesCostPerSession?: number;
  tubesUsed?: number;
}

export interface PublicSocialInfo {
  id: string;
  name: string;
  date: string;
  note?: string;
  durationHours: number;
  participants: number;
  attendees: Array<{ id: string; name: string; paid: boolean }>;
}
