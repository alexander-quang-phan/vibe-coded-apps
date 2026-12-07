import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decimalsFor, convertToBase, describeConversion, QUOTABLE_CURRENCIES, BACKUP_ONLY_CURRENCIES,
  crossRateFromUsdTable,
} from '../lib/fx.js';

test('the server and client quotable-currency lists are identical', () => {
  // Read as text so the check fails on drift, not on an import of client code.
  const source = readFileSync(new URL('../../client/src/lib/fx.js', import.meta.url), 'utf8');
  const block = source.match(/QUOTABLE_CURRENCIES = \[([\s\S]*?)\]/);
  assert.ok(block, 'client/src/lib/fx.js no longer declares QUOTABLE_CURRENCIES');
  assert.deepEqual(QUOTABLE_CURRENCIES, block[1].match(/[A-Z]{3}/g));
  assert.equal(QUOTABLE_CURRENCIES.length, 32);
  // Phase 22: VND is priced by the backup source, so it is offered for expenses.
  assert.ok(QUOTABLE_CURRENCIES.includes('VND'), 'VND must be offered for expenses');
});

test('the server and client backup-only lists are identical, and each is quotable', () => {
  const source = readFileSync(new URL('../../client/src/lib/fx.js', import.meta.url), 'utf8');
  const block = source.match(/BACKUP_ONLY_CURRENCIES = \[([\s\S]*?)\]/);
  assert.ok(block, 'client/src/lib/fx.js no longer declares BACKUP_ONLY_CURRENCIES');
  assert.deepEqual(BACKUP_ONLY_CURRENCIES, block[1].match(/[A-Z]{3}/g));
  for (const c of BACKUP_ONLY_CURRENCIES) assert.ok(QUOTABLE_CURRENCIES.includes(c), c);
});

// A trimmed copy of the real open.er-api.com/v6/latest/USD response, 7 Dec 2026.
const USD_TABLE = {
  result: 'success',
  base_code: 'USD',
  time_last_update_unix: 1796601751,
  rates: { USD: 1, GBP: 0.770316, VND: 26063.174101, EUR: 0.86 },
};

test('the backup VND->GBP rate is a USD cross, accurate to 6 significant figures', () => {
  // 0.770316 / 26063.174101 = 0.0000295557... — NOT the feed's direct 0.00003.
  assert.equal(crossRateFromUsdTable(USD_TABLE, 'VND', 'GBP'), 0.0000295557);
  // Alex's case end to end: a 2,000,000 dong hotel night logs as £59.11.
  assert.equal(
    convertToBase({ originalAmount: 2000000, fxRate: 0.0000295557, baseCurrency: 'GBP' }),
    59.11,
  );
  // The other way, for a VND-based user spending pounds.
  assert.equal(crossRateFromUsdTable(USD_TABLE, 'GBP', 'VND'), 33834.4);
  // USD itself is the table's base and is priced at 1.
  assert.equal(crossRateFromUsdTable(USD_TABLE, 'VND', 'USD'), 0.0000383683);
});

test('a malformed or incomplete backup table gives no rate rather than a wrong one', () => {
  for (const bad of [
    null,
    {},
    { ...USD_TABLE, result: 'error' },
    { ...USD_TABLE, base_code: 'EUR' },
    { ...USD_TABLE, rates: { GBP: 0.77 } },
    { ...USD_TABLE, rates: { GBP: 0, VND: 26000 } },
    { ...USD_TABLE, rates: { GBP: '0.77', VND: 26000 } },
    { ...USD_TABLE, rates: { GBP: 0.77, VND: Number.POSITIVE_INFINITY } },
  ]) {
    assert.equal(crossRateFromUsdTable(bad, 'VND', 'GBP'), null, JSON.stringify(bad));
  }
});

