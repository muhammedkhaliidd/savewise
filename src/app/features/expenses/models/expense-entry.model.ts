import type { SavingsEntry } from '../../savings/models/savings-entry.model';

/**
 * A recorded expense (money or metal, like a savings entry) belonging to one calendar month.
 *
 * The base-currency value is saved with the expense (`valueInBase` in `valueBase`) so a past
 * month's total doesn't change when exchange rates or metal prices move later.
 */
export interface ExpenseEntry extends SavingsEntry {
  /** Calendar month the expense belongs to, as `YYYY-MM`. */
  month: string;
  /** Value in `valueBase` when the expense was saved; null if a metal price was unavailable. */
  valueInBase: number | null;
  /** Base currency `valueInBase` is expressed in. */
  valueBase: string;
  createdAt: string;
}

/** Months the average is calculated over (`YYYY-MM`); null means no limit on that side. */
export interface AverageRange {
  start: string | null;
  end: string | null;
}

export interface ExpensesState {
  entries: ExpenseEntry[];
  /** Months the user has in the history (`YYYY-MM`), besides months that have expenses. */
  addedMonths: string[];
  averageRange: AverageRange;
}
