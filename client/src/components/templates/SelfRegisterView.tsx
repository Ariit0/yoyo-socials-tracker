import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Badge from '../atoms/Badge';
import Typography from '../atoms/Typography';
import { PublicSocialInfo } from '../../types';

interface SelfRegisterViewProps {
  social: PublicSocialInfo;
  loading: boolean;
  name: string;
  submitting: boolean;
  registeredMessage: string | null;
  removingId: string | null;
  myPaymentIds: string[];
  isRegistrationClosed: boolean;
  onNameChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onRemove: (paymentId: string, attendeeName: string) => void;
}

function getRegisteredCount(attendees: PublicSocialInfo['attendees']): number {
  return attendees.filter((a) => a.waitlistPosition == null).length;
}

function getWaitlistCount(attendees: PublicSocialInfo['attendees']): number {
  return attendees.filter((a) => a.waitlistPosition != null).length;
}

function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function ordinalDay(day: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = day % 100;
  return `${day}${suffixes[(v - 20) % 10] || suffixes[v] || 'th'}`;
}

function formatSocialDateTime(date: string, startTime?: string, endTime?: string): string {
  const d = new Date(date + 'T00:00:00');
  const parts = d.toLocaleDateString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).split(' ');

  // Replace only the day number (second element) with ordinal version
  parts[1] = ordinalDay(parseInt(parts[1]));

  const dateStr = parts.join(' ');

  if (startTime && endTime) {
    return `${dateStr}, ${formatTime(startTime)} - ${formatTime(endTime)}`;
  }

  return dateStr;
}

const SelfRegisterView: React.FC<SelfRegisterViewProps> = ({
  social,
  loading,
  name,
  submitting,
  registeredMessage,
  removingId,
  myPaymentIds,
  isRegistrationClosed,
  onNameChange,
  onSubmit,
  onRemove,
}) => {
  const registeredCount = getRegisteredCount(social.attendees);
  const waitlistCount = getWaitlistCount(social.attendees);
  const hasLimit = typeof social.headcountLimit === 'number' && social.headcountLimit > 0;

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
            <div className="social-meta" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {formatSocialDateTime(social.date, social.startTime, social.endTime)}
              {social.startTime && social.endTime && (
                <AddToCalendarButton social={social} compact />
              )}
              <span style={{ color: 'var(--color-text-secondary)' }}>•</span>
              <span>{social.durationHours}h</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>•</span>
              <span>{social.attendees.length} registered</span>
            </div>
          </div>
        </div>

        {social.note && (
          <Box variant="note">
            <strong>Note:</strong> {social.note}
          </Box>
        )}

        {hasLimit && (
          <div className="waitlist-cutoff" style={{ marginBottom: '1rem', padding: '0.5rem 0.75rem', borderRadius: '6px', background: '#f3f4f6', fontSize: '0.875rem' }}>
            <strong>Headcount limit:</strong> {registeredCount}/{social.headcountLimit} registered
            {waitlistCount > 0 && (
              <span style={{ marginLeft: '0.5rem', color: '#6b7280' }}>
                · {waitlistCount} on waitlist
              </span>
            )}
          </div>
        )}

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
                const isWaitlisted = attendee.waitlistPosition != null;
                return (
                  <li className="payment-row" key={attendee.id}>
                    <strong>{attendee.name}</strong>
                    {isWaitlisted ? (
                      <Badge variant="warning">
                        Waitlist #{attendee.waitlistPosition}
                      </Badge>
                    ) : (
                      <Badge variant={attendee.paid ? 'success' : 'info'}>
                        {attendee.paid ? 'Paid' : 'Registered'}
                      </Badge>
                    )}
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

function buildGoogleCalendarUrl(social: {
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  note?: string;
}): string {
  const datePart = social.date; // YYYY-MM-DD
  const strip = (s: string) => s.replace(/[-:]/g, '');
  const start = `${strip(datePart)}T${strip(social.startTime)}00`;
  const end = `${strip(datePart)}T${strip(social.endTime)}00`;
  const timezone = social.timezone || 'Australia/Brisbane';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: social.name,
    dates: `${start}/${end}`,
    details: social.note || '',
    ctz: timezone,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const AddToCalendarButton: React.FC<{ social: PublicSocialInfo; compact?: boolean }> = ({
  social,
  compact,
}) => {
  if (!social.startTime || !social.endTime) return null;

  const url = buildGoogleCalendarUrl({
    name: social.name,
    date: social.date,
    startTime: social.startTime,
    endTime: social.endTime,
    timezone: social.timezone,
    note: social.note,
  });

  if (compact) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '4px 10px',
          borderRadius: '20px',
          background: '#4285f4',
          color: '#fff',
          textDecoration: 'none',
          fontSize: '0.78rem',
          fontWeight: 600,
          whiteSpace: 'nowrap',
        }}
      >
        <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
          calendar_add_on
        </span>
        Add to Calendar
      </a>
    );
  }

  return (
    <div style={{ marginBottom: '1rem' }}>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 16px',
          borderRadius: '6px',
          background: '#4285f4',
          color: '#fff',
          textDecoration: 'none',
          fontSize: '0.875rem',
          fontWeight: 600,
        }}
      >
        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
          calendar_add_on
        </span>
        Add to Calendar
      </a>
    </div>
  );
};

export default SelfRegisterView;
