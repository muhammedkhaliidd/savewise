/**
 * Built-in Gemini key used when the user hasn't set their own in Settings.
 *
 * Empty on purpose: the real key is `GEMINI_API_KEY` in `environments/.env` (gitignored, see
 * `environments/.env.example`).
 * `npm run env` (run automatically before start/build) writes it to `ai-default-key.local.ts`,
 * which angular.json swaps in for this file (`fileReplacements`).
 */
export const AI_DEFAULT_KEY = '';
