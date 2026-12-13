import { MyRegistration, PublicSocialInfo } from '../types';
import { BreakdownTotals } from './costBreakdown';
import { CalendarEvent, PAYMENT_REMINDER, paymentReminderDate, todayLocal } from './calendar';
import { formatMinor } from './money';

interface PaymentReminderInput {
  social: Pick<PublicSocialInfo, 'name' | 'date' | 'timezone' | 'currency'>;
  /** The visitor's own registration group. */
  group: MyRegistration[];
  totals: BreakdownTotals;
  /** False for distributed socials (cost finalised after the session). */
  showSocialCost: boolean;
  today?: string;
}

/** A "Pay for …" calendar event, or null when nothing in the group is unpaid. */
export function buildPaymentReminder(input: PaymentReminderInput): CalendarEvent | null {
  // No private link in the event: calendars get shared, and the link can change a registration.
  const { social, group, totals, showSocialCost } = input;
  const socialUnpaid = group.some((r) => r.waitlistPosition == null && !r.paid);
  const drinksOwed = totals.drinksOwedMinor > 0;
  if (!socialUnpaid && !drinksOwed) return null;

  const socialLine = !socialUnpaid
    ? 'paid'
    : showSocialCost
      ? `${formatMinor(totals.socialOwedMinor, 'AUD')} owed`
      : 'finalised after the session, check the register page';
  const lines = [
    `Payment reminder for ${social.name} (${social.date}).`,
    '',
    `Social cost: ${socialLine}`,
    `Drinks: ${drinksOwed ? `${formatMinor(totals.drinksOwedMinor, social.currency)} owed` : 'paid'}`,
  ];
  if (showSocialCost && totals.owedMinor !== null) {
    lines.push(`Total still owed: ${formatMinor(totals.owedMinor, social.currency)}`);
  }

  return {
    title: `Pay for ${social.name}`,
    date: paymentReminderDate(social.date, input.today ?? todayLocal()),
    startTime: PAYMENT_REMINDER.startTime,
    endTime: PAYMENT_REMINDER.endTime,
    timezone: social.timezone,
    details: lines.join('\n'),
  };
}
