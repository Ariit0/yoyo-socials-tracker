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
  paidUTC?: string;
  createdAt: string;
  waitlistPosition?: number | null; // null = registered, positive int = waitlist position
  version?: number; // optimistic lock counter (server-side, not used by client)
}

export interface SocialSummary {
  id: string;
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  note?: string;
  headcountLimit?: number;
  participants: number;
  totalParticipants: number;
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
  startTime?: string;
  endTime?: string;
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number;
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  headcountLimit?: number;
}

export interface UpdateSocialInput {
  note?: string;
  startTime?: string;
  endTime?: string;
  pricingMode?: PricingMode;
  fixedPrice?: number;
  courtCostPerHour?: number;
  durationHours?: number;
  tubesCostPerSession?: number;
  tubesUsed?: number;
  headcountLimit?: number;
}

export interface PublicSocialInfo {
  id: string;
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  timezone?: string;
  note?: string;
  headcountLimit?: number;
  durationHours: number;
  participants: number;
  attendees: Array<{ id: string; name: string; paid: boolean; waitlistPosition?: number | null }>;
}
