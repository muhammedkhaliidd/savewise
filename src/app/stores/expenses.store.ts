import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { StorageService } from '../core/services/storage.service';
import type {
  AverageRange,
  ExpenseEntry,
  ExpensesState,
} from '../features/expenses/models/expense-entry.model';
import { currentMonthKey, isMonthKey, yearOf } from '../features/expenses/expense-months.util';
import type { SavingsEntry } from '../features/savings/models/savings-entry.model';
import { valueEntryInBase } from '../features/savings/savings-value.util';
import { ExchangeRateStore } from './exchange-rate.store';
import { MetalPriceStore } from './metal-price.store';

export interface MonthSummary {
  key: string;
  total: number;
  count: number;
}

export interface YearSummary {
  year: string;
  total: number;
  count: number;
  /** Newest first. */
  months: MonthSummary[];
}

const NO_RANGE: AverageRange = { start: null, end: null };

const initialState: ExpensesState = {
  entries: [],
  addedMonths: [],
  averageRange: NO_RANGE,
};

/** Fields that change what an expense is worth; editing anything else keeps the saved value. */
const VALUE_FIELDS = ['type', 'currency', 'amount', 'metal', 'purityLabel', 'grams'] as const;

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/** Unique, valid month keys, newest first. */
function sortMonths(keys: Iterable<string>): string[] {
  return [...new Set(keys)].filter((k) => isMonthKey(k)).sort().reverse();
}

function cleanRange(range: Partial<AverageRange> | null | undefined): AverageRange {
  let start = isMonthKey(range?.start) ? range.start : null;
  let end = isMonthKey(range?.end) ? range.end : null;
  if (start && end && start > end) [start, end] = [end, start];
  return { start, end };
}

