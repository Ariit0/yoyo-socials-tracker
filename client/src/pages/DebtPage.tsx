import React from 'react';
import { Payment, SocialSummary } from '../types';
import DebtSummary from '../components/templates/DebtSummary';

interface DebtPageProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onBack: () => void;
}

interface OwedEntry {
  payment: Payment;
  socialName: string;
  socialDate: string;
  currency: string;
}

interface PersonBalance {
  name: string;
  totalOwedMinor: number;
  entries: OwedEntry[];
}

const DebtPage: React.FC<DebtPageProps> = ({ socials, onTogglePaid, onBack }) => {
  // Totals add across socials, so they assume one currency (every social is AUD for now).
  let totalOwedMinor = 0;
  let totalCollectedMinor = 0;
  let unpaidCount = 0;
  const byPerson = new Map<string, PersonBalance>();

  for (const social of socials) {
    totalOwedMinor += social.outstandingMinor;
    totalCollectedMinor += social.collectedMinor;

    for (const payment of social.payments) {
      if (payment.paid) continue;
      unpaidCount += 1;
      const key = payment.participantName.trim().toLowerCase();
      const existing = byPerson.get(key);
      const entry: OwedEntry = {
        payment,
        socialName: social.name,
        socialDate: social.date,
        currency: social.currency,
      };
      if (existing) {
        existing.totalOwedMinor += payment.amountMinor;
        existing.entries.push(entry);
      } else {
        byPerson.set(key, {
          name: payment.participantName,
          totalOwedMinor: payment.amountMinor,
          entries: [entry],
        });
      }
    }
  }

  const debtors = Array.from(byPerson.values()).sort((a, b) => b.totalOwedMinor - a.totalOwedMinor);

  return (
    <DebtSummary
      totalOwedMinor={totalOwedMinor}
      totalCollectedMinor={totalCollectedMinor}
      unpaidCount={unpaidCount}
      socialCount={socials.length}
      debtors={debtors}
      onTogglePaid={onTogglePaid}
      onBack={onBack}
    />
  );
};

export default DebtPage;