test('decimals follow the currency, and VND has none', () => {
  assert.equal(decimalsFor('GBP'), 2);
  assert.equal(decimalsFor('USD'), 2);
  assert.equal(decimalsFor('PLN'), 2);
  assert.equal(decimalsFor('VND'), 0);
  // Zero-decimal currencies Trim cannot be BASED in, but a traveller can spend in.
  assert.equal(decimalsFor('JPY'), 0);
  // Anything unlisted gets the common case rather than throwing.
  assert.equal(decimalsFor('CZK'), 2);
  assert.equal(decimalsFor('ZZZ'), 2);
});

test("converts a foreign amount into the user's own currency", () => {
  // Alex's actual case: a EUR 45 tour, GBP base, ECB rate on 2026-08-10.
  assert.equal(convertToBase({ originalAmount: 45, fxRate: 0.85565, baseCurrency: 'GBP' }), 38.5);
});

test('rounds to the base currency, not the original', () => {
  // 45 * 0.85565 = 38.50425 -> 38.50 for GBP...
  assert.equal(convertToBase({ originalAmount: 45, fxRate: 0.85565, baseCurrency: 'GBP' }), 38.5);
  // ...but a VND-based user gets a whole number, never 38.50 dong.
  assert.equal(
    convertToBase({ originalAmount: 45, fxRate: 29123.4567, baseCurrency: 'VND' }),
    1310556,
  );
});

test('a rate of 1 is a no-op beyond rounding', () => {
  assert.equal(convertToBase({ originalAmount: 12.34, fxRate: 1, baseCurrency: 'GBP' }), 12.34);
});

test('tiny rates do not collapse to zero silently — they round honestly', () => {
  // 50000 VND spent by a GBP user at ~0.0000305. The product is 1.525, and this
  // lands on 1.52, NOT 1.53: toFixed is not round-half-up, because 1.525 is
  // really 1.52499999999999991 in binary. Asserting the true value rather than
  // the arithmetically "expected" one — a half-penny either way is immaterial
  // here, but a test that lies about how rounding works is not.
  assert.equal(
    convertToBase({ originalAmount: 50000, fxRate: 0.0000305, baseCurrency: 'GBP' }),
    1.52,
  );
  // A genuinely sub-penny amount rounds to 0.00 rather than throwing; the route
  // rejects it, but the pure function stays total.
  assert.equal(convertToBase({ originalAmount: 1, fxRate: 0.000001, baseCurrency: 'GBP' }), 0);
});

test('rejects inputs that would produce a nonsense amount', () => {
  for (const bad of [
    { originalAmount: 0, fxRate: 1, baseCurrency: 'GBP' },
    { originalAmount: -5, fxRate: 1, baseCurrency: 'GBP' },
    { originalAmount: 45, fxRate: 0, baseCurrency: 'GBP' },
    { originalAmount: 45, fxRate: -1, baseCurrency: 'GBP' },
    { originalAmount: Number.NaN, fxRate: 1, baseCurrency: 'GBP' },
    { originalAmount: 45, fxRate: Number.POSITIVE_INFINITY, baseCurrency: 'GBP' },
  ]) {
    assert.throws(() => convertToBase(bad), /fx/i, `should have rejected ${JSON.stringify(bad)}`);
  }
});

test('floating point does not leak into the stored figure', () => {
  // 0.1 * 3 style drift must not survive into money.
  const r = convertToBase({ originalAmount: 0.1, fxRate: 3, baseCurrency: 'GBP' });
  assert.equal(r, 0.3);
  assert.equal(String(r), '0.3');
});

test('describeConversion renders the audit line the UI shows', () => {
  assert.equal(
    describeConversion({ originalAmount: 45, originalCurrency: 'EUR', fxRate: 0.85565 }),
    '€45.00 at 0.85565',
  );
  // Falls back to the plain code when there is no symbol for it.
  assert.equal(
    describeConversion({ originalAmount: 200, originalCurrency: 'CZK', fxRate: 0.0338 }),
    'CZK 200.00 at 0.0338',
  );
  // Zero-decimal original.
  assert.equal(
    describeConversion({ originalAmount: 50000, originalCurrency: 'VND', fxRate: 0.0000305 }),
    '₫50000 at 0.0000305',
  );
});
