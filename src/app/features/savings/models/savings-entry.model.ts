import type { MetalCode } from '../../metals/models/metal-price.model';

export type SavingsEntryType = 'money' | 'metal';

export interface SavingsEntry {
  id: string;
  type?: SavingsEntryType;
  currency?: string;
  amount?: number;
  metal?: MetalCode;
  purityLabel?: string;
  grams?: number;
  label?: string;
  order?: number;
  active?: boolean;
  /** When the entry was added (ISO). Older entries don't have it; see `entryAddedAt`. */
  createdAt?: string;
}

export interface SavingsState {
  entries: SavingsEntry[];
  lastInputDate: string | null;
}
