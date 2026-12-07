// Phase 12 — client half of foreign-currency entry.
//
// This file is for PREVIEW ONLY. The figure actually stored is derived
// server-side in server/lib/fx.js from the original amount and the rate, so the
// two can never disagree; what happens here just shows the user what they are
// about to log. Keep the rounding rule in step with the server's all the same —
// a preview that differs from the saved value is its own kind of bug.

// The currencies /api/fx can price: the ~30 Frankfurter (ECB) quotes, plus the
// BACKUP_ONLY ones below. A user's own base currency is always offered too.
// Mirrors QUOTABLE_CURRENCIES in server/lib/fx.js (server test fails on drift).
export const QUOTABLE_CURRENCIES = [
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP',
  'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR',
  'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD',
  'VND', 'ZAR',
];

// Phase 22 — the ECB publishes no rate for these, so /api/fx gets them from
// ExchangeRate-API's free feed, whose terms require a visible credit wherever
// its rates are used. Mirrors BACKUP_ONLY_CURRENCIES in server/lib/fx.js.
export const BACKUP_ONLY_CURRENCIES = ['VND'];

/** True when a pair's rate comes from the backup source, so its credit shows. */
export function usesBackupRates(from, to) {
  return BACKUP_ONLY_CURRENCIES.includes(from) || BACKUP_ONLY_CURRENCIES.includes(to);
}

const ZERO_DECIMAL = new Set(['VND', 'JPY', 'KRW', 'ISK', 'CLP', 'HUF']);

/** Mirrors decimalsFor in server/lib/fx.js. */
export function decimalsFor(currency) {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

/**
 * What the server will store, computed the same way. Returns null when the
 * inputs are not yet complete enough to show anything.
 */
export function previewConvert({ originalAmount, fxRate, baseCurrency }) {
  if (!Number.isFinite(originalAmount) || originalAmount <= 0) return null;
  if (!Number.isFinite(fxRate) || fxRate <= 0) return null;
  return Number((originalAmount * fxRate).toFixed(decimalsFor(baseCurrency)));
}

/** Currency list to offer, with the user's own first and deduplicated. */
export function currencyOptions(baseCurrency) {
  return [baseCurrency, ...QUOTABLE_CURRENCIES.filter((c) => c !== baseCurrency)];
}
