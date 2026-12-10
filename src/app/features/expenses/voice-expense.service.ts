import { Injectable, inject } from '@angular/core';
import { AiKeyService } from '../../core/services/ai-key.service';
import { CurrencyService } from '../../core/services/currency.service';
import type { RecordedAudio } from '../../core/services/audio-recorder.service';
import { METAL_CODES, PURITY_OPTIONS } from '../metals/constants/metal-options';
import type { MetalCode } from '../metals/models/metal-price.model';
import type { SavingsFormValue } from '../savings/components/savings-form/savings-form.component';

/**
 * Turns a spoken or typed sentence into expenses with Google Gemini, using the user's own key.
 * This is the only place that talks to the AI: when the app gets a backend, swap the request here.
 */

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** Stable, free-tier Gemini model that accepts audio. */
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export type VoiceErrorKind = 'no-key' | 'key' | 'rate' | 'network' | 'empty' | 'failed';

export class VoiceExpenseError extends Error {
  constructor(
    readonly kind: VoiceErrorKind,
    detail?: string,
  ) {
    super(detail ?? kind);
  }
}

export interface VoiceExpenseResult {
  /** What the AI heard or read. */
  transcript: string;
  /** Cleaned-up expenses, ready for the expense form. */
  expenses: SavingsFormValue[];
}

/** Shape the model must answer with (JSON Schema). */
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    transcript: { type: 'string' },
    expenses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          type: { type: 'string', enum: ['money', 'metal'] },
          amount: { type: 'number' },
          currency: { type: 'string' },
          metal: { type: 'string', enum: METAL_CODES },
          purityLabel: { type: 'string' },
          grams: { type: 'number' },
        },
        required: ['label', 'type'],
      },
    },
  },
  required: ['transcript', 'expenses'],
};

interface RawExpense {
  label?: unknown;
  type?: unknown;
  amount?: unknown;
  currency?: unknown;
  metal?: unknown;
  purityLabel?: unknown;
  grams?: unknown;
}

@Injectable({ providedIn: 'root' })
export class VoiceExpenseService {
  private readonly aiKey = inject(AiKeyService);
  private readonly currencyService = inject(CurrencyService);

  parseAudio(audio: RecordedAudio, baseCurrency: string): Promise<VoiceExpenseResult> {
    return this.parse(
      [
        { type: 'text', text: this.instructions(baseCurrency, 'audio') },
        { type: 'audio', data: audio.base64, mime_type: audio.mimeType },
      ],
      baseCurrency,
    );
  }

  parseText(text: string, baseCurrency: string): Promise<VoiceExpenseResult> {
    return this.parse(
      [{ type: 'text', text: `${this.instructions(baseCurrency, 'text')}\n\nText:\n${text}` }],
      baseCurrency,
    );
  }

  /** Sends a tiny request to check that a key works. Throws a VoiceExpenseError if not. */
  async testKey(key: string): Promise<void> {
    await this.request(key, { model: GEMINI_MODEL, input: 'Reply with the word OK.' });
  }

  private async parse(input: unknown[], baseCurrency: string): Promise<VoiceExpenseResult> {
    const key = this.aiKey.apiKey();
    if (!key) throw new VoiceExpenseError('no-key');

    const data = await this.request(key, {
      model: GEMINI_MODEL,
      input,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: RESPONSE_SCHEMA,
      },
    });

    let parsed: { transcript?: unknown; expenses?: unknown };
    try {
      parsed = JSON.parse(modelText(data));
    } catch {
      throw new VoiceExpenseError('failed', 'Unreadable answer');
    }

    const expenses = (Array.isArray(parsed.expenses) ? parsed.expenses : [])
      .map((e: RawExpense) => this.clean(e, baseCurrency))
      .filter((e): e is SavingsFormValue => e !== null);
    const transcript = typeof parsed.transcript === 'string' ? parsed.transcript.trim() : '';

    if (!expenses.length) throw new VoiceExpenseError('empty', transcript);
    return { transcript, expenses };
  }

  private async request(key: string, body: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new VoiceExpenseError('network');
    }

    const text = await response.text();
    if (!response.ok) {
      const detail = errorMessage(text);
      if (response.status === 429) throw new VoiceExpenseError('rate', detail);
      if (
        response.status === 401 ||
        response.status === 403 ||
        /API_KEY|api key/i.test(text)
      ) {
        throw new VoiceExpenseError('key', detail);
      }
      throw new VoiceExpenseError('failed', detail);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new VoiceExpenseError('failed', 'Unreadable response');
    }
  }

  private instructions(baseCurrency: string, source: 'audio' | 'text'): string {
    const purities = METAL_CODES.map(
      (m) => `${m}: ${PURITY_OPTIONS[m].map((p) => p.label).join(', ')}`,
    ).join('; ');
    return [
      `You read a ${source === 'audio' ? 'voice note' : 'short note'} where someone lists money they spent, in Egyptian Arabic, Arabic or English.`,
      'Put what you heard or read in "transcript", word for word, in the original language.',
      'List every separate expense in "expenses", one item each. Do not invent expenses or amounts.',
      '- "label": a short name of what it was for (2-4 words), in the language the person used.',
      `- Money: "type": "money", "amount" as a number, "currency" as an ISO 4217 code. If no currency is said, use ${baseCurrency}. "جنيه" means EGP.`,
      `- Metal bought: "type": "metal", "metal" (one of ${METAL_CODES.join(', ')}), "grams" as a number, "purityLabel" from: ${purities}. "عيار 21" means 21K.`,
      'Numbers may be spoken as words (for example "مية وخمسين" is 150, "ألف" is 1000).',
      'If there is no expense with an amount, return an empty "expenses" list.',
    ].join('\n');
  }

  /** Keeps only valid values; returns null for an item that can't become an expense. */
  private clean(raw: RawExpense, baseCurrency: string): SavingsFormValue | null {
    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : '';

    if (raw.type === 'metal') {
      const metal = METAL_CODES.find((m) => m === raw.metal) as MetalCode | undefined;
      const grams = positive(raw.grams);
      if (!metal || !grams) return null;
      const purities = PURITY_OPTIONS[metal].map((p) => p.label);
      const said = typeof raw.purityLabel === 'string' ? raw.purityLabel.toUpperCase() : '';
      const purityLabel = purities.find((p) => p.toUpperCase() === said) ?? purities[0];
      return { type: 'metal', label, metal, grams, purityLabel, active: true };
    }

    const amount = positive(raw.amount);
    if (!amount) return null;
    const code = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : '';
    const currency = this.currencyService.getCurrencyByCode(code) ? code : baseCurrency;
    return { type: 'money', label, amount, currency, active: true };
  }
}

function positive(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

/** Text the model produced: the `text` parts of its `model_output` steps. */
function modelText(data: unknown): string {
  const steps = (data as { steps?: unknown })?.steps;
  if (!Array.isArray(steps)) return '';
  return steps
    .filter((s) => s?.type === 'model_output' && Array.isArray(s.content))
    .flatMap((s) => s.content)
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('');
}

/** Google errors come as `{error:{message}}` or `[{error:{message}}]`. */
function errorMessage(body: string): string | undefined {
  try {
    const json = JSON.parse(body);
    const error = (Array.isArray(json) ? json[0] : json)?.error;
    return typeof error?.message === 'string' ? error.message : undefined;
  } catch {
    return undefined;
  }
}
