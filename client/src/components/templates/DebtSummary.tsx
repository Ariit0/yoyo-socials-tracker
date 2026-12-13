import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { Payment, SocialSummary } from '../../types';
import { DEFAULT_CURRENCY, formatMinor } from '../../utils/money';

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

interface DebtSummaryProps {
  /** Across all socials, in DEFAULT_CURRENCY minor units (every social is AUD for now). */
  totalOwedMinor: number;
  totalCollectedMinor: number;
  unpaidCount: number;
  socialCount: number;
  debtors: PersonBalance[];
  onTogglePaid: (payment: Payment) => Promise<void>;
  onBack: () => void;
}

const DebtSummary: React.FC<DebtSummaryProps> = ({
  totalOwedMinor,
  totalCollectedMinor,
  unpaidCount,
  socialCount,
  debtors,
  onTogglePaid,
  onBack,
}) => {
  return (
    <div className="app-container">
      <div style={{ marginBottom: '1.5rem' }}>
        <Button variant="secondary" onClick={onBack}>
          ← Back to Dashboard
        </Button>
      </div>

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
          <div className="stat-meta">Across {socialCount} socials</div>
        </Box>
      </div>

      <Box variant="card">
        <Typography variant="h3" spacing="md">People Who Owe Me</Typography>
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
                  person.entries.map(({ payment, socialName, socialDate, currency }) => (
                    <tr key={payment.id}>
                      <td>
                        <strong>{person.name}</strong>
                      </td>
                      <td>{socialName}</td>
                      <td>{socialDate}</td>
                      <td className="text-danger">{formatMinor(payment.amountMinor, currency)}</td>
                      <td>
                        <Button
                          variant="icon"
                          title="Mark paid"
                          onClick={() => onTogglePaid(payment)}
                        >
                          <span className="material-symbols-outlined">check_circle</span>
                        </Button>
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
                    {formatMinor(totalOwedMinor, DEFAULT_CURRENCY)}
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
