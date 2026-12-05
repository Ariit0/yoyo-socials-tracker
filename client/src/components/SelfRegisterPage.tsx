import React, { useCallback, useEffect, useState } from 'react';
import { deletePaymentFromSocial, getPublicSocial, selfRegisterForSocial } from '../api';
import { PublicSocialInfo } from '../types';

interface SelfRegisterPageProps {
  socialId: string | null;
}

const STORAGE_KEY_PREFIX = 'selfRegister_paymentIds_';

function getStorageKey(socialId: string): string {
  return `${STORAGE_KEY_PREFIX}${socialId}`;
}

function loadStoredPaymentIds(socialId: string): string[] {
  try {
    const raw = localStorage.getItem(getStorageKey(socialId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredPaymentIds(socialId: string, ids: string[]): void {
  localStorage.setItem(getStorageKey(socialId), JSON.stringify(ids));
}

const SelfRegisterPage: React.FC<SelfRegisterPageProps> = ({ socialId }) => {
  const [social, setSocial] = useState<PublicSocialInfo | null>(null);
  const [loading, setLoading] = useState(Boolean(socialId));
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [myPaymentIds, setMyPaymentIds] = useState<string[]>(() =>
    socialId ? loadStoredPaymentIds(socialId) : []
  );

  const isRegistrationClosed = social && social.date <= new Date().toISOString().split('T')[0];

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

  // Re-sync localStorage when socialId changes (navigating between socials)
  useEffect(() => {
    if (socialId) {
      setMyPaymentIds(loadStoredPaymentIds(socialId));
    } else {
      setMyPaymentIds([]);
    }
  }, [socialId]);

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

      // Track this payment so they can remove it later
      const newIds = [...myPaymentIds, result.payment.id];
      setMyPaymentIds(newIds);
      saveStoredPaymentIds(socialId, newIds);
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

      // Remove from tracked IDs
      const newIds = myPaymentIds.filter((id) => id !== paymentId);
      setMyPaymentIds(newIds);
      saveStoredPaymentIds(socialId, newIds);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove entry';
      setError(message);
    } finally {
      setRemovingId(null);
    }
  };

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
              'Registration is only available for an existing badminton social session. Ask the organiser for a valid session link.'}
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

        {isRegistrationClosed ? (
          <div className="error-banner" style={{ marginBottom: '1rem', textAlign: 'center' }}>
            Registration is closed for this session. The event date ({social.date}) has passed.
          </div>
        ) : (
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
                        onClick={() => handleRemove(attendee.id, attendee.name)}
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
      </div>
    </div>
  );
};

export default SelfRegisterPage;
