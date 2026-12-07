// Phase 12 — foreign-currency expenses.
//
// The one place that turns "what the user typed abroad" into "the number stored
// in transactions.amount". Kept pure and in one file for the same reason
// lib/overallBudget.js and lib/runningAverage.js are: a money rule implemented
// twice eventually disagrees with itself.
//
// The invariant the whole feature rests on: `transactions.amount` is ALWAYS in
// the user's own default currency. Nothing downstream — budgets, analytics,
// projections, affordability, the running average — knows or cares that a row
// was originally paid in euros. That is what keeps this feature additive.

// Currencies quoted without minor units. Mirrors ZERO_DECIMAL in
// client/src/components/ui/money-input.jsx and the maximumFractionDigits rule in
// client/src/lib/format.js — keep the three in step.
const ZERO_DECIMAL = new Set(['VND', 'JPY', 'KRW', 'ISK', 'CLP', 'HUF']);

// Only for the human-readable audit line. A missing symbol is not an error; we
// fall back to the ISO code, which is unambiguous if less pretty.
const SYMBOLS = {
  EUR: '€',
  GBP: '£',
  USD: '$',
  AUD: 'A$',
  VND: '₫',
  PLN: 'zł',
  CHF: 'CHF ',
  JPY: '¥',
};

// The currencies /api/fx can price, for checking a trip stop's currency. Mirrors
// QUOTABLE_CURRENCIES in client/src/lib/fx.js; test/fx.test.js fails if they differ.
// All but the BACKUP_ONLY ones come from the ECB; those come from the backup source.
export const QUOTABLE_CURRENCIES = [
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP',
  'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR',
  'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD',
  'VND', 'ZAR',
];

// Phase 22 — currencies the ECB does not publish, priced by the backup source
// (ExchangeRate-API's free open feed) instead. Mirrors BACKUP_ONLY_CURRENCIES in
// client/src/lib/fx.js, which shows that source's required credit for these.
export const BACKUP_ONLY_CURRENCIES = ['VND'];

/**
 * The rate for one pair out of the backup source's USD-based table.
 *
 * Read as a cross rate through USD, never as a direct quote: the feed rounds
 * every figure to 6 decimal places, so asking it for VND->GBP directly gives
 * 0.00003 (one significant figure, about 1.5% off). USD->GBP (0.770316) and
 * USD->VND (26063.174101) both keep six or more significant figures, so the
 * cross is accurate to about one part in a million.
 *
 * @param {unknown} body the parsed JSON from open.er-api.com/v6/latest/USD
 * @returns {number|null} units of `to` per 1 `from`, to 6 significant figures,
 *   or null if the table is malformed or lacks either currency
 */
export function crossRateFromUsdTable(body, from, to) {
  if (!body || body.result !== 'success' || body.base_code !== 'USD') return null;
  const perUsd = (code) => (code === 'USD' ? 1 : body.rates?.[code]);
  const f = perUsd(from);
  const t = perUsd(to);
  if (typeof f !== 'number' || typeof t !== 'number') return null;
  if (!Number.isFinite(f) || !Number.isFinite(t) || f <= 0 || t <= 0) return null;
  const rate = Number((t / f).toPrecision(6));
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/** Minor-unit count for a currency. Unknown codes get the common case. */
export function decimalsFor(currency) {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

/**
 * Convert a foreign amount into the user's base currency.
 *
 * Rounding is to the BASE currency's precision, never the original's — a
 * VND-based user must never end up holding 38.50 dong.
 *
 * @param {{originalAmount: number, fxRate: number, baseCurrency: string}} args
 *   `fxRate` is units of base per 1 unit of original.
 * @returns {number} the amount to store in transactions.amount
 */
export function convertToBase({ originalAmount, fxRate, baseCurrency }) {
  if (!Number.isFinite(originalAmount) || originalAmount <= 0) {
    throw new Error('fx: originalAmount must be a positive finite number');
  }
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error('fx: fxRate must be a positive finite number');
  }
  const decimals = decimalsFor(baseCurrency);
  return Number((originalAmount * fxRate).toFixed(decimals));
}

/** "€45.00 at 0.85565" — the line shown under a converted transaction. */
export function describeConversion({ originalAmount, originalCurrency, fxRate }) {
  const symbol = SYMBOLS[originalCurrency] ?? `${originalCurrency} `;
  const amount = originalAmount.toFixed(decimalsFor(originalCurrency));
  return `${symbol}${amount} at ${fxRate}`;
}
