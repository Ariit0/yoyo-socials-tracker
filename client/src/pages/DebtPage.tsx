import React from 'react';
import { Payment, SocialSummary } from '../types';
import { roundCurrency } from '../utils/format';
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
}

interface PersonBalance {
  name: string;
  totalOwed: number;
  entries: OwedEntry[];
}

const DebtPage: React.FC<DebtPageProps> = ({ socials, onTogglePaid, onBack }) => {
  let totalOwed = 0;
  let totalCollected = 0;
  let unpaidCount = 0;
  const byPerson = new Map<string, PersonBalance>();

  for (const social of socials) {
    totalOwed += social.outstandingAmount;
    totalCollected += social.collectedAmount;

    for (const payment of social.payments) {
      if (payment.paid) continue;
      unpaidCount += 1;
      const key = payment.participantName.trim().toLowerCase();
      const existing = byPerson.get(key);
      const entry: OwedEntry = {
        payment,
        socialName: social.name,
        socialDate: social.date,
      };
      if (existing) {
        existing.totalOwed = roundCurrency(existing.totalOwed + payment.amount);
        existing.entries.push(entry);
      } else {
        byPerson.set(key, {
          name: payment.participantName,
          totalOwed: roundCurrency(payment.amount),
          entries: [entry],
        });
      }
    }
  }

  const debtors = Array.from(byPerson.values()).sort((a, b) => b.totalOwed - a.totalOwed);

  return (
    <DebtSummary
      totalOwed={totalOwed}
      totalCollected={totalCollected}
      unpaidCount={unpaidCount}
      socialCount={socials.length}
      debtors={debtors}
      onTogglePaid={onTogglePaid}
      onBack={onBack}
    />
  );
};

export default DebtPage;
