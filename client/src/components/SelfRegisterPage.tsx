import React, { useCallback, useEffect, useState } from 'react';
import { deletePaymentFromSocial, getPublicSocial, selfRegisterForSocial } from '../api';
import { PublicSocialInfo } from '../types';

interface SelfRegisterPageProps {
  socialId: string | null;
}

const SelfRegisterPage: React.FC<SelfRegisterPageProps> = ({ socialId }) => {
  const [social, setSocial] = useState<PublicSocialInfo | null>(null);
  const [loading, setLoading] = useState(Boolean(socialId));
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadSocial = useCallback(async () => {
    if (!socialId) {
      setLoading(false);
      setSocial(null);
      return;
    }
    try {
      setError(null);
      const data = await getPublicSocial(socialId);
      setSocial(data);
    } catch (err) {
      setSocial(null);
      setError(err instanceof Error ? err.message : 'Unable to load social session');
    } finally {
      setLoading(false);
    }
  }, [socialId]);

  useEffect(() => {
    void loadSocial();
  }, [loadSocial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socialId || !social) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name');
      return;
    }

    setSubmitting(true);
    setError(null);
    setRegisteredMessage(null);
    try {
      const result = await selfRegisterForSocial(socialId, trimmed);
      setSocial(result.social);
      setName('');
      setRegisteredMessage(`You're registered, ${result.payment.participantName}!`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      if (message.toLowerCase().includes('not found')) {
        setSocial(null);
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (paymentId: string, attendeeName: string) => {
    if (!socialId) return;
    if (!window.confirm(`Remove "${attendeeName}" from this social?`)) return;

    setRemovingId(paymentId);
    setError(null);
    try {
      const result = await deletePaymentFromSocial(socialId, paymentId);
      setSocial(result.social);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove entry';
      setError(message);
    } finally {
      setRemovingId(null);
    }
  };

  const findMyAttendeeId = useCallback((): string | null => {
    if (!social || !name.trim()) return null;
    const needle = name.trim().toLowerCase();
    const match = social.attendees.find((a) => a.name.trim().toLowerCase() === needle);
    return match?.id ?? null;
  }, [social, name]);

  if (loading) {
    return (
      <div className="register-container">
        <div className="card">Loading session details...</div>
      </div>
    );
  }

  if (!socialId || !social) {
    return (
      <div className="register-container">
        <div className="card">
          <h2>Registration Unavailable</h2>
          <p className="social-meta">
            {error ||
              'Registration is only available for an existing badminton social session. Ask the organizer for a valid session link.'}
          </p>
          <a href="/">Go to Badminton Social Tracker</a>
        </div>
      </div>
    );
  }

  return (
    <div className="register-container">
      <div className="card">
        <div className="social-header">
          <div>
            <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.5rem' }}>{social.name}</h1>
            <div className="social-meta">
              {social.date} • {social.durationHours}h • {social.attendees.length} registered
            </div>
          </div>
        </div>

        {social.note && (
          <div className="note-box">
            <strong>Note:</strong> {social.note}
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}
        {registeredMessage && <div className="success-banner">{registeredMessage}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="self-register-name">Your Name</label>
            <div className="attendee-input-row">
              <input
                id="self-register-name"
                type="text"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <button type="submit" className="primary" disabled={submitting || !name.trim()}>
                {submitting ? 'Registering...' : 'Register'}
              </button>
            </div>
          </div>
        </form>

        {social && name.trim() && (
          <div className="form-field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="self-remove-name">Remove my entry</label>
            <div className="attendee-input-row">
              <input
                id="self-remove-name"
                type="text"
                placeholder="Type your name to reveal remove button"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="payments-section">
          <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
            Current Attendees ({social.attendees.length})
          </h3>
          {social.attendees.length === 0 ? (
            <p className="social-meta" style={{ margin: 0 }}>
              Be the first to register!
            </p>
          ) : (
            <ul className="payment-list">
              {social.attendees.map((attendee) => {
                const isMe = findMyAttendeeId() === attendee.id;
                return (
                  <li className="payment-row" key={attendee.id}>
                    <strong>{attendee.name}</strong>
                    <span className={`badge ${attendee.paid ? 'badge-green' : 'badge-red'}`}>
                      {attendee.paid ? 'Paid' : 'Registered'}
                    </span>
                    {isMe && (
                      <button
                        className="remove-btn"
                        onClick={() => handleRemove(attendee.id, attendee.name)}
                        disabled={removingId === attendee.id}
                        style={{
                          background: 'none',
                          border: '1px solid #e5e7eb',
                          borderRadius: '6px',
                          padding: '4px 10px',
                          fontSize: '0.8rem',
                          color: '#ef4444',
                          cursor: removingId === attendee.id ? 'not-allowed' : 'pointer',
                          opacity: removingId === attendee.id ? 0.5 : 1,
                          marginLeft: 'auto',
                        }}
                      >
                        {removingId === attendee.id ? 'Removing...' : 'Remove me'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <p className="social-meta" style={{ textAlign: 'center' }}>
        <a href="/">Organizer Dashboard</a>
      </p>
    </div>
  );
};

export default SelfRegisterPage;
