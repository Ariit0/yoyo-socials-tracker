import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { Payment, SocialSummary } from '../../types';
import { DEFAULT_CURRENCY, formatMinor } from '../../utils/money';

interface OwedSummaryProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  showDebtList?: boolean;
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

const OwedSummary: React.FC<OwedSummaryProps> = ({ socials, onTogglePaid, showDebtList = false }) => {
  // Totals add across socials, so they assume one currency (every social is AUD for now).
  let totalOwedMinor = 0;
  let totalCollectedMinor = 0;
  let totalPotentialProfitMinor = 0;
  let unpaidCount = 0;

  const byPerson = new Map<string, PersonBalance>();

  for (const social of socials) {
    totalOwedMinor += social.outstandingMinor;
    totalCollectedMinor += social.collectedMinor;
    if (social.pricingMode === 'fixed') {
      totalPotentialProfitMinor += social.potentialProfitMinor;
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
    <>
      <div className="summary-grid">
        <Box variant="stat">
          <div className="stat-label">Total Still Owed to You</div>
          <div className={`stat-value ${totalOwedMinor > 0 ? 'text-danger' : 'text-success'}`}>
            {formatMinor(totalOwedMinor, DEFAULT_CURRENCY)}
          </div>
          <div className="stat-meta">
            {debtors.length} {debtors.length === 1 ? 'person' : 'people'} ({unpaidCount} unpaid)
          </div>
        </Box>

        <Box variant="stat">
          <div className="stat-label">Total Collected</div>
          <div className="stat-value text-success">{formatMinor(totalCollectedMinor, DEFAULT_CURRENCY)}</div>
          <div className="stat-meta">Across {socials.length} socials</div>
        </Box>

        <Box variant="stat">
          <div className="stat-label">Potential Profit (Fixed-Price)</div>
          <div className={`stat-value ${totalPotentialProfitMinor >= 0 ? 'text-success' : 'text-danger'}`}>
            {totalPotentialProfitMinor >= 0 ? '+' : ''}
            {formatMinor(totalPotentialProfitMinor, DEFAULT_CURRENCY)}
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
                  <span className="text-danger">{formatMinor(person.totalOwedMinor, DEFAULT_CURRENCY)}</span>
                </div>
                <ul className="payment-list">
                  {person.entries.map(({ payment, socialName, socialDate, currency }) => (
                    <li className="payment-row" key={payment.id}>
                      <span className="social-meta">
                        {socialName} ({socialDate}) — {formatMinor(payment.amountMinor, currency)}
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