export const ExpensesStore = signalStore(
  withState(initialState),
  withComputed(
    (
      state,
      exchangeStore = inject(ExchangeRateStore),
      metalStore = inject(MetalPriceStore),
    ) => {
      /**
       * Value of one expense in the current base currency. Uses the value saved with the expense
       * (converted if the base currency changed since); falls back to live prices only when no
       * value could be saved at the time (metal price unavailable).
       */
      const expenseValue = computed(() => {
        const rateToBase = exchangeStore.getRateToBase();
        const metalPure = metalStore.getMetalPricePerGramInBase();
        const base = exchangeStore.currentBase();
        return (entry: ExpenseEntry): number | null => {
          if (entry.valueInBase !== null) {
            return entry.valueBase === base
              ? entry.valueInBase
              : entry.valueInBase * rateToBase(entry.valueBase);
          }
          return valueEntryInBase(entry, rateToBase, metalPure);
        };
      });

      /** The current month, the months the user added, and every month that has expenses. */
      const months = computed((): MonthSummary[] => {
        const value = expenseValue();
        const totals = new Map<string, MonthSummary>();
        for (const entry of state.entries()) {
          const summary = totals.get(entry.month) ?? { key: entry.month, total: 0, count: 0 };
          summary.total += value(entry) ?? 0;
          summary.count += 1;
          totals.set(entry.month, summary);
        }
        const keys = sortMonths([currentMonthKey(), ...state.addedMonths(), ...totals.keys()]);
        return keys.map((key) => totals.get(key) ?? { key, total: 0, count: 0 });
      });

      const years = computed((): YearSummary[] => {
        const groups: YearSummary[] = [];
        for (const month of months()) {
          const year = yearOf(month.key);
          let group = groups.at(-1);
          if (group?.year !== year) {
            group = { year, total: 0, count: 0, months: [] };
            groups.push(group);
          }
          group.total += month.total;
          group.count += month.count;
          group.months.push(month);
        }
        return groups;
      });

      const overallTotal = computed(() => months().reduce((sum, m) => sum + m.total, 0));

      /** Months inside the average range (all months when no range is set). */
      const averageMonths = computed(() => {
        const { start, end } = state.averageRange();
        return months().filter((m) => (!start || m.key >= start) && (!end || m.key <= end));
      });

      return {
        expenseValue,
        months,
        years,
        overallTotal,
        averageMonths,
        averagePerMonth: computed(() => {
          const list = averageMonths();
          return list.length ? list.reduce((sum, m) => sum + m.total, 0) / list.length : 0;
        }),
        thisMonthTotal: computed(
          () => months().find((m) => m.key === currentMonthKey())?.total ?? 0,
        ),
        entriesForMonth: computed(() => (key: string): ExpenseEntry[] =>
          state.entries().filter((e) => e.month === key),
        ),
      };
    },
  ),
  withMethods(
    (
      store,
      storage = inject(StorageService),
      exchangeStore = inject(ExchangeRateStore),
      metalStore = inject(MetalPriceStore),
    ) => {
      const save = (changes: Partial<ExpensesState>): void => {
        patchState(store, changes);
        storage.saveExpenses({
          entries: store.entries(),
          addedMonths: store.addedMonths(),
          averageRange: store.averageRange(),
        });
      };

      /** Value of an expense right now, in the current base currency. */
      const snapshot = (entry: Omit<SavingsEntry, 'id'>) => ({
        valueInBase: valueEntryInBase(
          { ...entry, id: '' },
          exchangeStore.getRateToBase(),
          metalStore.getMetalPricePerGramInBase(),
        ),
        valueBase: exchangeStore.currentBase(),
      });

      return {
        addEntry(entry: Omit<SavingsEntry, 'id'>, month: string): void {
          const created: ExpenseEntry = {
            ...entry,
            type: entry.type ?? 'money',
            id: generateId(),
            month,
            createdAt: new Date().toISOString(),
            ...snapshot(entry),
          };
          save({ entries: [...store.entries(), created] });
        },
        updateEntry(id: string, changes: Partial<SavingsEntry>): void {
          save({
            entries: store.entries().map((existing) => {
              if (existing.id !== id) return existing;
              const merged = { ...existing, ...changes };
              const valueChanged = VALUE_FIELDS.some((f) => merged[f] !== existing[f]);
              return valueChanged ? { ...merged, ...snapshot(merged) } : merged;
            }),
          });
        },
        deleteEntry(id: string): void {
          save({ entries: store.entries().filter((e) => e.id !== id) });
        },
        /** Reorders one month's expenses; other months keep their place. */
        reorderMonth(month: string, ordered: ExpenseEntry[]): void {
          const others = store.entries().filter((e) => e.month !== month);
          save({ entries: [...others, ...ordered] });
        },
        /** Adds a month to the history. Returns false if it was already there. */
        addMonth(key: string): boolean {
          if (!isMonthKey(key) || store.months().some((m) => m.key === key)) return false;
          save({ addedMonths: sortMonths([...store.addedMonths(), key]) });
          return true;
        },
        /** Removes a month and its expenses. The current month always stays listed. */
        removeMonth(key: string): void {
          if (key === currentMonthKey()) return;
          save({
            entries: store.entries().filter((e) => e.month !== key),
            addedMonths: store.addedMonths().filter((m) => m !== key),
          });
        },
        setAverageRange(start: string | null, end: string | null): void {
          save({ averageRange: cleanRange({ start, end }) });
        },
        clearAll(): void {
          save({ entries: [], addedMonths: [currentMonthKey()] });
        },
        loadFromStorage(): void {
          const saved = storage.loadExpenses() as Partial<ExpensesState> | null;
          const entries = saved?.entries ?? [];
          // Older saves had no month list (a detected start month instead); they start fresh
          // from the current month. The current month is always stored, so it stays listed
          // after it ends.
          const addedMonths = sortMonths([...(saved?.addedMonths ?? []), currentMonthKey()]);
          const averageRange = cleanRange(saved?.averageRange);
          patchState(store, { entries, addedMonths, averageRange });
          const changed =
            !saved ||
            JSON.stringify(saved.addedMonths) !== JSON.stringify(addedMonths) ||
            JSON.stringify(saved.averageRange) !== JSON.stringify(averageRange) ||
            'startMonth' in saved;
          if (changed) storage.saveExpenses({ entries, addedMonths, averageRange });
        },
      };
    },
  ),
);
