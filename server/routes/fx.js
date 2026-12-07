import { Router } from 'express';
import { z } from 'zod';
import { BACKUP_ONLY_CURRENCIES, crossRateFromUsdTable } from '../lib/fx.js';

const router = Router();

// Frankfurter serves ECB reference rates: free, no API key, no rate limit worth
// worrying about, and no account to expire. It publishes ~30 currencies, which
// covers everywhere Alex is travelling — but NOT every currency Trim can be
// based in (VND is absent). A pair we cannot quote is a normal outcome here,
// not an error: the client falls back to letting the user type the rate.
const PROVIDER = 'https://api.frankfurter.dev/v1/latest';
const PROVIDER_NAME = 'ECB via Frankfurter';

// Phase 22 — the backup source, used ONLY for pairs involving a currency the ECB
// does not publish (BACKUP_ONLY_CURRENCIES: VND, for Alex's Vietnam trip). Every
// other pair still comes from the ECB exactly as before. ExchangeRate-API's open
// feed: free, no key, updated once a day. Its terms require a visible credit,
// which the client's ConversionLine shows for these pairs. Only two currency
// codes ever leave the server in this request — nothing about the user.
const BACKUP_PROVIDER = 'https://open.er-api.com/v6/latest/USD';
const BACKUP_NAME = 'ExchangeRate-API';
let backupTable = null; // { body, fetchedOn } — the whole USD table, one fetch a day

const querySchema = z.object({
  from: z.string().regex(/^[A-Za-z]{3}$/, 'Expected a 3-letter currency code'),
  to: z.string().regex(/^[A-Za-z]{3}$/, 'Expected a 3-letter currency code'),
});

// ECB publishes once a working day, so a rate is good for the rest of the day.
// An in-process Map is the right size of solution: it costs nothing, survives
// the burst of requests one Quick Add session makes, and a cold start simply
// re-fetches. Deliberately NOT a database table — there is nothing here worth
// persisting or backing up.
const cache = new Map(); // `${from}->${to}` -> { rate, date, fetchedOn }

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

// GET /api/fx?from=EUR&to=GBP
// -> 200 { rate, date, source, from, to }          rate available
// -> 200 { rate: null, reason, from, to }          pair not quotable — type it yourself
router.get('/', async (req, res, next) => {
  try {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid currency pair', details: parsed.error.flatten() });
    }
    const from = parsed.data.from.toUpperCase();
    const to = parsed.data.to.toUpperCase();

    // Same currency: no provider call, and no chance of a rate that is not 1.
    if (from === to) {
      return res.json({ rate: 1, date: todayUTC(), source: 'identity', from, to });
    }

    const key = `${from}->${to}`;
    const hit = cache.get(key);
    if (hit && hit.fetchedOn === todayUTC()) {
      return res.json({ rate: hit.rate, date: hit.date, source: hit.source, from, to });
    }

    if (BACKUP_ONLY_CURRENCIES.includes(from) || BACKUP_ONLY_CURRENCIES.includes(to)) {
      return res.json(await backupRate(from, to, key));
    }

    // Never let a slow third party hold a request open — the user is mid-typing.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    let upstream;
    try {
      upstream = await fetch(`${PROVIDER}?base=${from}&symbols=${to}`, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      });
    } catch {
      // Timeout, DNS, offline. Not a 500: the client has a manual path.
      return res.json({ rate: null, reason: 'unreachable', from, to });
    } finally {
      clearTimeout(timeout);
    }

    if (upstream.status === 404) {
      return res.json({ rate: null, reason: 'unsupported-pair', from, to });
    }
    if (!upstream.ok) {
      return res.json({ rate: null, reason: 'provider-error', from, to });
    }

    const body = await upstream.json();
    const rate = body?.rates?.[to];
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
      // A malformed or zero rate must never reach the conversion — it would
      // silently store an amount of 0.
      return res.json({ rate: null, reason: 'unsupported-pair', from, to });
    }

    const date = typeof body.date === 'string' ? body.date : todayUTC();
    cache.set(key, { rate, date, source: PROVIDER_NAME, fetchedOn: todayUTC() });
    res.json({ rate, date, source: PROVIDER_NAME, from, to });
  } catch (err) {
    next(err);
  }
});

// Same contract as the ECB path: a rate, or `rate: null` with a reason so the
// client offers the typed-rate path. Never throws for an upstream problem.
async function backupRate(from, to, key) {
  if (!backupTable || backupTable.fetchedOn !== todayUTC()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    let upstream;
    try {
      upstream = await fetch(BACKUP_PROVIDER, {
        signal: controller.signal,
        headers: { accept: 'application/json' },
      });
    } catch {
      return { rate: null, reason: 'unreachable', from, to };
    } finally {
      clearTimeout(timeout);
    }
    if (!upstream.ok) return { rate: null, reason: 'provider-error', from, to };
    let body;
    try {
      body = await upstream.json();
    } catch {
      return { rate: null, reason: 'provider-error', from, to };
    }
    if (body?.result !== 'success') return { rate: null, reason: 'provider-error', from, to };
    backupTable = { body, fetchedOn: todayUTC() };
  }

  const rate = crossRateFromUsdTable(backupTable.body, from, to);
  if (rate === null) return { rate: null, reason: 'unsupported-pair', from, to };
  const unix = backupTable.body.time_last_update_unix;
  const date = Number.isFinite(unix) ? new Date(unix * 1000).toISOString().slice(0, 10) : todayUTC();
  cache.set(key, { rate, date, source: BACKUP_NAME, fetchedOn: todayUTC() });
  return { rate, date, source: BACKUP_NAME, from, to };
}

export default router;
