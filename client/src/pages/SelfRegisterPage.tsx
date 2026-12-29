import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAuthRole,
  getPublicSocial,
  selfRegisterForSocial,
  deletePaymentFromSocial,
  getMyRegistration,
  paymentReminderIcsUrl,
  socialEventIcsUrl,
} from '../api';
import { setError } from '../contexts/ErrorStore';
import { DrinkOrder, MyRegistration, Payment, PublicSocialInfo } from '../types';
import AttendeeCostBreakdown from '../components/organisms/AttendeeCostBreakdown';
import { buildBreakdown, includesSocialCost } from '../utils/costBreakdown';
import { CalendarLinks, googleCalendarUrl, IN_APP_BROWSER_HINT, isInAppBrowser, PAYMENT_REMINDER } from '../utils/calendar';
import { buildPaymentReminder } from '../utils/paymentReminder';
import CalendarLink from '../components/atoms/CalendarLink';
import { usePublicDrinks } from '../hooks/useDrinks';
import { usePageTheme } from '../contexts/ThemeContext';
import { yoyoTeaMoments } from '../styles/themes';
import PublicDrinkOrder, { OrderingPerson, PublicOrderValues } from '../components/organisms/PublicDrinkOrder';
import SelfRegisterView from '../components/templates/SelfRegisterView';
import Typography from '../components/atoms/Typography';
import Box from '../components/atoms/Box';
import ShuttleLoader from '../components/molecules/ShuttleLoader';
import { buildReturnLink, loadStoredToken, readTokenFromHash, storeToken } from '../utils/returnLink';
import { isInstalledApp, saveLastSession } from '../utils/installedApp';

interface SelfRegisterPageProps {
  socialId: string | null;
  /** Leave for the page where another session link can be pasted (installed app only). */
  onOpenAnother: () => void;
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
    // Keep history.state: React Router stores its entry key there.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    return { token: fromHash, fromUrl: true };
  }
  return { token: loadStoredToken(socialId), fromUrl: false };
}

function toMyRegistration(p: Payment): MyRegistration {
  return { id: p.id, name: p.participantName, waitlistPosition: p.waitlistPosition ?? null, amountMinor: p.amountMinor, paid: p.paid };
}

