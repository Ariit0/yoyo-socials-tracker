import React from 'react';
import { Payment, SocialSummary } from '../types';
import { formatCurrency, roundCurrency } from '../utils/format';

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

interface DebtPageProps {
  socials: SocialSummary[];
  onTogglePaid: (payment: Payment) => Promise<void>;
}

const DebtPage: React.FC<DebtPageProps> = ({ socials, onTogglePaid }) => {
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
    <div className="app-container">
      <div style={{ marginBottom: '1.5rem' }}>
        <button
          type="button"
          onClick={() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); }}
        >
          ← Back to Dashboard
        </button>
      </div>

      <div className="summary-grid">
        <div className="stat-card">
          <div className="stat-label">Total Still Owed to You</div>
          <div className={`stat-value ${totalOwed > 0 ? 'text-danger' : 'text-success'}`}>
            {formatCurrency(roundCurrency(totalOwed))}
          </div>
          <div className="stat-meta">
            {debtors.length} {debtors.length === 1 ? 'person' : 'people'} ({unpaidCount} unpaid)
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Total Collected</div>
          <div className="stat-value text-success">{formatCurrency(roundCurrency(totalCollected))}</div>
          <div className="stat-meta">Across {socials.length} socials</div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: '0.75rem' }}>People Who Owe Me</h3>
        {debtors.length === 0 ? (
          <p className="social-meta" style={{ margin: 0 }}>
            Everyone is settled up. Add participants to a social to track payments owed.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="socials-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Session</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {debtors.flatMap((person) =>
                  person.entries.map(({ payment, socialName, socialDate }) => (
                    <tr key={payment.id}>
                      <td>
                        <strong>{person.name}</strong>
                      </td>
                      <td>{socialName}</td>
                      <td>{socialDate}</td>
                      <td className="text-danger">{formatCurrency(payment.amount)}</td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Mark paid"
                          style={{ padding: 0, width: '32px', height: '32px' }}
                          onClick={() => onTogglePaid(payment)}
                        >
                          <span className="material-symbols-outlined">check_circle</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} style={{ textAlign: 'right', fontWeight: 700 }}>
                    Total Owed
                  </td>
                  <td className="text-danger" style={{ fontWeight: 700 }}>
                    {formatCurrency(roundCurrency(totalOwed))}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DebtPage;
