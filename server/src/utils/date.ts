/** Get today's YYYY-MM-DD in the given timezone, or local timezone if omitted. */
export function getTodayInTimezone(timezone?: string): string {
  const d = new Date(
    new Date().toLocaleString('en-US', { timeZone: timezone ?? undefined })
  );
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
