export type PricingMode = 'distributed' | 'fixed';

export interface Social {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD — always the LOCAL date of the event
  startTime?: string; // HH:MM — session start time (local)
  endTime?: string; // HH:MM — session end time (local)
  timezone?: string; // IANA timezone (e.g. "Australia/Sydney"). Used for registration cutoffs.
  note?: string;
  courtCostPerHour: number;
  tubesCostPerSession: number; // cost per tube
  tubesUsed: number;
  durationHours: number;
  pricingMode: PricingMode;
  fixedPrice?: number;
  headcountLimit?: number; // optional max registered attendees; excess go to waitlist
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  deletedUTC?: string | null; // ISO 8601 — set on soft delete
}

export interface Attendance {
  paymentId: string;
  attended: boolean;
  updatedUTC: string; // ISO 8601 — updated on every mutation
}

export interface Payment {
  id: string;
  socialId: string;
  participantName: string;
  amount: number;
  paid: boolean;
  paidUTC?: string;
  createdAt: string;
  createdUTC: string; // ISO 8601 — set once at creation
  updatedUTC: string; // ISO 8601 — updated on every mutation
  waitlistPosition?: number | null; // null = registered attendee, positive int = waitlist position
  version: number; // optimistic lock counter — incremented on every mutation
}

export interface SocialSummary extends Social {
  participants: number;
  totalParticipants: number;
  attendedCount: number;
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
  attendances: Attendance[];
}
