/**
 * "Add to calendar" as a downloadable iCalendar (.ics) file (RFC 5545), which Apple Calendar,
 * Outlook, Google Calendar and Android calendars all open. Dates are the app's YYYY-MM-DD
 * strings, times HH:MM, in the social's timezone; the file carries them as UTC so every client
 * agrees on the moment without needing a VTIMEZONE block.
 */

export const DEFAULT_TIMEZONE = 'Australia/Brisbane';

export interface CalendarEvent {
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
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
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

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'event';
}

export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
  const tz = event.timezone || DEFAULT_TIMEZONE;
  const start = zonedTimeToUtc(event.date, event.startTime, tz);
  const end = zonedTimeToUtc(event.date, event.endTime, tz);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yoyo Badminton//Socials Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // Stable per event, so importing the same event again updates it instead of duplicating.
    `UID:${event.date}-${event.startTime.replace(':', '')}-${slug(event.title)}@socials.ariito.com`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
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

/** A data: URL for an <a download> link, plus a filename for it. */
export function icsDownload(event: CalendarEvent): { href: string; filename: string } {
  return {
    href: `data:text/calendar;charset=utf-8,${encodeURIComponent(buildIcs(event))}`,
    filename: `${slug(event.title)}.ics`,
  };
}

/** YYYY-MM-DD plus `days` (calendar arithmetic, no timezone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Today's date in the browser's local time, as YYYY-MM-DD. */
export function todayLocal(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Payment reminder: 10:00 a few days after the social (distributed costs are final by then,
 * and it gives people time to pay first), never in the past.
 */
export const PAYMENT_REMINDER = {
  daysAfter: 3,
  startTime: '10:00',
  endTime: '10:15',
  label: '10:00 AM, 3 days after the session',
};

export function paymentReminderDate(socialDate: string, today: string = todayLocal()): string {
  const reminder = addDays(socialDate, PAYMENT_REMINDER.daysAfter);
  return reminder > today ? reminder : addDays(today, 1);
}
