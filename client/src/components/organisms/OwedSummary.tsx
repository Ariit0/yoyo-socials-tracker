import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { Payment, SocialSummary } from '../../types';
import { formatCurrency, roundCurrency } from '../../utils/format';

interface OwedSummaryProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  showDebtList?: boolean;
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

const OwedSummary: React.FC<OwedSummaryProps> = ({ socials, onTogglePaid, showDebtList = false }) => {
  let totalOwed = 0;
  let totalCollected = 0;
  let totalPotentialProfit = 0;
  let unpaidCount = 0;

  const byPerson = new Map<string, PersonBalance>();

  for (const social of socials) {
    totalOwed += social.outstandingAmount;
    totalCollected += social.collectedAmount;
    if (social.pricingMode === 'fixed') {
      totalPotentialProfit += social.potentialProfit;
    }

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
    <>
      <div className="summary-grid">
        <Box variant="stat">
          <div className="stat-label">Total Still Owed to You</div>
          <div className={`stat-value ${totalOwed > 0 ? 'text-danger' : 'text-success'}`}>
            {formatCurrency(roundCurrency(totalOwed))}
          </div>
          <div className="stat-meta">
            {debtors.length} {debtors.length === 1 ? 'person' : 'people'} ({unpaidCount} unpaid)
          </div>
        </Box>

        <Box variant="stat">
          <div className="stat-label">Total Collected</div>
          <div className="stat-value text-success">{formatCurrency(roundCurrency(totalCollected))}</div>
          <div className="stat-meta">Across {socials.length} socials</div>
        </Box>

        <Box variant="stat">
          <div className="stat-label">Potential Profit (Fixed-Price)</div>
          <div className={`stat-value ${totalPotentialProfit >= 0 ? 'text-success' : 'text-danger'}`}>
            {totalPotentialProfit >= 0 ? '+' : ''}
            {formatCurrency(roundCurrency(totalPotentialProfit))}
          </div>
          <div className="stat-meta">Projected revenue minus session costs</div>
        </Box>
      </div>

      {showDebtList && (
        <Box variant="card">
          <Typography variant="h3">People Who Owe Me</Typography>
          {debtors.length === 0 ? (
            <p className="social-meta" style={{ margin: 0 }}>
              Everyone is settled up. Add participants to a social to track payments owed.
            </p>
          ) : (
            debtors.map((person) => (
              <div className="owed-group" key={person.name.toLowerCase()}>
                <div className="owed-group-header">
                  <span>{person.name}</span>
                  <span className="text-danger">{formatCurrency(person.totalOwed)}</span>
                </div>
                <ul className="payment-list">
                  {person.entries.map(({ payment, socialName, socialDate }) => (
                    <li className="payment-row" key={payment.id}>
                      <span className="social-meta">
                        {socialName} ({socialDate}) — {formatCurrency(payment.amount)}
                      </span>
                      <Button
                        variant="icon"
                        title="Mark paid"
                        onClick={() => onTogglePaid(payment)}
                      >
                        <span className="material-symbols-outlined">check_circle</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </Box>
      )}
    </>
  );
};

export default OwedSummary;
