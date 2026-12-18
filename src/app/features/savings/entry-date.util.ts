import type { SavingsEntry } from './models/savings-entry.model';

/**
 * When an entry was added. Entries saved before `createdAt` existed still have it in their id,
 * which starts with `Date.now()` (e.g. `1765800000000-k3j9x2a1b`).
 */
export function entryAddedAt(entry: SavingsEntry): Date | null {
  if (entry.createdAt) {
    const date = new Date(entry.createdAt);
    if (!Number.isNaN(date.getTime())) return date;
  }
  const stamp = /^(\d{13})-/.exec(entry.id)?.[1];
  return stamp ? new Date(Number(stamp)) : null;
}

/** "Dec 12, 3:45 PM"; the year is added when it isn't the current one. Western digits. */
export function formatAddedAt(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(`${locale}-u-nu-latn`, {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
