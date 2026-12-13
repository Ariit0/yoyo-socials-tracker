/**
 * "Add to calendar" helpers. The main button links to the API's .ics endpoints
 * (`api.ts` → `socialEventIcsUrl`, `paymentReminderIcsUrl`), which every calendar app opens.
 * Everyone also gets a Google Calendar "new event" link: it's a plain web page, so it works
 * where .ics files don't (Google Calendar on Android, in-app browsers such as WhatsApp or
 * Instagram). Dates are the app's YYYY-MM-DD strings, times HH:MM, in the
 * social's timezone.
 */

export const DEFAULT_TIMEZONE = 'Australia/Brisbane';

export interface CalendarEvent {
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timezone?: string; // IANA, defaults to DEFAULT_TIMEZONE
  details?: string;
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const strip = (s: string) => s.replace(/[-:]/g, '');
  const start = `${strip(event.date)}T${strip(event.startTime)}00`;
  const end = `${strip(event.date)}T${strip(event.endTime)}00`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${start}/${end}`,
    details: event.details ?? '',
    ctz: event.timezone || DEFAULT_TIMEZONE,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * True inside a chat or social app's built-in browser, which often can't open .ics files.
 * Best effort: these apps mark their user agent, and Android WebViews add "; wv)".
 */
export function isInAppBrowser(userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Messenger|Line\/|Snapchat|TikTok|musical_ly|Discord|; wv\)/i.test(userAgent);
}

/** Links for one "add to calendar" control: the .ics file and a Google Calendar fallback. */
export interface CalendarLinks {
  icsUrl: string;
  googleUrl: string;
}

export const IN_APP_BROWSER_HINT = 'Calendar not opening? Open this page in Safari or Chrome.';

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
 * and it gives people time to pay first), never in the past. Mirrored on the server in
 * `server/src/utils/ics.ts`, which builds the .ics version.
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
