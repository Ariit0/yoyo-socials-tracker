import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getPublicSocial, selfRegisterForSocial, deletePaymentFromSocial, getMyRegistration } from '../api';
import { setError } from '../contexts/ErrorStore';
import { DrinkOrder, PublicSocialInfo } from '../types';
import { usePublicDrinks } from '../hooks/useDrinks';
import PublicDrinkOrder, { OrderingPerson, PublicOrderValues } from '../components/organisms/PublicDrinkOrder';
import SelfRegisterView from '../components/templates/SelfRegisterView';
import Typography from '../components/atoms/Typography';
import Box from '../components/atoms/Box';
import { buildReturnLink, loadStoredToken, readTokenFromHash, storeToken } from '../utils/returnLink';

interface SelfRegisterPageProps {
  socialId: string | null;
}

/**
 * The token from the return link (`#t=…`), else the one remembered on this device.
 * A token in the URL is moved into storage and removed from the address bar, so copying
 * the address bar always yields the public signup link.
 */
function takeInitialToken(socialId: string | null): { token: string | null; fromUrl: boolean } {
  if (!socialId) return { token: null, fromUrl: false };
  const fromHash = readTokenFromHash(window.location.hash);
  if (fromHash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { token: fromHash, fromUrl: true };
  }
  return { token: loadStoredToken(socialId), fromUrl: false };
}

const SelfRegisterPage: React.FC<SelfRegisterPageProps> = ({ socialId }) => {
  const [social, setSocial] = useState<PublicSocialInfo | null>(null);
  const [loading, setLoading] = useState(Boolean(socialId));
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [myPaymentIds, setMyPaymentIds] = useState<string[]>([]);
  const [returnLinkCopied, setReturnLinkCopied] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const drinks = usePublicDrinks(socialId ?? '', token);
  // Read once per social: taking the token strips it from the URL, and StrictMode re-runs effects.
  const initialTokenRef = useRef<{ socialId: string | null; token: string | null; fromUrl: boolean } | null>(null);

  const isRegistrationClosed = social
    ? (() => {
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return social.date < today;
      })()
    : false;

  const returnLink = socialId && token ? buildReturnLink(window.location.origin, socialId, token) : null;

  /** Remember (or forget) the token for this social, in state and on this device. */
  const saveToken = useCallback(
    (next: string | null) => {
      setToken(next);
      if (socialId) storeToken(socialId, next);
    },
    [socialId]
  );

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

  // Resolve which registrations this visitor manages, from their return link or this device.
  useEffect(() => {
    setMyPaymentIds([]);
    setToken(null);
    if (initialTokenRef.current?.socialId !== socialId) {
      initialTokenRef.current = { socialId, ...takeInitialToken(socialId) };
    }
    const initial = initialTokenRef.current;
    if (!socialId || !initial.token) return;

    let cancelled = false;
    getMyRegistration(socialId, initial.token)
      .then((result) => {
        if (cancelled) return;
        saveToken(initial.token);
        setMyPaymentIds(result.payments.map((p) => p.id));
      })
      .catch(() => {
        if (cancelled) return;
        // Rotated by the organiser, or every registration in the group was removed.
        saveToken(null);
        if (initial.fromUrl) {
          setError('This return link is no longer valid. Ask the organiser for a new one.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [socialId, saveToken]);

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
        // With a token the new name joins this visitor's group (+1); without, a group is created.
        const result = await selfRegisterForSocial(socialId, regName, token);
        setSocial(result.social);
        setName('');
        setRegisteredMessage(`You're registered, ${result.payment.participantName}!`);
        if (result.registrationToken) saveToken(result.registrationToken);
        setMyPaymentIds((ids) => [...ids, ...result.payments.map((p) => p.id)]);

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
          if (message === 'Invalid registration token') {
            // The stored link was rotated; forget it so the next attempt starts a new group.
            saveToken(null);
            setMyPaymentIds([]);
            setError('Your return link is no longer valid. Please register again.');
            return;
          }
          setError(err instanceof Error ? err.message : 'Registration failed');
        }
      }
    };

    setSubmitting(true);
    setError(null);
    try {
      const finalName = findUniqueName(trimmed, social.attendees);
      await registerWithRetry(finalName, 0);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (paymentId: string, attendeeName: string) => {
    if (!socialId || !token) return;
    if (!window.confirm(`Remove "${attendeeName}" from this social?`)) return;

    setRemovingId(paymentId);
    setError(null);
    try {
      const result = await deletePaymentFromSocial(socialId, paymentId, token);
      setSocial(result.social);
      const remaining = myPaymentIds.filter((id) => id !== paymentId);
      setMyPaymentIds(remaining);
      // The token only lives on the group's payments: once all are gone it is worthless.
      if (remaining.length === 0) saveToken(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove entry';
      setError(message);
    } finally {
      setRemovingId(null);
    }
  };

  const handleCopyReturnLink = async () => {
    if (!returnLink) return;
    try {
      await navigator.clipboard.writeText(returnLink);
      setReturnLinkCopied(true);
      setTimeout(() => setReturnLinkCopied(false), 2000);
    } catch {
      setError(`Copy failed — save this link: ${returnLink}`);
    }
  };

  const handleNameChange = (value: string) => setName(value);

  useEffect(() => {
    if (drinks.ordersQuery.isError) {
      const err = drinks.ordersQuery.error;
      setError(err instanceof Error ? err.message : 'Failed to load your drink orders');
    }
  }, [drinks.ordersQuery.isError, drinks.ordersQuery.error]);

  const handleOrder = async (values: PublicOrderValues): Promise<boolean> => {
    try {
      await drinks.order.mutateAsync(values);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place order');
      return false;
    }
  };

  const handleCancelOrder = (order: DrinkOrder) => {
    if (!window.confirm(`Cancel ${order.qty} × drink for ${order.attendeeName}?`)) return;
    setCancellingOrderId(order.id);
    drinks.cancel.mutate(order.id, {
      onError: (err) => setError(err instanceof Error ? err.message : 'Failed to cancel order'),
      onSettled: () => setCancellingOrderId(null),
    });
  };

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

  // The visitor's own registration group, in attendee-list order.
  const myPeople: OrderingPerson[] = social.attendees
    .filter((a) => myPaymentIds.includes(a.id))
    .map((a) => ({ id: a.id, name: a.name, waitlisted: a.waitlistPosition != null }));

  // Shown once the social has a menu (or the visitor already has orders).
  const drinksSection =
    drinks.menu.length > 0 || drinks.orders.length > 0 ? (
      <PublicDrinkOrder
        currency={social.currency}
        menu={drinks.menu}
        people={myPeople}
        orders={drinks.orders}
        closed={isRegistrationClosed}
        placing={drinks.order.isPending}
        cancellingId={cancellingOrderId}
        onOrder={handleOrder}
        onCancel={handleCancelOrder}
      />
    ) : null;

  return (
    <SelfRegisterView
      drinksSection={drinksSection}
      social={social}
      loading={loading}
      name={name}
      submitting={submitting}
      registeredMessage={registeredMessage}
      removingId={removingId}
      myPaymentIds={myPaymentIds}
      isRegistrationClosed={isRegistrationClosed}
      returnLink={myPaymentIds.length > 0 ? returnLink : null}
      returnLinkCopied={returnLinkCopied}
      onNameChange={handleNameChange}
      onSubmit={handleSubmit}
      onRemove={handleRemove}
      onCopyReturnLink={handleCopyReturnLink}
    />
  );
};

export default SelfRegisterPage;
