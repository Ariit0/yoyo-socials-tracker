import React, { useCallback, useEffect, useState } from 'react';
import { getPublicSocial, selfRegisterForSocial, deletePaymentFromSocial } from '../api';
import { PublicSocialInfo } from '../types';
import SelfRegisterView from '../components/templates/SelfRegisterView';
import Typography from '../components/atoms/Typography';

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

  const isRegistrationClosed = social ? social.date <= new Date().toISOString().split('T')[0] : false;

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

      const newIds = [...myPaymentIds, result.payment.id];
      setMyPaymentIds(newIds);
      localStorage.setItem(getStorageKey(socialId), JSON.stringify(newIds));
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

      const newIds = myPaymentIds.filter((id) => id !== paymentId);
      setMyPaymentIds(newIds);
      localStorage.setItem(getStorageKey(socialId), JSON.stringify(newIds));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove entry';
      setError(message);
    } finally {
      setRemovingId(null);
    }
  };

  const handleNameChange = (value: string) => setName(value);

  // Handle the case where social is null (not found / no socialId)
  if (!socialId || !social) {
    return (
      <div className="register-container">
        <div className="box box-card">
          <Typography variant="h2">Registration Unavailable</Typography>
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
    <SelfRegisterView
      social={social}
      loading={loading}
      name={name}
      submitting={submitting}
      error={error}
      registeredMessage={registeredMessage}
      removingId={removingId}
      myPaymentIds={myPaymentIds}
      isRegistrationClosed={isRegistrationClosed}
      onNameChange={handleNameChange}
      onSubmit={handleSubmit}
      onRemove={handleRemove}
    />
  );
};

export default SelfRegisterPage;