const SelfRegisterPage: React.FC<SelfRegisterPageProps> = ({ socialId, onOpenAnother }) => {
  // Player-facing page: always Yoyo Tea Moments branding, whatever theme the organiser picked.
  // Later this can come from the account's settings.
  usePageTheme(yoyoTeaMoments);

  const [social, setSocial] = useState<PublicSocialInfo | null>(null);
  const [loading, setLoading] = useState(Boolean(socialId));
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredMessage, setRegisteredMessage] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  // The visitor's own registration group (with their court-share amounts), from the return link.
  const [mine, setMine] = useState<MyRegistration[]>([]);
  const myPaymentIds = mine.map((r) => r.id);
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
    setLoading(true);
    setLoadError(null);
    try {
      setError(null);
      const data = await getPublicSocial(socialId);
      setSocial(data);
      // An organiser checking a signup page is not a player: their app opens on the dashboard.
      if (getAuthRole() === null) saveLastSession(socialId);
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
    setMine([]);
    setToken(null);
    if (initialTokenRef.current?.socialId !== socialId) {
      initialTokenRef.current = { socialId, ...takeInitialToken(socialId) };
    }
    const initial = initialTokenRef.current;
    // Use the ref's token (from the URL or this device), not `token` state: that was just reset
    // above and is still null in this render, so reading it would skip restoring the registration.
    const initialToken = initial.token;
    if (!socialId || !initialToken) return;

    let cancelled = false;
    getMyRegistration(socialId, initialToken)
      .then((result) => {
        if (cancelled) return;
        saveToken(initialToken);
        setMine(result.payments);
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
        setMine((prev) => [...prev, ...result.payments.map(toMyRegistration)]);
        // Shares can change for everyone (distributed pricing, waitlist), so reload the group.
        void refreshMine(result.registrationToken ?? token);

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
            setMine([]);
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
      const remaining = mine.filter((r) => r.id !== paymentId);
      setMine(remaining);
      // The token only lives on the group's payments: once all are gone it is worthless.
      if (remaining.length === 0) saveToken(null);
      else void refreshMine(token);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove entry';
      setError(message);
    } finally {
      setRemovingId(null);
    }
  };

  /** Reload the visitor's group (amounts, waitlist) after a change. Failures keep the current list. */
  const refreshMine = async (withToken: string | null) => {
    if (!socialId || !withToken) return;
    try {
      setMine((await getMyRegistration(socialId, withToken)).payments);
    } catch {
      // Keep what we have; the next page load will resolve it.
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

  // Checked before "unavailable": social is also null while the first load is in flight.
  if (loading) {
    return (
      <Box className="register-container">
        <Box variant="card">
          <ShuttleLoader label="Loading session details…" />
        </Box>
      </Box>
    );
  }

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

  // Social cost and drinks for the visitor's group (paid separately, possibly to different people).
  // Distributed socials show drinks only: their share is only final after the session.
  const showSocialCost = includesSocialCost(social.pricingMode);
  const breakdown = buildBreakdown(
    mine.map((r) => ({ id: r.id, name: r.name, amountMinor: r.amountMinor, paid: r.paid, waitlisted: r.waitlistPosition != null })),
    drinks.orders,
    { includeSocial: showSocialCost }
  );
  // Payment reminder: offered while anything in the visitor's group is unpaid.
  const reminder = buildPaymentReminder({
    social,
    group: mine,
    totals: breakdown.totals,
    showSocialCost,
  });
  const reminderLinks: CalendarLinks | null = reminder
    ? {
        // Total still owed is only known once the social cost is final.
        icsUrl: paymentReminderIcsUrl(social.id, showSocialCost ? breakdown.totals.owedMinor : undefined),
        googleUrl: googleCalendarUrl(reminder),
      }
    : null;
  const sessionLinks: CalendarLinks | null =
    social.startTime && social.endTime
      ? {
          icsUrl: socialEventIcsUrl(social.id),
          googleUrl: googleCalendarUrl({
            title: social.name,
            date: social.date,
            startTime: social.startTime,
            endTime: social.endTime,
            timezone: social.timezone,
            details: social.note,
          }),
        }
      : null;

  // Distributed socials with no drinks have no table to show, but still offer the reminder.
  const hasTable = showSocialCost || drinks.orders.length > 0;
  const costsSection =
    mine.length > 0 && (hasTable || reminderLinks) ? (
      <Box>
        <Box style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
          <Typography variant="h3" spacing="none" style={{ fontSize: '1rem' }}>
            Your costs
          </Typography>
          {reminderLinks && (
            <Box style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <CalendarLink
                href={reminderLinks.icsUrl}
                newTab={false}
                label="Remind me to pay"
                icon="notifications"
                compact
                title={`Adds a calendar reminder for ${PAYMENT_REMINDER.label}`}
              />
              <CalendarLink
                href={reminderLinks.googleUrl}
                label="Google Calendar"
                icon="event"
                compact
                title={`Adds a Google Calendar reminder for ${PAYMENT_REMINDER.label}`}
              />
            </Box>
          )}
        </Box>
        {hasTable ? (
          <AttendeeCostBreakdown
            rows={breakdown.rows}
            totals={breakdown.totals}
            currency={social.currency}
            showSocial={showSocialCost}
            footnote={showSocialCost ? undefined : 'Social cost is finalised after the session.'}
          />
        ) : (
          <Typography style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            Social cost is finalised after the session.
          </Typography>
        )}
      </Box>
    ) : null;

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
      costsSection={costsSection}
      calendarLinks={sessionLinks}
      calendarHint={isInAppBrowser() ? IN_APP_BROWSER_HINT : null}
      social={social}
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
      onOpenAnother={isInstalledApp() ? onOpenAnother : null}
    />
  );
};

export default SelfRegisterPage;
