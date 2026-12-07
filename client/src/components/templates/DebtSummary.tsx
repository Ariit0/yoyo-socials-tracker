import React from 'react';
import Box from '../atoms/Box';
import { Payment, SocialSummary } from '../../types';
import { formatCurrency, roundCurrency } from '../../utils/format';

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

interface DebtSummaryProps {
  totalOwed: number;
  totalCollected: number;
  unpaidCount: number;
  socialCount: number;
  debtors: PersonBalance[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onBack: () => void;
}

const DebtSummary: React.FC<DebtSummaryProps> = ({
  totalOwed,
  totalCollected,
  unpaidCount,
  socialCount,
  debtors,
  onTogglePaid,
  onBack,
}) => {
  return (
    <div className="app-container">
      <div style={{ marginBottom: '1.5rem' }}>
        <button
          type="button"
          onClick={onBack}
        >
          ← Back to Dashboard
        </button>
      </div>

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
          <div className="stat-meta">Across {socialCount} socials</div>
        </Box>
      </div>

      <Box variant="card">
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
      </Box>
    </div>
  );
};

export default DebtSummary;
