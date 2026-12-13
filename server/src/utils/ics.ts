/**
 * iCalendar (.ics, RFC 5545) files for "add to calendar". Served from a real URL with
 * `text/calendar` so iOS opens its "Add to Calendar" sheet, and desktop and Android download
 * a file any calendar app imports. Dates are the app's YYYY-MM-DD strings, times HH:MM, in the
 * social's timezone; the file carries them as UTC so every client agrees on the moment without
 * needing a VTIMEZONE block.
 */

import { Social } from '../types.js';
import { getTodayInTimezone } from './date.js';

export const DEFAULT_TIMEZONE = 'Australia/Brisbane';

export interface CalendarEvent {
  /** Stable per event, so importing the same event again updates it instead of duplicating it. */
  uid: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timezone?: string; // IANA, defaults to DEFAULT_TIMEZONE
  details?: string;
  /** Adds an alert this many minutes before the start (0 = at the start). */
  alarmMinutesBefore?: number;
}

/** Offset of `timeZone` from UTC at instant `ts`, in ms (positive east of UTC). */
function timeZoneOffsetMs(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ts));
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - ts;
}

/** Wall-clock date + time in an IANA timezone → the UTC instant. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let zone = timeZone;
  try {
    timeZoneOffsetMs(wall, zone);
  } catch {
    zone = DEFAULT_TIMEZONE; // unknown timezone name
  }
  // Two passes so a DST change between the guess and the answer is accounted for.
  const first = wall - timeZoneOffsetMs(wall, zone);
  return new Date(wall - timeZoneOffsetMs(first, zone));
}

/** 20261213T000000Z */
function icsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** TEXT value escaping (RFC 5545 §3.3.11). */
function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds a content line to 75 octets (RFC 5545 §3.1), never splitting a character. */
function foldLine(line: string): string {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch, 'utf8');
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + size > limit) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

/** Lowercase, dash-separated, safe for a filename. */
export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'event';
}

export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
  const tz = event.timezone || DEFAULT_TIMEZONE;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yoyo Badminton//Socials Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsUtc(zonedTimeToUtc(event.date, event.startTime, tz))}`,
    `DTEND:${icsUtc(zonedTimeToUtc(event.date, event.endTime, tz))}`,
    `SUMMARY:${icsText(event.title)}`,
  ];
  if (event.details) lines.push(`DESCRIPTION:${icsText(event.details)}`);
  if (event.alarmMinutesBefore != null) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsText(event.title)}`,
      `TRIGGER:-PT${Math.max(0, Math.round(event.alarmMinutesBefore))}M`,
      'END:VALARM'
    );
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** YYYY-MM-DD plus `days` (calendar arithmetic, no timezone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Payment reminder: 10:00 a few days after the social (distributed costs are final by then,
 * and it gives people time to pay first), never in the past. Mirrors the client's
 * `PAYMENT_REMINDER` in `utils/calendar.ts`.
 */
export const PAYMENT_REMINDER = {
  daysAfter: 3,
  startTime: '10:00',
  endTime: '10:15',
};

export function paymentReminderDate(socialDate: string, today: string): string {
  const reminder = addDays(socialDate, PAYMENT_REMINDER.daysAfter);
  return reminder > today ? reminder : addDays(today, 1);
}

function formatMinor(minor: number, currency: string): string {
  const format = new Intl.NumberFormat('en-AU', { style: 'currency', currency });
  const exponent = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** exponent);
}

/** The session itself, or null when the social has no start/end time. */
export function socialEvent(social: Social): CalendarEvent | null {
  if (!social.startTime || !social.endTime) return null;
  return {
    uid: `${social.id}@socials.ariito.com`,
    title: social.name,
    date: social.date,
    startTime: social.startTime,
    endTime: social.endTime,
    timezone: social.timezone,
    details: social.note,
  };
}

/**
 * "Pay for …" reminder. `owedMinor` is the visitor's total still owed, when the client knows it
 * (not for distributed socials before the cost is final). No private link in the event:
 * calendars get shared, and the link can change a registration.
 */
export function paymentReminderEvent(social: Social, owedMinor?: number, currency = 'AUD'): CalendarEvent {
  const owedLine =
    owedMinor != null
      ? `Still owed: ${formatMinor(owedMinor, currency)}`
      : 'Check the register page (your private link) for what you owe.';
  return {
    uid: `${social.id}-payment-reminder@socials.ariito.com`,
    title: `Pay for ${social.name}`,
    date: paymentReminderDate(social.date, getTodayInTimezone(social.timezone)),
    startTime: PAYMENT_REMINDER.startTime,
    endTime: PAYMENT_REMINDER.endTime,
    timezone: social.timezone,
    details: [`Payment reminder for ${social.name} (${social.date}).`, '', owedLine].join('\n'),
    alarmMinutesBefore: 0,
  };
}
