import { Injectable, computed, signal } from '@angular/core';
import { AI_DEFAULT_KEY } from '../constants/ai-default-key';

/** Kept apart from the app data keys so clearing the data doesn't remove the key. */
const STORAGE_KEY = 'money-calc-ai-key';

/**
 * Gemini API key: the user's own (Settings, stored only on this device) or else the built-in one.
 * Once the app has a backend, the AI call moves there and this service goes away.
 */
@Injectable({ providedIn: 'root' })
export class AiKeyService {
  private readonly _ownKey = signal(localStorage.getItem(STORAGE_KEY) ?? '');
  /** The key the user saved in Settings ('' when none). */
  readonly ownKey = this._ownKey.asReadonly();
  /** The key requests use. */
  readonly apiKey = computed(() => this._ownKey() || AI_DEFAULT_KEY);
  readonly hasKey = computed(() => this.apiKey().length > 0);
  readonly usingBuiltIn = computed(() => !this._ownKey() && AI_DEFAULT_KEY.length > 0);

  setKey(key: string): void {
    const trimmed = key.trim();
    if (!trimmed) {
      this.clearKey();
      return;
    }
    localStorage.setItem(STORAGE_KEY, trimmed);
    this._ownKey.set(trimmed);
  }

  clearKey(): void {
    localStorage.removeItem(STORAGE_KEY);
    this._ownKey.set('');
  }
}
