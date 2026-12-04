/** Month keys are `YYYY-MM` strings; they sort chronologically as plain strings. */
const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMonthKey(value: string | null | undefined): value is string {
  return !!value && MONTH_KEY.test(value);
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function currentMonthKey(): string {
  return monthKey(new Date());
}

/** Year part of a month key (`2026-12` → `2026`). */
export function yearOf(key: string): string {
  return key.slice(0, 4);
}

/**
 * Localized "December 2026" / "ديسمبر 2026". Uses Intl, so it works for any app locale; digits
 * stay Latin (`nu-latn`) to match the numbers elsewhere in the app.
 */
export function formatMonth(key: string, locale: string): string {
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

/** First day of a month key, for date pickers. */
export function monthKeyToDate(key: string): Date {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1);
}
