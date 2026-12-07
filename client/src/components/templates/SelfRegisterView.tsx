import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { PublicSocialInfo } from '../../types';

interface SelfRegisterViewProps {
  social: PublicSocialInfo;
  loading: boolean;
  name: string;
  submitting: boolean;
  error: string | null;
  registeredMessage: string | null;
  removingId: string | null;
  myPaymentIds: string[];
  isRegistrationClosed: boolean;
  onNameChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onRemove: (paymentId: string, attendeeName: string) => void;
}

const SelfRegisterView: React.FC<SelfRegisterViewProps> = ({
  social,
  loading,
  name,
  submitting,
  error,
  registeredMessage,
  removingId,
  myPaymentIds,
  isRegistrationClosed,
  onNameChange,
  onSubmit,
  onRemove,
}) => {
  if (loading) {
    return (
      <div className="register-container">
        <Box variant="card">Loading session details...</Box>
      </div>
    );
  }

  return (
    <div className="register-container">
      <Box variant="card">
        <div className="social-header">
          <div>
            <Typography variant="h1" spacing="xs" style={{ fontSize: '1.5rem' }}>{social.name}</Typography>
            <div className="social-meta">
              {social.date} • {social.durationHours}h • {social.attendees.length} registered
            </div>
          </div>
        </div>

        {social.note && (
          <Box variant="note">
            <strong>Note:</strong> {social.note}
          </Box>
        )}

        {error && <div className="error-banner">{error}</div>}
        {registeredMessage && <div className="success-banner">{registeredMessage}</div>}

        {isRegistrationClosed ? (
          <div className="error-banner" style={{ marginBottom: '1rem', textAlign: 'center' }}>
            Registration is closed for this session. The event date ({social.date}) has already passed.
          </div>
        ) : (
          <form onSubmit={onSubmit}>
            <div className="form-field" style={{ marginBottom: '0.75rem' }}>
              <label htmlFor="self-register-name">Your Name</label>
              <div className="attendee-input-row">
                <input
                  id="self-register-name"
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => onNameChange(e.target.value)}
                  required
                />
                <Button variant="primary" disabled={submitting || !name.trim()} type="submit">
                  {submitting ? 'Registering...' : 'Register'}
                </Button>
              </div>
            </div>
          </form>
        )}

        <div className="payments-section">
          <Typography variant="h3" spacing="sm" style={{ fontSize: '1rem' }}>
            Current Attendees ({social.attendees.length})
          </Typography>
          {social.attendees.length === 0 ? (
            <p className="social-meta" style={{ margin: 0 }}>
              Be the first to register!
            </p>
          ) : (
            <ul className="payment-list">
              {social.attendees.map((attendee) => {
                const isMe = myPaymentIds.includes(attendee.id);
                return (
                  <li className="payment-row" key={attendee.id}>
                    <strong>{attendee.name}</strong>
                    <span className={`badge ${attendee.paid ? 'badge-green' : 'badge-red'}`}>
                      {attendee.paid ? 'Paid' : 'Registered'}
                    </span>
                    {isMe && (
                      <button
                        className="remove-btn"
                        onClick={() => onRemove(attendee.id, attendee.name)}
                        disabled={removingId === attendee.id}
                        style={{
                          background: 'none',
                          border: 'none',
                          borderRadius: '4px',
                          padding: '2px 6px',
                          color: '#9ca3af',
                          cursor: removingId === attendee.id ? 'not-allowed' : 'pointer',
                          opacity: removingId === attendee.id ? 0.5 : 1,
                          lineHeight: 1,
                          marginLeft: 'auto',
                        }}
                        title="Remove me"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                          {removingId === attendee.id ? 'more_horiz' : 'close'}
                        </span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Box>
    </div>
  );
};

export default SelfRegisterView;
