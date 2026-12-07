import React, { useCallback, useEffect, useState } from 'react';
import { getPublicSocial, selfRegisterForSocial, deletePaymentFromSocial } from '../api';
import { setError } from '../contexts/ErrorStore';
import { PublicSocialInfo } from '../types';
import SelfRegisterView from '../components/templates/SelfRegisterView';
import Typography from '../components/atoms/Typography';
import Box from '../components/atoms/Box';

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
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [myPaymentIds, setMyPaymentIds] = useState<string[]>(() =>
    socialId ? loadStoredPaymentIds(socialId) : []
  );

  const notify = (message: string) => {
    setError(message);
  };

  const isRegistrationClosed = social
    ? (() => {
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return social.date < today;
      })()
    : false;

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
      setLoadError(err instanceof Error ? err.message : 'Unable to load social session');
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

  const findUniqueName = useCallback(
    (baseName: string, attendees: { name: string }[]): string => {
      const lower = baseName.toLowerCase();
      const exists = attendees.some((a) => a.name.toLowerCase() === lower);
      if (!exists) return baseName;

      let suffix = 2;
      let candidate = `${baseName} (${suffix})`;
      while (attendees.some((a) => a.name.toLowerCase() === candidate.toLowerCase())) {
        suffix += 1;
        candidate = `${baseName} (${suffix})`;
      }
      return candidate;
    },
    [],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socialId || !social) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name');
      return;
    }

    const registerWithRetry = async (
      regName: string,
      attempt: number,
    ): Promise<void> => {
      try {
        const result = await selfRegisterForSocial(socialId, regName);
        setSocial(result.social);
        setName('');
        setRegisteredMessage(`You're registered, ${result.payment.participantName}!`);

        const newIds = [...myPaymentIds, result.payment.id];
        setMyPaymentIds(newIds);
        localStorage.setItem(getStorageKey(socialId), JSON.stringify(newIds));

        if (regName !== trimmed) {
          setError(`"${trimmed}" was already registered — added as "${regName}"`);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '';
        const isConflict = message.includes('already registered');
        if (isConflict && attempt < 10) {
          const nextName = findUniqueName(regName, social.attendees);
          await registerWithRetry(nextName, attempt + 1);
        } else {
          if (message.toLowerCase().includes('not found')) {
            setSocial(null);
          }
          setError(err instanceof Error ? err.message : 'Registration failed');
        }
      }
    };

    setSubmitting(true);
    setError(null);
    setRegisteredMessage(null);
    try {
      const finalName = findUniqueName(trimmed, social.attendees);
      await registerWithRetry(finalName, 0);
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
      <Box variant="card">
        <Typography variant="h2">Registration Unavailable</Typography>
        <Typography>
          {loadError ||
            'Registration is only available for an existing badminton social session. Ask the organiser for a valid session link.'}
        </Typography>
        <a href="/">Go to Badminton Social Tracker</a>
      </Box>
    );
  }

  return (
    <SelfRegisterView
      social={social}
      loading={loading}
      name={name}
      submitting={submitting}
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
