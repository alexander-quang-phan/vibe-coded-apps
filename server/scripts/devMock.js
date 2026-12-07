// Trim mock API — run the full UI without Supabase or an Anthropic key.
//
//   npm run dev:mock   (from server/)
//
// Serves every /api/* endpoint the client calls from an in-memory dataset,
// reusing the real pure libs (gamification, subscription detection,
// recurrence date math) so the numbers behave like production. Auth is a
// no-op: any Bearer token passes. The one exception is POST/GET
// /api/cron/recurrences (Task 6.12a), which mirrors production's real
// CRON_SECRET gate so its 503/401/200 contract can be verified without a
// real Supabase project — see that route below.
// Nothing persists — restart to reset the demo data.
//
// Note: the client's LOGIN screen still talks to real Supabase Auth (that's
// by design — this mock only replaces the data API). Log in with any real
// account; the data you then see comes from here, not the database.
import express from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { applyLogEvent, titleForLevel, levelProgress } from '../lib/gamification.js';
import { detectSubscriptions } from '../lib/subscriptions.js';
import { suggestCategoryName } from '../lib/categoryKeywords.js';
import { nextRunDate, dueRecurrences, manualMerchantKey, isTracked } from '../lib/recurrences.js';
// Phase 17 — the SAME matcher and row builder the real route uses, imported
// rather than re-implemented, so the mock page cannot drift from the real one.
import {
  buildDetectedRow, buildManualRow, trackedPrototypes, suppressDetected, summarise, categoryShape,
  repeatPrototypes, repeatingFor, activeTrackedFor, repeatingBlocks, repeatingClash,
} from '../lib/subscriptionRows.js';
import {
  prototypeOf, bestPreviewMatch, bestTrackedMatch, exactNoteConflict, sameAsDetected,
  looksLikeSameCharge, nameStrength, cycleAligned, within,
} from '../lib/subscriptionMatch.js';
import { normaliseMerchant } from '../lib/merchant.js';
import { isSingleEmoji } from '../lib/emoji.js';
import { resolveTotalBudget, buildPace } from '../lib/overallBudget.js';
import { buildRunningAverage } from '../lib/runningAverage.js';
import { convertToBase } from '../lib/fx.js';
import { dayInZone, monthBounds, addMonths } from '../lib/month.js';
import { monthlyEquivalentLimit } from '../lib/budgetPeriod.js';
import { sumSpecialOnTrips } from '../lib/special.js';
// Phase 18 — the SAME trip rules and figures the real routes use, never re-implemented.
import {
  deriveTripWrite, tripCreateSchema, tripPatchSchema, fromGroupSchema, bulkAddSchema, DELETE_MODES,
  checkTripPlan, checkTripCategories, stopRow, diffStops, diffCategoryBudgets,
  allCategoryLines, diffCityBudgets, cityLinesFor,
} from '../lib/tripRules.js';
import {
  summariseTrip, presentTrip, splitUntagged, untaggedWindowStart,
} from '../lib/trips.js';

const PORT = process.env.PORT || 3001;
const app = express();
app.use(express.json({ limit: '100kb' }));

// ---------------------------------------------------------------------------
// Seed data
// ---------------------------------------------------------------------------

const USER = { id: randomUUID(), email: 'demo@trim.app' };

const DEFAULT_CATEGORIES = [
  ['Food', '🍔', '#f97316', 'expense'],
  ['Transport', '🚗', '#3b82f6', 'expense'],
  ['Rent', '🏠', '#8b5cf6', 'expense'],
  ['Bills', '💡', '#ec4899', 'expense'],
  ['Groceries', '🛒', '#84cc16', 'expense'],
  ['Entertainment', '🎬', '#f59e0b', 'expense'],
  ['Shopping', '🛍️', '#06b6d4', 'expense'],
  ['Health', '💊', '#10b981', 'expense'],
  ['Other', '📦', '#64748b', 'expense'],
  ['Salary', '💼', '#22c55e', 'income'],
  ['Freelance', '💻', '#14b8a6', 'income'],
  ['Other Income', '💰', '#eab308', 'income'],
];

const categories = DEFAULT_CATEGORIES.map(([name, icon, color, type], i) => ({
  id: randomUUID(),
  name,
  icon,
  color,
  type,
  is_default: true,
  sort_order: i + 1,
}));
const cat = (name) => categories.find((c) => c.name === name);

// Mirrors the real server: the USER's calendar day. Held in its own variable
// rather than read off `stats`, because the seed data below calls this while
// `stats` is still being initialised (a `let` in its temporal dead zone).
// PATCH /api/me keeps it in step.
let mockZone = null;
const todayUTC = () => dayInZone(mockZone);
function daysAgoISO(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

let transactions = [];
function seedTx(categoryName, amount, description, dAgo, type = 'expense', isSpecial = false) {
  transactions.push({
    id: randomUUID(),
    amount,
    type,
    description: description || null,
    date: daysAgoISO(dAgo),
    category_id: cat(categoryName).id,
    is_recurring: false,
    is_special: isSpecial,
    recurrence_id: null,
    trip_id: null,
    trip_stop_id: null,
    created_at: new Date(Date.now() - dAgo * 86_400_000).toISOString(),
  });
}

// Salary + rent, monthly
for (const n of [2, 32, 62, 92]) seedTx('Salary', 2450, 'Salary', n, 'income');
for (const n of [1, 31, 61, 91]) seedTx('Rent', 850, 'Rent', n);
// Recurring with descriptions → described subscription detection
for (const n of [5, 35, 65, 95]) seedTx('Entertainment', 12.99, 'Netflix', n);
for (const n of [8, 38, 68, 98]) seedTx('Entertainment', 10.99, 'Spotify', n);
for (const n of [3, 33, 63, 93]) seedTx('Health', 32, 'PureGym membership', n);
// Recurring without description → inferred (synthetic-key) detection
for (const n of [6, 36, 66, 96]) seedTx('Bills', 9.99, '', n);
// Groceries ~2x/week
const shops = ['Tesco', 'Sainsburys', 'Aldi', 'Tesco', 'Lidl'];
for (let n = 0; n < 100; n += 3) {
  if (n % 6 < 3) seedTx('Groceries', 18 + ((n * 7) % 32), shops[n % shops.length], n);
}
// Dining + coffees
const spots = ['Pret', 'Nandos', 'Franco Manca', 'Dishoom', 'Five Guys', ''];
for (let n = 2; n < 100; n += 5) seedTx('Food', 9 + ((n * 3) % 28), spots[n % spots.length], n);
for (const n of [0, 1, 4, 7, 9, 12]) seedTx('Food', 3.4, '', n);
// Transport
for (let n = 1; n < 100; n += 4) seedTx('Transport', 2.8 + (n % 3) * 1.7, n % 8 === 1 ? 'Uber' : 'TfL', n);
// Occasional shopping
for (const [n, amount, description] of [
  [4, 34.5, 'Uniqlo'], [18, 59.99, 'Nike trainers'], [40, 22, 'Waterstones'],
  [55, 89, 'Zara haul'], [77, 45.5, 'Argos'],
]) seedTx('Shopping', amount, description, n);
// Special expenses (Task 9.2) — a couple of flagged one-offs so the pref has
// something to show once the user turns it on.
seedTx('Shopping', 180, "Mum's birthday gift", 10, 'expense', true);
seedTx('Entertainment', 240, 'Weekend trip', 25, 'expense', true);
// Phase 12 — a euro expense, so the "you paid €45.00" line is visible in dev.
transactions.push({
  id: randomUUID(),
  amount: 38.5,
  type: 'expense',
  description: 'Rome walking tour',
  date: daysAgoISO(1),
  category_id: cat('Entertainment').id,
  is_recurring: false,
  is_special: false,
  recurrence_id: null,
  original_amount: 45,
  original_currency: 'EUR',
  fx_rate: 0.85565,
  created_at: new Date(Date.now() - 86_400_000).toISOString(),
});

// Task 6.12a — manually-marked recurrences, seeded with the linked "opt-in"
// transaction the user logged by hand when they created the schedule, so
// /api/subscriptions has a `source: 'manual'` row to show out of the box.
let recurrences = [];
function seedRecurrence({ categoryName, amount, description, interval, dAgo, cancelled = false }) {
  const id = randomUUID();
  const txDate = daysAgoISO(dAgo);
  const createdAt = new Date(Date.now() - dAgo * 86_400_000).toISOString();
  const anchorDay = Number(txDate.slice(8, 10));
  recurrences.push({
    id,
    user_id: USER.id,
    category_id: cat(categoryName).id,
    type: 'expense',
    amount,
    description: description || null,
    interval,
    next_run_at: nextRunDate(txDate, interval, anchorDay),
    last_run_at: null,
    cancelled_at: cancelled ? new Date().toISOString() : null,
    created_at: createdAt,
    auto_log: true, // Repeat-this: explicit, exactly as the real route writes it
  });
  transactions.push({
    id: randomUUID(),
    amount,
    type: 'expense',
    description: description || null,
    date: txDate,
    category_id: cat(categoryName).id,
    is_recurring: true,
    is_special: false,
    recurrence_id: id,
    created_at: createdAt,
  });
}
seedRecurrence({ categoryName: 'Bills', amount: 145, description: 'Council Tax', interval: 'monthly', dAgo: 20 });
seedRecurrence({
  categoryName: 'Shopping',
  amount: 60,
  description: 'Storage unit',
  interval: 'monthly',
  dAgo: 200,
  cancelled: true,
});

// Phase 17 — a subscription Alex MARKED himself (tracked, never auto-logged), with
// one attached charge, one unlinked look-alike near its next date (so Quick Add's
// "Is this your Disney Plus subscription?" and the attach paths have something to
// show), and one older look-alike (so "Other charges like this one" lists it).
{
  const id = randomUUID();
  const ent = cat('Entertainment').id;
  recurrences.push({
    id, user_id: USER.id, category_id: ent, type: 'expense', amount: 7.99,
    description: 'Disney Plus', interval: 'monthly', next_run_at: null, last_run_at: null,
    cancelled_at: null, created_at: new Date(Date.now() - 25 * 86_400_000).toISOString(),
    auto_log: false,
  });
  const charge = (dAgo, recId) => ({
    id: randomUUID(), amount: 7.99, type: 'expense', description: 'Disney Plus',
    date: daysAgoISO(dAgo), category_id: ent, is_recurring: false, is_special: false,
    recurrence_id: recId, created_at: new Date(Date.now() - dAgo * 86_400_000).toISOString(),
  });
  transactions.push(charge(25, id), charge(0, null), charge(55, null));
}

let budgets = [
  ['Groceries', 260], ['Food', 120], ['Transport', 80],
  ['Entertainment', 40], ['Shopping', 100], ['Rent', 950],
].map(([name, amount_limit], i) => ({
  id: randomUUID(),
  category_id: cat(name).id,
  amount_limit,
  period: 'monthly',
  created_at: new Date(Date.now() - (90 - i) * 86_400_000).toISOString(),
}));

let goals = [
  {
    id: randomUUID(),
    name: 'Japan trip',
    emoji: '🗾',
    target_amount: 1800,
    current_amount: 620,
    target_date: daysAgoISO(-150),
    created_at: new Date(Date.now() - 80 * 86_400_000).toISOString(),
  },
];
let contributions = [
  [120, 80], [100, 52], [150, 24], [250, 6],
].map(([amount, n]) => ({
  id: randomUUID(),
  goal_id: goals[0].id,
  amount,
  note: null,
  created_at: new Date(Date.now() - n * 86_400_000).toISOString(),
}));

let stats = {
  user_id: USER.id,
  current_streak: 6,
  longest_streak: 14,
  shields: 1,
  xp_points: 1240,
  level: 13,
  badges: [],
  currency: 'GBP',
  timezone: null,
  simple_mode: false,
  monthly_limit: null,
  display_name: 'Alex',
  last_logged_date: todayUTC(),
  special_expenses_enabled: false,
};

let subscriptionOverrides = new Map(); // merchant_key -> { status, display_name, decided_at }
let askMessages = [];

// ---------------------------------------------------------------------------
// Helpers mirroring the real routes
// ---------------------------------------------------------------------------

// monthBounds comes from lib/month.js, zoned by the reported timezone.
const monthBoundsForUser = () => monthBounds(mockZone);

const round2 = (n) => Number(n.toFixed(2));
const catById = (id) => categories.find((c) => c.id === id) ?? null;
const catShape = (c) => (c ? { id: c.id, name: c.name, icon: c.icon, color: c.color } : null);

function statsShape() {
  return {
    currentStreak: stats.current_streak,
    longestStreak: stats.longest_streak,
    shields: stats.shields,
    xpPoints: stats.xp_points,
    level: stats.level,
    title: titleForLevel(stats.level),
    ...levelProgress(stats.xp_points),
  };
}
function prefsShape() {
  return {
    currency: stats.currency,
    simpleMode: stats.simple_mode,
    displayName: stats.display_name,
    monthlyLimit: stats.monthly_limit,
    specialExpensesEnabled: stats.special_expenses_enabled,
    timezone: stats.timezone ?? null,
  };
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => res.json({ status: 'ok', mock: true }));

app.get('/api/me', (_req, res) => {
  res.json({
    user: USER,
    preferences: prefsShape(),
    stats: { ...statsShape(), badges: stats.badges },
  });
});

app.patch('/api/me', (req, res) => {
  const { currency, simpleMode, displayName, monthlyLimit, specialExpensesEnabled, timezone } = req.body ?? {};
  if (timezone !== undefined) {
    stats.timezone = timezone;
    mockZone = timezone; // keep the day/month helpers in step
  }
  if (currency !== undefined) stats.currency = currency;
  if (simpleMode !== undefined) stats.simple_mode = !!simpleMode;
  if (displayName !== undefined) stats.display_name = displayName || null;
  if (monthlyLimit !== undefined) stats.monthly_limit = monthlyLimit;
  if (specialExpensesEnabled !== undefined) stats.special_expenses_enabled = !!specialExpensesEnabled;
  res.json({ preferences: prefsShape() });
});

app.get('/api/categories', (_req, res) => res.json({ categories }));

app.get('/api/categories/suggest', (req, res) => {
  const desc = String(req.query.desc ?? '').trim();
  if (desc.length < 2) return res.json({ categoryId: null, confidence: 'none', source: 'none' });
  const term = desc.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ');
  const matches = transactions.filter((t) => (t.description ?? '').toLowerCase().includes(term));
  if (term && matches.length > 0) {
    const counts = new Map();
    for (const m of matches) counts.set(m.category_id, (counts.get(m.category_id) ?? 0) + 1);
    const [categoryId, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return res.json({ categoryId, confidence: count >= 3 ? 'high' : 'medium', source: 'history' });
  }
  const keywordName = suggestCategoryName(desc);
  const c = keywordName ? categories.find((x) => x.name === keywordName && x.type === 'expense') : null;
  if (c) return res.json({ categoryId: c.id, confidence: 'medium', source: 'keyword' });
  res.json({ categoryId: null, confidence: 'none', source: 'none' });
});

app.post('/api/categories', (req, res) => {
  const { name, icon = '📦', color = '#64748b', type } = req.body ?? {};
  // Task 10 A3 — mirror the real route's any-single-emoji rule so the
  // reject-"hack" / accept-👨‍👩‍👧‍👦 contract is provable without Supabase.
  if (!isSingleEmoji(icon)) {
    return res.status(400).json({ error: 'Invalid category', details: { fieldErrors: { icon: ['Pick a single emoji.'] } } });
  }
  const c = { id: randomUUID(), name, icon, color, type, is_default: false, sort_order: 99 };
  categories.push(c);
  res.status(201).json({ category: c });
});

app.patch('/api/categories/:id', (req, res) => {
  const c = catById(req.params.id);
  if (!c) return res.status(404).json({ error: 'Category not found' });
  if (req.body?.icon !== undefined && !isSingleEmoji(req.body.icon)) {
    return res.status(400).json({ error: 'Invalid update', details: { fieldErrors: { icon: ['Pick a single emoji.'] } } });
  }
  for (const k of ['name', 'icon', 'color']) if (req.body?.[k] !== undefined) c[k] = req.body[k];
  res.json({ category: c });
});

app.delete('/api/categories/:id', (req, res) => {
  const c = catById(req.params.id);
  if (!c) return res.status(404).json({ error: 'Category not found' });
  if (['Other', 'Other Income'].includes(c.name) && c.is_default) {
    return res.status(403).json({ error: 'This category is the reassign safety net.' });
  }
  const referencing = transactions.filter((t) => t.category_id === c.id);
  const referencingRecs = recurrences.filter((r) => r.category_id === c.id);
  const reassignTo = req.query.reassign_to;
  const inUse = referencing.length > 0 || referencingRecs.length > 0;
  if (inUse && !reassignTo) {
    return res.status(409).json({
      error: 'Category is in use',
      transactionCount: referencing.length,
      subscriptionCount: referencingRecs.length,
    });
  }
  if (inUse && reassignTo) {
    if (reassignTo === c.id) return res.status(400).json({ error: 'Cannot reassign to the category being deleted' });
    const target = catById(reassignTo);
    if (!target) return res.status(404).json({ error: 'Reassign target not found' });
    if (target.type !== c.type) return res.status(400).json({ error: 'Reassign target must be the same type' });
    for (const t of referencing) t.category_id = reassignTo;
    for (const r of referencingRecs) r.category_id = reassignTo;
  }
  budgets = budgets.filter((b) => b.category_id !== c.id);
  categories.splice(categories.indexOf(c), 1);
  res.status(204).end();
});

app.get('/api/transactions', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month ?? '') ? req.query.month : null;
  let list = transactions;
  if (month) {
    // Mirrors routes/transactions.js: the requested month's own bounds. This used
    // to call monthBounds(new Date(...)) — a Date where a ZONE is expected — so the
    // mock always answered with the current month, whatever was asked.
    list = list.filter((t) => t.date >= `${month}-01` && t.date < `${addMonths(month, 1)}-01`);
  }
  const sorted = [...list].sort(
    (a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at),
  );
  res.json({ transactions: sorted.slice(0, limit) });
});

app.post('/api/transactions', (req, res) => {
  const { categoryId, amount, type, description, date, isSpecial, specialGroupId, tripId, tripStopId, recurring, foreign, clientToday } = req.body ?? {};
  const c = catById(categoryId);
  if (!c) return res.status(404).json({ error: 'Category not found' });
  if (c.type !== type) return res.status(400).json({ error: 'Category type does not match transaction type' });
  if (isSpecial && type === 'income') {
    return res.status(400).json({ error: 'Only expenses can be special' });
  }
  if (recurring && type === 'income') {
    return res.status(400).json({ error: 'Only expenses can be recurring' });
  }
  // Phase 18 — lib/tripRules.js, exactly as routes/transactions.js.
  const tripWrite = mockTripWrite(null, {
    tripId, tripStopId, isSpecial, specialGroupId, type, date: date || todayUTC(), recurring: !!recurring,
  });
  if (tripWrite.error) return res.status(tripWrite.status).json({ error: tripWrite.error });
  const effectiveSpecial = isSpecial ?? tripWrite.fields.is_special ?? false;
  if (specialGroupId && !effectiveSpecial) {
    return res.status(400).json({ error: 'Only special expenses can belong to a group' });
  }

  // Phase 12 — mirrors routes/transactions.js: the stored amount is DERIVED
  // from the original and the rate, never trusted from the client.
  let storedAmount = amount;
  let fx = null;
  if (foreign) {
    const oc = String(foreign.originalCurrency).toUpperCase();
    if (oc === stats.currency) {
      storedAmount = convertToBase({ originalAmount: foreign.originalAmount, fxRate: 1, baseCurrency: stats.currency });
    } else {
      storedAmount = convertToBase({ originalAmount: foreign.originalAmount, fxRate: foreign.fxRate, baseCurrency: stats.currency });
      if (storedAmount <= 0) {
        return res.status(400).json({ error: 'That converts to zero in your currency — check the amount and rate' });
      }
      fx = { originalAmount: foreign.originalAmount, originalCurrency: oc, fxRate: foreign.fxRate };
    }
  }

  const txDate = date || todayUTC();
  let recurrence = null;
  if (recurring) {
    // Phase 17 — one note, one kind, exactly as routes/transactions.js.
    const clashP = description ? activeTrackedFor({ description }, mockState().protos) : null;
    if (clashP) {
      const clashName = recurrences.find((x) => x.id === clashP.id)?.description || null;
      return res.status(409).json({
        error: `You already track ${clashName ? `“${clashName}”` : 'this'} as a subscription — untick “Repeat this”, then add the charge to it from its Edit dialog`,
        existing: { merchantKey: manualMerchantKey(clashP.id), name: clashName },
      });
    }
    const anchorDay = Number(txDate.slice(8, 10));
    const id = randomUUID();
    recurrence = {
      id,
      user_id: USER.id,
      category_id: categoryId,
      type,
      // The CONVERTED figure, as the real route stores (was the client amount).
      amount: storedAmount,
      description: description || null,
      interval: recurring.interval,
      next_run_at: nextRunDate(txDate, recurring.interval, anchorDay),
      last_run_at: null,
      cancelled_at: null,
      created_at: new Date().toISOString(),
      auto_log: true,
    };
    recurrences.push(recurrence);
  }

  const tx = {
    id: randomUUID(),
    amount: storedAmount,
    type,
    description: description || null,
    date: txDate,
    category_id: categoryId,
    is_recurring: !!recurrence,
    is_special: !!effectiveSpecial,
    special_group_id: specialGroupId ?? null,
    trip_id: tripWrite.fields.trip_id ?? null,
    trip_stop_id: tripWrite.fields.trip_stop_id ?? null,
    recurrence_id: recurrence?.id ?? null,
    original_amount: fx?.originalAmount ?? null,
    original_currency: fx?.originalCurrency ?? null,
    fx_rate: fx?.fxRate ?? null,
    created_at: new Date().toISOString(),
  };
  transactions.push(tx);
  const { next, delta } = applyLogEvent(stats, clientToday || todayUTC());
  stats = { ...stats, ...next };
  // Phase 17 — mirrors routes/transactions.js findSubscriptionMatch.
  let subscriptionMatch = null;
  if (type === 'expense' && !recurrence) {
    const st = mockState();
    const best = bestTrackedMatch({ ...tx, recurrence_id: null }, st.protos);
    if (best && !repeatingBlocks(tx, best.proto, st.repeatProtos)) {
      subscriptionMatch = {
        ...mockSubRef(best.proto), kind: best.kind,
        canReactivate: !repeatingClash(best.proto, st.repeatProtos),
      };
    }
  }
  res.status(201).json({
    transaction: tx,
    delta,
    subscriptionMatch,
    recurrence: recurrence
      ? {
          id: recurrence.id,
          interval: recurrence.interval,
          nextRunAt: recurrence.next_run_at,
          amount: Number(recurrence.amount),
          categoryId: recurrence.category_id,
          merchantKey: manualMerchantKey(recurrence.id),
        }
      : null,
  });
});

app.post('/api/transactions/parse', (req, res) => {
  // Canned parser: pull the first number, guess Food, date = today.
  const text = String(req.body?.text ?? '');
  const m = text.match(/(\d+(?:[.,]\d{1,2})?)/);
  if (!m) return res.status(422).json({ error: 'parse_failed', reason: 'unparseable' });
  const major = Number(m[1].replace(',', '.'));
  res.json({
    parsed: {
      amount: Math.round(major * 100),
      currency: stats.currency,
      categoryId: cat('Food').id,
      description: text.slice(0, 60),
      occurredAt: todayUTC(),
      confidence: 'high',
    },
  });
});

app.patch('/api/transactions/:id', (req, res) => {
  const tx = transactions.find((t) => t.id === req.params.id);
  if (!tx) return res.status(404).json({ error: 'Transaction not found' });
  const { categoryId, amount, type, description, date, isSpecial, specialGroupId, tripId, tripStopId, foreign } = req.body ?? {};
  const effectiveType = type !== undefined ? type : tx.type;
  const tripWrite = mockTripWrite(tx, {
    tripId, tripStopId, isSpecial, specialGroupId, type: effectiveType, date: date ?? tx.date,
  });
  if (tripWrite.error) return res.status(tripWrite.status).json({ error: tripWrite.error });
  const effectiveSpecial = isSpecial !== undefined ? isSpecial : tripWrite.fields.is_special ?? tx.is_special;
  if (effectiveSpecial && effectiveType === 'income') {
    return res.status(400).json({ error: 'Only expenses can be special' });
  }
  // Un-starring CLEARS the group rather than being rejected — see the real
  // route for why (rejecting it made grouped transactions un-starrable).
  const effectiveGroup =
    isSpecial === false
      ? null
      : specialGroupId !== undefined
        ? specialGroupId
        : tripWrite.fields.special_group_id === null
          ? null
          : tx.special_group_id;
  if (effectiveGroup && !effectiveSpecial) {
    return res.status(400).json({ error: 'Only special expenses can belong to a group' });
  }
  // Guard the RESULTING state, as the real route does since 2026-09-23 #2 — a type
  // change alone must not leave an income row under an expense category.
  if (categoryId !== undefined || type !== undefined) {
    const effectiveCat = catById(categoryId !== undefined ? categoryId : tx.category_id);
    if (!effectiveCat) return res.status(404).json({ error: 'Category not found' });
    if (effectiveCat.type !== effectiveType) {
      return res.status(400).json({ error: 'Category type does not match transaction type' });
    }
  }
  if (categoryId !== undefined) tx.category_id = categoryId;
  if (amount !== undefined) tx.amount = amount;
  // Phase 12b — mirrors routes/transactions.js. Applied AFTER `amount` so the
  // derived figure wins over anything the client sent, same as the real route.
  if (foreign === null) {
    tx.original_amount = null;
    tx.original_currency = null;
    tx.fx_rate = null;
  } else if (foreign) {
    const oc = String(foreign.originalCurrency).toUpperCase();
    if (oc === stats.currency) {
      tx.amount = convertToBase({ originalAmount: foreign.originalAmount, fxRate: 1, baseCurrency: stats.currency });
      tx.original_amount = null;
      tx.original_currency = null;
      tx.fx_rate = null;
    } else {
      const converted = convertToBase({ originalAmount: foreign.originalAmount, fxRate: foreign.fxRate, baseCurrency: stats.currency });
      if (converted <= 0) {
        return res.status(400).json({ error: 'That converts to zero in your currency — check the amount and rate' });
      }
      tx.amount = converted;
      tx.original_amount = foreign.originalAmount;
      tx.original_currency = oc;
      tx.fx_rate = foreign.fxRate;
    }
  }
  if (type !== undefined && type !== tx.type) tx.recurrence_id = null; // as the real route (Phase 17)
  if (type !== undefined) tx.type = type;
  if (description !== undefined) tx.description = description || null;
  if (date !== undefined) tx.date = date;
  if (isSpecial !== undefined) tx.is_special = !!isSpecial;
  if (specialGroupId !== undefined) tx.special_group_id = specialGroupId;
  if (isSpecial === false) tx.special_group_id = null;
  Object.assign(tx, tripWrite.fields);
  res.json({ transaction: tx });
});

app.delete('/api/transactions/:id', (req, res) => {
  transactions = transactions.filter((t) => t.id !== req.params.id);
  res.status(204).end();
});

// Phase 10 B1 — special-expense groups.
let specialGroups = [];

// Phase 18 — trips. Stored decoded, as the routes see them after decodeRows.
let trips = [];
let tripStops = [];
let tripCategoryBudgets = [];

/** routes/transactions.js resolveTripWrite, over the in-memory rows. */
function mockTripWrite(existing, args) {
  // The route's Zod schema refuses these before anything else looks at them.
  for (const id of [args.tripId, args.tripStopId]) {
    if (id && !MOCK_UUID_RE.test(id)) return { status: 400, error: 'Invalid transaction' };
  }
  const resultingTrip = args.tripId !== undefined ? args.tripId : existing?.trip_id ?? null;
  return deriveTripWrite({
    ...args,
    existing,
    oldTrip: trips.find((t) => t.id === existing?.trip_id) ?? null,
    newTrip: trips.find((t) => t.id === args.tripId) ?? null,
    stops: tripStops.filter((s) => s.trip_id === resultingTrip),
  });
}

function seedTrips() {
  const now = new Date().toISOString();
  const italy = {
    id: randomUUID(), name: 'Italy', start_date: daysAgoISO(2), end_date: daysAgoISO(-5),
    total_budget: 1200, keep_out_of_monthly: true, city_category_budgets: true, source_group_id: null,
    archived_at: null, created_at: now,
  };
  const rome = {
    id: randomUUID(), trip_id: italy.id, name: 'Rome', start_date: daysAgoISO(2), end_date: daysAgoISO(-1),
    budget: 500, currency: 'EUR', created_at: now,
  };
  const naples = {
    id: randomUUID(), trip_id: italy.id, name: 'Naples', start_date: daysAgoISO(-2), end_date: daysAgoISO(-5),
    budget: null, currency: null, created_at: now,
  };
  trips.push(italy);
  tripStops.push(rome, naples);
  for (const [name, amount_limit, stop] of [['Food', 200, null], ['Shopping', 150, null], ['Food', 120, rome], ['Shopping', 60, naples]]) {
    tripCategoryBudgets.push({
      id: randomUUID(), trip_id: italy.id, stop_id: stop?.id ?? null, category_id: cat(name).id, amount_limit, created_at: now,
    });
  }

  const onTrip = (categoryName, amount, description, dAgo, extra = {}) => {
    seedTx(categoryName, amount, description, dAgo);
    Object.assign(transactions.at(-1), { trip_id: italy.id, is_special: true, ...extra });
  };
  onTrip('Transport', 186.4, 'Flights to Rome', 30); // pre-trip: lands under No city
  onTrip('Food', 38.5, 'Trattoria da Enzo', 2, { original_amount: 45, original_currency: 'EUR', fx_rate: 0.85565 });
  onTrip('Entertainment', 21.4, 'Colosseum tickets', 1);
  onTrip('Shopping', 64, 'Leather belt', 0, { trip_stop_id: naples.id }); // bought in Rome, filed under Naples by hand

  // A group to convert with "Start from a special group".
  const lisbon = { id: randomUUID(), name: 'Lisbon weekend', archived_at: null, created_at: now };
  specialGroups.push(lisbon);
  for (const [categoryName, amount, description, dAgo] of [
    ['Transport', 74, 'Lisbon flights', 75],
    ['Food', 42.5, 'Time Out Market', 60],
    ['Entertainment', 18, 'Tram 28', 59],
  ]) {
    seedTx(categoryName, amount, description, dAgo, 'expense', true);
    transactions.at(-1).special_group_id = lisbon.id;
  }

  // Saving a keep-out trip turns this on (routes/trips.js), and every row carries the columns.
  stats.special_expenses_enabled = true;
  for (const t of transactions) {
    t.trip_id ??= null;
    t.trip_stop_id ??= null;
  }
}
seedTrips();

app.get('/api/special-groups', (_req, res) => {
  const byGroup = new Map();
  for (const t of transactions) {
    if (t.type !== 'expense' || !t.is_special || !t.special_group_id) continue;
    const g = byGroup.get(t.special_group_id) ?? { total: 0, count: 0, dates: [] };
    g.total += Number(t.amount);
    g.count += 1;
    g.dates.push(t.date);
    byGroup.set(t.special_group_id, g);
  }
  res.json({
    groups: specialGroups.map((g) => {
      const agg = byGroup.get(g.id);
      const dates = agg ? [...agg.dates].sort() : [];
      return {
        id: g.id,
        name: g.name,
        archivedAt: g.archived_at,
        total: round2(agg?.total ?? 0),
        count: agg?.count ?? 0,
        firstDate: dates[0] ?? null,
        lastDate: dates.at(-1) ?? null,
        dates,
      };
    }),
  });
});

app.post('/api/special-groups', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name || name.length > 60) {
    return res.status(400).json({ error: 'Invalid group', details: { fieldErrors: { name: ['1-60 characters.'] } } });
  }
  const g = { id: randomUUID(), name, archived_at: null, created_at: new Date().toISOString() };
  specialGroups.unshift(g);
  res.status(201).json({
    group: { id: g.id, name: g.name, archivedAt: null, total: 0, count: 0, firstDate: null, lastDate: null, dates: [] },
  });
});

app.patch('/api/special-groups/:id', (req, res) => {
  const g = specialGroups.find((x) => x.id === req.params.id);
  if (!g) return res.status(404).json({ error: 'Group not found' });
  if (req.body?.name !== undefined) g.name = String(req.body.name).trim();
  if (req.body?.archived !== undefined) g.archived_at = req.body.archived ? new Date().toISOString() : null;
  res.json({ group: { id: g.id, name: g.name, archivedAt: g.archived_at } });
});

app.delete('/api/special-groups/:id', (req, res) => {
  const before = specialGroups.length;
  specialGroups = specialGroups.filter((x) => x.id !== req.params.id);
  if (specialGroups.length === before) return res.status(404).json({ error: 'Group not found' });
  // `on delete set null` — the spending survives, just ungrouped.
  for (const t of transactions) if (t.special_group_id === req.params.id) t.special_group_id = null;
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Trips — mirrors routes/trips.js, on the same schemas, rules and figures.
// ---------------------------------------------------------------------------

// As routes/trips.js: a real UUID, not 36 of anything.
const MOCK_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const mockStopsOf = (tripId) => tripStops
  .filter((s) => s.trip_id === tripId)
  .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at));
const mockBudgetsOf = (tripId) => tripCategoryBudgets.filter((b) => b.trip_id === tripId);
const mockTxsOf = (tripId) => transactions
  .filter((t) => t.trip_id === tripId && t.type === 'expense')
  .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

function mockPresentTrip(trip) {
  const stops = mockStopsOf(trip.id);
  const budgets = mockBudgetsOf(trip.id);
  const today = todayUTC();
  return presentTrip(trip, stops, budgets, summariseTrip(trip, stops, budgets, mockTxsOf(trip.id), today), today);
}

function mockTurnOnSpecial(keepOut) {
  if (!keepOut || stats.special_expenses_enabled) return false;
  stats.special_expenses_enabled = true;
  return true;
}

/** New stops (each with its own city lines, as routes/trips.js insertStop) and budget lines. */
function mockInsertChildren(tripId, newStops, budgetRows) {
  const now = new Date().toISOString();
  const lines = [...budgetRows];
  for (const stop of newStops) {
    const id = randomUUID();
    tripStops.push({ id, trip_id: tripId, created_at: now, ...stopRow(stop) });
    lines.push(...cityLinesFor(stop, id));
  }
  for (const row of lines) {
    tripCategoryBudgets.push({ id: randomUUID(), trip_id: tripId, stop_id: null, created_at: now, ...row });
  }
}

function mockCreateTrip(body, sourceGroupId = null) {
  const refused = checkTripPlan({ ...body, baseCurrency: stats.currency })
    ?? checkTripCategories(allCategoryLines(body), categories);
  if (refused) return { refused };
  const specialEnabledNow = mockTurnOnSpecial(body.keepOutOfMonthly);
  const trip = {
    id: randomUUID(),
    name: body.name,
    start_date: body.startDate,
    end_date: body.endDate,
    total_budget: body.totalBudget ?? null,
    keep_out_of_monthly: body.keepOutOfMonthly,
    city_category_budgets: body.cityCategoryBudgets,
    source_group_id: sourceGroupId,
    archived_at: null,
    created_at: new Date().toISOString(),
  };
  trips.push(trip);
  mockInsertChildren(
    trip.id,
    body.stops,
    body.categoryBudgets.map((b) => ({ category_id: b.categoryId, amount_limit: b.amount })),
  );
  return { trip, specialEnabledNow };
}

app.get('/api/trips', (_req, res) => {
  const list = [...trips].sort(
    (a, b) => b.start_date.localeCompare(a.start_date) || a.created_at.localeCompare(b.created_at),
  );
  res.json({ trips: list.map(mockPresentTrip) });
});

app.post('/api/trips/from-group', (req, res) => {
  const parsed = fromGroupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid trip', details: parsed.error.flatten() });
  const { groupId, trip: body } = parsed.data;
  const group = specialGroups.find((g) => g.id === groupId);
  if (!group) return res.status(404).json({ error: 'Group not found' });
  const made = mockCreateTrip(body, groupId);
  if (made.refused) return res.status(made.refused.status).json({ error: made.refused.error });
  let moved = 0;
  for (const t of transactions) {
    if (t.special_group_id !== groupId || t.type !== 'expense' || t.recurrence_id) continue;
    t.trip_id = made.trip.id;
    t.special_group_id = null;
    t.is_special = body.keepOutOfMonthly;
    moved += 1;
  }
  group.archived_at = new Date().toISOString();
  res.status(201).json({
    trip: mockPresentTrip(made.trip),
    moved,
    groupArchived: true,
    specialEnabledNow: made.specialEnabledNow,
  });
});

app.post('/api/trips', (req, res) => {
  const parsed = tripCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid trip', details: parsed.error.flatten() });
  const made = mockCreateTrip(parsed.data);
  if (made.refused) return res.status(made.refused.status).json({ error: made.refused.error });
  res.status(201).json({ trip: mockPresentTrip(made.trip), specialEnabledNow: made.specialEnabledNow });
});

const mockTripFrom = (req) => (MOCK_UUID_RE.test(req.params.id) ? trips.find((t) => t.id === req.params.id) : null);

app.get('/api/trips/:id', (req, res) => {
  const trip = mockTripFrom(req);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  const stops = mockStopsOf(trip.id);
  const budgets = mockBudgetsOf(trip.id);
  const txs = mockTxsOf(trip.id);
  const today = todayUTC();
  const summary = summariseTrip(trip, stops, budgets, txs, today);
  const group = specialGroups.find((g) => g.id === trip.source_group_id);
  res.json({
    trip: presentTrip(trip, stops, budgets, summary, today),
    summary,
    sourceGroup: group ? { id: group.id, name: group.name } : null,
    transactions: txs,
  });
});

app.patch('/api/trips/:id', (req, res) => {
  if (!MOCK_UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'Trip not found' });
  const parsed = tripPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid update', details: parsed.error.flatten() });
  const body = parsed.data;
  const trip = mockTripFrom(req);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });

  const existingStops = mockStopsOf(trip.id);
  const existingBudgets = mockBudgetsOf(trip.id);
  const desiredStops = body.stops ?? existingStops.map((s) => ({
    name: s.name, startDate: s.start_date, endDate: s.end_date,
  }));
  const refused = checkTripPlan({
    startDate: body.startDate ?? trip.start_date,
    endDate: body.endDate ?? trip.end_date,
    stops: desiredStops,
    categoryBudgets: body.categoryBudgets ?? [],
    baseCurrency: body.stops ? stats.currency : null,
  }) ?? checkTripCategories(allCategoryLines(body), categories);
  if (refused) return res.status(refused.status).json({ error: refused.error });

  const stopDiff = body.stops ? diffStops(existingStops, body.stops) : null;
  if (stopDiff?.error) return res.status(stopDiff.status).json({ error: stopDiff.error });
  const budgetDiff = body.categoryBudgets ? diffCategoryBudgets(existingBudgets, body.categoryBudgets) : null;
  const cityDiff = body.stops ? diffCityBudgets(existingBudgets, body.stops) : null;

  const specialEnabledNow = mockTurnOnSpecial(body.keepOutOfMonthly ?? trip.keep_out_of_monthly);

  if (stopDiff) {
    tripCategoryBudgets = tripCategoryBudgets.filter((b) => !stopDiff.removedIds.includes(b.stop_id));
    for (const t of transactions) {
      if (t.trip_id === trip.id && stopDiff.removedIds.includes(t.trip_stop_id)) t.trip_stop_id = null;
    }
    tripStops = tripStops.filter((s) => !stopDiff.removedIds.includes(s.id));
    for (const { id, row } of stopDiff.toUpdate) Object.assign(tripStops.find((s) => s.id === id), row);
  }
  if (budgetDiff) {
    tripCategoryBudgets = tripCategoryBudgets.filter(
      (b) => b.trip_id !== trip.id || b.stop_id != null || !budgetDiff.removedCategoryIds.includes(b.category_id),
    );
    for (const { id, amount_limit } of budgetDiff.toUpdate) {
      tripCategoryBudgets.find((b) => b.id === id).amount_limit = amount_limit;
    }
  }
  if (cityDiff) {
    tripCategoryBudgets = tripCategoryBudgets.filter((b) => !cityDiff.removedIds.includes(b.id));
    for (const { id, amount_limit } of cityDiff.toUpdate) {
      tripCategoryBudgets.find((b) => b.id === id).amount_limit = amount_limit;
    }
  }
  mockInsertChildren(
    trip.id,
    (body.stops ?? []).filter((s) => !s.id),
    [...(budgetDiff?.toInsert ?? []), ...(cityDiff?.toInsert ?? [])],
  );

  if (body.keepOutOfMonthly !== undefined && body.keepOutOfMonthly !== trip.keep_out_of_monthly) {
    for (const t of mockTxsOf(trip.id)) t.is_special = body.keepOutOfMonthly;
  }
  if (body.startDate !== undefined) trip.start_date = body.startDate;
  if (body.endDate !== undefined) trip.end_date = body.endDate;
  if (body.keepOutOfMonthly !== undefined) trip.keep_out_of_monthly = body.keepOutOfMonthly;
  if (body.cityCategoryBudgets !== undefined) trip.city_category_budgets = body.cityCategoryBudgets;
  if (body.archived !== undefined) trip.archived_at = body.archived ? new Date().toISOString() : null;
  if (body.name !== undefined) trip.name = body.name;
  if (body.totalBudget !== undefined) trip.total_budget = body.totalBudget;
  res.json({ trip: mockPresentTrip(trip), specialEnabledNow });
});

app.delete('/api/trips/:id', (req, res) => {
  const mode = req.query.expenses;
  if (!MOCK_UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'Trip not found' });
  if (!DELETE_MODES.includes(mode)) return res.status(400).json({ error: 'Say what should happen to its expenses' });
  const trip = mockTripFrom(req);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  const group = specialGroups.find((g) => g.id === trip.source_group_id);
  if (mode === 'restore' && !group) {
    return res.status(409).json({ error: 'The group this trip came from no longer exists' });
  }
  for (const t of transactions) {
    if (t.trip_id !== trip.id) continue;
    t.trip_id = null;
    t.trip_stop_id = null;
    if (mode === 'count') t.is_special = false;
    if (mode === 'restore') {
      t.special_group_id = group.id;
      t.is_special = true;
    }
  }
  if (mode === 'restore') group.archived_at = null;
  trips = trips.filter((t) => t.id !== trip.id);
  tripStops = tripStops.filter((s) => s.trip_id !== trip.id);
  tripCategoryBudgets = tripCategoryBudgets.filter((b) => b.trip_id !== trip.id);
  res.status(204).end();
});

app.get('/api/trips/:id/untagged', (req, res) => {
  const trip = mockTripFrom(req);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  const from = untaggedWindowStart(trip);
  const rows = transactions.filter((t) => (
    t.type === 'expense' && !t.trip_id && !t.special_group_id && !t.recurrence_id
    && t.date >= from && t.date <= trip.end_date
  ));
  const { during, before } = splitUntagged(rows, trip, req.query.q);
  const present = (list) => list.map((r) => ({
    id: r.id,
    amount: Number(r.amount),
    date: r.date,
    description: r.description ?? null,
    category_id: r.category_id,
    original_amount: r.original_amount ?? null,
    original_currency: r.original_currency ?? null,
  }));
  res.json({ during: present(during), before: present(before) });
});

app.post('/api/trips/:id/transactions', (req, res) => {
  if (!MOCK_UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'Trip not found' });
  const parsed = bulkAddSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid selection', details: parsed.error.flatten() });
  const trip = mockTripFrom(req);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  let added = 0;
  for (const t of transactions) {
    if (!parsed.data.transactionIds.includes(t.id)) continue;
    if (t.type !== 'expense' || t.trip_id || t.special_group_id || t.recurrence_id) continue;
    t.trip_id = trip.id;
    if (trip.keep_out_of_monthly) t.is_special = true;
    added += 1;
  }
  res.json({ added });
});

app.get('/api/dashboard', (_req, res) => {
  const { firstISO, nextFirstISO } = monthBoundsForUser();
  const monthTx = transactions.filter((t) => t.date >= firstISO && t.date < nextFirstISO);
  const specialEnabled = !!stats.special_expenses_enabled;

  // Hero totals stay honest cash-flow — every transaction counts.
  let income = 0;
  let expenses = 0;
  for (const t of monthTx) {
    const amt = Number(t.amount);
    if (t.type === 'income') income += amt;
    else expenses += amt;
  }

  // By-category breakdown excludes special expenses while the pref is on.
  const categoryTotals = new Map();
  let countableExpenses = 0;
  for (const t of monthTx) {
    if (t.type !== 'expense') continue;
    if (specialEnabled && t.is_special) continue;
    categoryTotals.set(t.category_id, (categoryTotals.get(t.category_id) ?? 0) + Number(t.amount));
    countableExpenses += Number(t.amount);
  }

  const specialThisMonth = specialEnabled
    ? monthTx.reduce((sum, t) => (t.is_special && t.type !== 'income' ? sum + Number(t.amount) : sum), 0)
    : 0;

  const categoryBreakdown = [...categoryTotals.entries()]
    .map(([categoryId, total]) => {
      const c = catById(categoryId);
      if (!c) return null;
      return {
        categoryId,
        name: c.name,
        icon: c.icon,
        color: c.color,
        total: round2(total),
        percentOfExpenses: countableExpenses > 0 ? total / countableExpenses : 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.total - a.total);

  const budgetAlerts = budgets
    .filter((b) => b.period === 'monthly')
    .map((b) => {
      const spent = categoryTotals.get(b.category_id) ?? 0;
      const limit = Number(b.amount_limit);
      const percent = limit > 0 ? spent / limit : 0;
      const c = catById(b.category_id);
      if (percent < 0.75 || !c) return null;
      return {
        budgetId: b.id,
        categoryId: b.category_id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        limit,
        spent: round2(spent),
        percent,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.percent - a.percent);

  const recent = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .slice(0, 5)
    .map((t) => ({
      id: t.id,
      amount: Number(t.amount),
      type: t.type,
      description: t.description,
      date: t.date,
      original_amount: t.original_amount ?? null,
      original_currency: t.original_currency ?? null,
      fx_rate: t.fx_rate ?? null,
      category: catShape(catById(t.category_id)),
    }));

  res.json({
    month: {
      firstDay: firstISO,
      income: round2(income),
      expenses: round2(expenses),
      balance: round2(income - expenses),
      transactionCount: monthTx.length,
      specialThisMonth: round2(specialThisMonth),
      specialOnTripsThisMonth: round2(sumSpecialOnTrips(monthTx, specialEnabled)),
    },
    categoryBreakdown,
    budgetAlerts,
    recentTransactions: recent,
    stats: statsShape(),
    preferences: prefsShape(),
  });
});

app.get('/api/budgets', (_req, res) => {
  const { firstISO, nextFirstISO } = monthBoundsForUser();
  const specialEnabled = !!stats.special_expenses_enabled;
  const spendByCat = new Map();
  for (const t of transactions) {
    if (t.type !== 'expense' || t.date < firstISO || t.date >= nextFirstISO) continue;
    if (specialEnabled && t.is_special) continue;
    spendByCat.set(t.category_id, (spendByCat.get(t.category_id) ?? 0) + Number(t.amount));
  }
  // Task 10 A5 — the overall monthly budget card.
  const overallLimit = stats.monthly_limit === null ? null : Number(stats.monthly_limit);
  const totalSpend = [...spendByCat.values()].reduce((s, v) => s + v, 0);
  res.json({
    budgets: budgets.map((b) => {
      const spent = spendByCat.get(b.category_id) ?? 0;
      const limit = Number(b.amount_limit);
      // Mirrors routes/budgets.js: `spent` is a month, so a weekly limit is
      // scaled to the same window before dividing.
      const effectiveLimit = monthlyEquivalentLimit(limit, b.period, monthBoundsForUser().ym);
      return {
        id: b.id,
        period: b.period,
        limit,
        effectiveLimit,
        spent: round2(spent),
        percent: effectiveLimit > 0 ? spent / effectiveLimit : 0,
        category: catShape(catById(b.category_id)),
      };
    }),
    overall: {
      limit: overallLimit,
      spent: round2(totalSpend),
      percent: overallLimit && overallLimit > 0 ? totalSpend / overallLimit : 0,
    },
  });
});

app.post('/api/budgets', (req, res) => {
  const { categoryId, amountLimit, period = 'monthly' } = req.body ?? {};
  if (budgets.some((b) => b.category_id === categoryId && b.period === period)) {
    return res.status(409).json({ error: 'Budget already exists for this category' });
  }
  const b = {
    id: randomUUID(),
    category_id: categoryId,
    amount_limit: amountLimit,
    period,
    created_at: new Date().toISOString(),
  };
  budgets.push(b);
  res.status(201).json({
    budget: { id: b.id, period, limit: amountLimit, spent: 0, percent: 0, category: catShape(catById(categoryId)) },
  });
});

app.patch('/api/budgets/:id', (req, res) => {
  const b = budgets.find((x) => x.id === req.params.id);
  if (!b) return res.status(404).json({ error: 'Budget not found' });
  if (req.body?.amountLimit !== undefined) b.amount_limit = req.body.amountLimit;
  if (req.body?.period !== undefined) b.period = req.body.period;
  res.json({ budget: { id: b.id, period: b.period, limit: Number(b.amount_limit), category: catShape(catById(b.category_id)) } });
});

app.delete('/api/budgets/:id', (req, res) => {
  budgets = budgets.filter((b) => b.id !== req.params.id);
  res.status(204).end();
});

app.get('/api/analytics', (req, res) => {
  const months = Math.min(Math.max(parseInt(req.query.months, 10) || 6, 1), 24);
  const specialEnabled = !!stats.special_expenses_enabled;
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const ymKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

  const series = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    series.push({
      ym: ymKey(d),
      label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      income: 0,
      expenses: 0,
      net: 0,
      special: 0,
    });
  }
  const byYm = new Map(series.map((s) => [s.ym, s]));
  const thisYm = ymKey(now);
  const lastYm = ymKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
  const catTotals = new Map();
  const catSpecial = new Map();

  for (const t of transactions) {
    const ym = t.date.slice(0, 7);
    const bucket = byYm.get(ym);
    if (!bucket) continue;
    const amt = Number(t.amount);
    if (t.type === 'income') bucket.income += amt;
    else bucket.expenses += amt;
    if (t.is_special && specialEnabled && t.type !== 'income') bucket.special += amt;
    if (ym === thisYm && t.type === 'expense') {
      catTotals.set(t.category_id, (catTotals.get(t.category_id) ?? 0) + amt);
      if (t.is_special && specialEnabled) {
        catSpecial.set(t.category_id, (catSpecial.get(t.category_id) ?? 0) + amt);
      }
    }
  }
  for (const s of series) {
    s.income = round2(s.income);
    s.expenses = round2(s.expenses);
    s.net = round2(s.income - s.expenses);
    s.special = round2(s.special);
  }
  const topFive = (totals) =>
    [...totals.entries()]
      .map(([categoryId, total]) => {
        const c = catById(categoryId);
        return { categoryId, name: c?.name ?? 'Unknown', icon: c?.icon ?? null, color: c?.color ?? null, total: round2(total) };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  const topCategories = topFive(catTotals);
  const catTotalsExclSpecial = new Map();
  for (const [categoryId, total] of catTotals) {
    const rest = total - (catSpecial.get(categoryId) ?? 0);
    if (round2(rest) > 0) catTotalsExclSpecial.set(categoryId, rest);
  }
  const topCategoriesExclSpecial = topFive(catTotalsExclSpecial);

  const thisMonth = byYm.get(thisYm)?.expenses ?? 0;
  const lastMonth = byYm.get(lastYm)?.expenses ?? 0;
  const thisMonthSpecial = byYm.get(thisYm)?.special ?? 0;
  const lastMonthSpecial = byYm.get(lastYm)?.special ?? 0;
  // 1 decimal place, matching routes/analytics.js exactly. The mock used to
  // round the change to 2dp while the real route used 1dp, so dev showed
  // +12.57% where production showed +12.6% for the same data.
  const pctChange = (now, prev) =>
    prev > 0 ? Number((((now - prev) / prev) * 100).toFixed(1)) : null;

  // Mirrors routes/analytics.js exactly, reusing the same pure lib.
  const windows = [3, 6, 12]
    .map((n) => buildRunningAverage({ series, months: n, currentYm: thisYm }))
    .filter(Boolean);
  const average = windows.length
    ? {
        windows,
        thisMonthSoFar: thisMonth,
        thisMonthSpecial: byYm.get(thisYm)?.special ?? 0,
      }
    : null;

  res.json({
    series,
    average,
    topCategories,
    topCategoriesExclSpecial,
    mom: {
      thisMonth,
      lastMonth,
      deltaPct: pctChange(thisMonth, lastMonth),
      thisMonthSpecial,
      lastMonthSpecial,
      deltaPctExclSpecial: pctChange(
        round2(thisMonth - thisMonthSpecial),
        round2(lastMonth - lastMonthSpecial),
      ),
    },
  });
});

// Phase 12 — mirrors routes/fx.js. Offline-friendly: a small fixed table rather
// than a live ECB call, so the mock never depends on the network. Unlisted pairs
// return rate: null, which is what the real route does for a pair it cannot price
// (e.g. SEK here), and exercises the client's "type the rate yourself" path.
const MOCK_RATES = { 'EUR->GBP': 0.85565, 'USD->GBP': 0.7912, 'CHF->GBP': 0.9134, 'JPY->GBP': 0.00512, 'VND->GBP': 0.0000295557 };
// Mock only: lets a click-through force "rate unavailable" part-way through an entry,
// which is the Phase 12 bug class Quick Add's trip mode must not reopen.
let mockFxUnavailable = false;
app.post('/api/__mock/fx-unavailable', (req, res) => {
  mockFxUnavailable = !!req.body?.on;
  res.json({ on: mockFxUnavailable });
});

app.get('/api/fx', (req, res) => {
  const from = String(req.query.from ?? '').toUpperCase();
  const to = String(req.query.to ?? '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
    return res.status(400).json({ error: 'Invalid currency pair' });
  }
  if (from === to) return res.json({ rate: 1, date: todayUTC(), source: 'identity', from, to });
  if (mockFxUnavailable) return res.json({ rate: null, reason: 'mock-unavailable', from, to });
  const rate = MOCK_RATES[`${from}->${to}`];
  if (!rate) return res.json({ rate: null, reason: 'unsupported-pair', from, to });
  // Phase 22: VND pairs come from the backup source in the real route, and say so.
  const source = from === 'VND' || to === 'VND' ? 'ExchangeRate-API' : 'mock';
  res.json({ rate, date: todayUTC(), source, from, to });
});

app.get('/api/goals', (_req, res) => {
  res.json({
    goals: goals.map((g) => ({
      id: g.id,
      name: g.name,
      emoji: g.emoji,
      targetAmount: Number(g.target_amount),
      currentAmount: Number(g.current_amount),
      targetDate: g.target_date,
      percent: g.target_amount > 0 ? Math.min(g.current_amount / g.target_amount, 1) : 0,
      completed: g.current_amount >= g.target_amount,
      createdAt: g.created_at,
    })),
  });
});

app.post('/api/goals', (req, res) => {
  const { name, emoji, targetAmount, targetDate } = req.body ?? {};
  if (emoji != null && emoji !== '' && !isSingleEmoji(emoji)) {
    return res.status(400).json({ error: 'Invalid goal', details: { fieldErrors: { emoji: ['Pick a single emoji.'] } } });
  }
  const g = {
    id: randomUUID(),
    name,
    emoji: emoji || null,
    target_amount: targetAmount,
    current_amount: 0,
    target_date: targetDate || null,
    created_at: new Date().toISOString(),
  };
  goals.push(g);
  res.status(201).json({
    goal: { id: g.id, name, emoji: g.emoji, targetAmount, currentAmount: 0, targetDate: g.target_date, percent: 0, completed: false, createdAt: g.created_at },
  });
});

app.patch('/api/goals/:id', (req, res) => {
  const g = goals.find((x) => x.id === req.params.id);
  if (!g) return res.status(404).json({ error: 'Goal not found' });
  if (req.body?.emoji != null && req.body.emoji !== '' && !isSingleEmoji(req.body.emoji)) {
    return res.status(400).json({ error: 'Invalid update', details: { fieldErrors: { emoji: ['Pick a single emoji.'] } } });
  }
  if (req.body?.name !== undefined) g.name = req.body.name;
  if (req.body?.emoji !== undefined) g.emoji = req.body.emoji || null;
  if (req.body?.targetAmount !== undefined) g.target_amount = req.body.targetAmount;
  if (req.body?.targetDate !== undefined) g.target_date = req.body.targetDate || null;
  res.json({
    goal: {
      id: g.id, name: g.name, emoji: g.emoji,
      targetAmount: Number(g.target_amount), currentAmount: Number(g.current_amount),
      targetDate: g.target_date,
      percent: g.target_amount > 0 ? Math.min(g.current_amount / g.target_amount, 1) : 0,
      completed: g.current_amount >= g.target_amount,
      createdAt: g.created_at,
    },
  });
});

app.delete('/api/goals/:id', (req, res) => {
  goals = goals.filter((g) => g.id !== req.params.id);
  res.status(204).end();
});

app.post('/api/goals/:id/contributions', (req, res) => {
  const g = goals.find((x) => x.id === req.params.id);
  if (!g) return res.status(404).json({ error: 'Goal not found' });
  const amount = Number(req.body?.amount ?? 0);
  const before = g.target_amount > 0 ? g.current_amount / g.target_amount : 0;
  g.current_amount = Number(g.current_amount) + amount;
  const after = g.target_amount > 0 ? g.current_amount / g.target_amount : 0;
  contributions.push({ id: randomUUID(), goal_id: g.id, amount, note: req.body?.note || null, created_at: new Date().toISOString() });
  const crossed = [0.25, 0.5, 0.75, 1.0].filter((t) => before < t && after >= t);
  res.status(201).json({
    goal: {
      id: g.id, name: g.name, emoji: g.emoji,
      targetAmount: Number(g.target_amount), currentAmount: Number(g.current_amount),
      targetDate: g.target_date,
      percent: Math.min(after, 1), completed: after >= 1, createdAt: g.created_at,
    },
    milestone: crossed.at(-1) ?? null,
    justCompleted: before < 1 && after >= 1,
  });
});

app.get('/api/wins', (_req, res) => {
  const fmt = (n) => `£${n.toFixed(2).replace(/\.00$/, '')}`;
  res.json({
    wins: [
      { type: 'under_budget', title: 'Under budget on Entertainment', body: `You're ${fmt(14)} under this week. Nice trim.`, at: new Date(Date.now() - 1 * 86_400_000).toISOString(), icon: '🎬' },
      { type: 'streak', title: '6-day streak', body: 'One more day to a shield.', at: new Date(Date.now() - 1 * 86_400_000).toISOString(), icon: '🔥' },
      { type: 'contribution', title: `${fmt(250)} to Japan trip`, body: '21% → 34%. The yen is trembling.', at: new Date(Date.now() - 6 * 86_400_000).toISOString(), icon: '🗾' },
      { type: 'under_budget', title: 'Under budget on Transport', body: `${fmt(22)} left in the tank this week.`, at: new Date(Date.now() - 8 * 86_400_000).toISOString(), icon: '🚗' },
    ],
  });
});

// ---------------------------------------------------------------------------
// Subscriptions — Phase 17. Every handler below mirrors routes/subscriptions.js,
// with the same guards and messages, and builds rows through the SAME shared
// lib/subscriptionRows.js + lib/subscriptionMatch.js the real route uses.
// ---------------------------------------------------------------------------
const MOCK_UUID = /^[0-9a-f-]{36}$/i;
const MOCK_MANUAL_KEY = /^manual:[0-9a-f-]{36}$/i;
const MOCK_INTERVALS = ['monthly', 'weekly', 'annual'];

/** What the real loadState() returns, from the in-memory arrays. */
function mockState() {
  const expenses = transactions.filter((t) => t.type === 'expense');
  const linkedById = new Map();
  for (const t of expenses) {
    if (!t.recurrence_id) continue;
    const arr = linkedById.get(t.recurrence_id) ?? [];
    arr.push(t);
    linkedById.set(t.recurrence_id, arr);
  }
  const protos = trackedPrototypes(recurrences, linkedById, (ts) => dayInZone(mockZone, new Date(ts)));
  const repeatProtos = repeatPrototypes(recurrences, linkedById);
  return { expenses, linkedById, protos, repeatProtos };
}

function mockSubRef(proto) {
  const r = recurrences.find((x) => x.id === proto.id);
  return {
    merchantKey: manualMerchantKey(proto.id),
    name: r?.description || null,
    amount: Number(proto.amount),
    cadence: proto.cadence,
    category: categoryShape(catById(proto.category_id)),
    cancelled: !proto.active,
  };
}

const mockCandidate = (t) => ({
  id: t.id, date: t.date, amount: Number(t.amount), description: t.description ?? null, tripId: t.trip_id ?? null,
});

app.get('/api/subscriptions', (_req, res) => {
  const { expenses, linkedById, protos } = mockState();
  const autoInput = expenses.filter((t) => !t.recurrence_id);
  const detected = suppressDetected(detectSubscriptions(autoInput), protos);
  const autoSubscriptions = detected.map((d) =>
    buildDetectedRow(d, subscriptionOverrides.get(d.merchantKey), d.categoryId ? catById(d.categoryId) : null));
  const manualSubscriptions = recurrences.map((r) =>
    buildManualRow(r, linkedById.get(r.id) ?? [], catById(r.category_id)));
  const subscriptions = [...autoSubscriptions, ...manualSubscriptions];
  res.json({ subscriptions, summary: summarise(subscriptions) });
});

app.get('/api/subscriptions/track/preview', (req, res) => {
  const q = req.query;
  if (!MOCK_UUID.test(q.transactionId ?? '')) return res.status(400).json({ error: 'Invalid preview request' });
  if (q.interval !== undefined && !MOCK_INTERVALS.includes(q.interval)) return res.status(400).json({ error: 'Invalid preview request' });
  const tx = transactions.find((t) => t.id === q.transactionId);
  if (!tx) return res.status(404).json({ error: 'Transaction not found' });
  if (tx.type !== 'expense') return res.status(400).json({ error: 'Only expenses can be subscriptions' });
  if (tx.recurrence_id) return res.status(409).json({ error: 'Already part of a subscription' });

  const expense = {
    id: tx.id, type: 'expense', recurrence_id: null,
    date: q.date ?? tx.date,
    description: q.description !== undefined ? (String(q.description).trim() || null) : tx.description,
    category_id: q.categoryId ?? tx.category_id,
    amount: q.amount !== undefined ? Number(q.amount) : Number(tx.amount),
  };
  const { expenses, protos, repeatProtos } = mockState();
  const found = bestPreviewMatch(expense, protos);
  const best = found && !repeatingBlocks(expense, found.proto, repeatProtos) ? found : null;
  const existing = best
    ? {
      ...mockSubRef(best.proto), kind: best.kind, strength: best.strength,
      canReactivate: !repeatingClash(best.proto, repeatProtos),
    }
    : null;
  const rep = repeatingFor(expense, repeatProtos);
  const repeating = rep ? mockSubRef(rep) : null;

  const autoInput = expenses.filter((t) => !t.recurrence_id);
  const det = suppressDetected(detectSubscriptions(autoInput), protos).find((d) =>
    (subscriptionOverrides.get(d.merchantKey)?.status ?? 'active') !== 'dismissed' && sameAsDetected(expense, d));
  const detected = det
    ? {
      merchantKey: det.merchantKey,
      name: subscriptionOverrides.get(det.merchantKey)?.display_name ?? det.name,
      amount: det.amount,
      cadence: det.cadence,
      category: categoryShape(det.categoryId ? catById(det.categoryId) : null),
    }
    : null;

  let likely = [];
  let maybe = [];
  if (q.interval) {
    const self = prototypeOf(
      { id: null, description: expense.description, category_id: expense.category_id, amount: expense.amount, interval: q.interval },
      [{ date: expense.date, amount: expense.amount, description: expense.description }],
    );
    const others = autoInput
      .filter((t) => t.id !== expense.id && looksLikeSameCharge(t, self) && !repeatingFor(t, repeatProtos))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    for (const t of others) {
      const exact = nameStrength(normaliseMerchant(t.description), self) === 'exact';
      if (exact && within(t.amount, expense.amount, 0.30) && cycleAligned(t.date, expense.date, q.interval)) likely.push(t);
      else maybe.push(t);
    }
    likely = likely.slice(0, 24);
    maybe = maybe.slice(0, Math.max(0, 24 - likely.length));
  }
  res.json({
    needsCategory: !expense.category_id,
    existing,
    repeating,
    detected,
    likely: likely.map(mockCandidate),
    maybe: maybe.map(mockCandidate),
  });
});

app.get('/api/subscriptions/track/recent', (req, res) => {
  const since = `${addMonths(todayUTC().slice(0, 7), -13)}-01`;
  const needle = String(req.query.q ?? '').trim().toLowerCase();
  const rows = transactions
    .filter((t) => t.type === 'expense' && !t.recurrence_id && t.date >= since)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .filter((t) => {
      if (!needle) return true;
      return (t.description ?? '').toLowerCase().includes(needle)
        || (catById(t.category_id)?.name ?? '').toLowerCase().includes(needle);
    })
    .slice(0, 200)
    .map((t) => ({ ...mockCandidate(t), categoryId: t.category_id ?? null }));
  res.json({ transactions: rows });
});

app.post('/api/subscriptions/track', (req, res) => {
  const { transactionId, interval, includeTransactionIds = [] } = req.body ?? {};
  if (!MOCK_UUID.test(transactionId ?? '') || !MOCK_INTERVALS.includes(interval)
    || !Array.isArray(includeTransactionIds) || includeTransactionIds.length > 100
    || includeTransactionIds.some((x) => !MOCK_UUID.test(String(x)))) {
    return res.status(400).json({ error: 'Invalid subscription' });
  }
  const tx = transactions.find((t) => t.id === transactionId);
  if (!tx) return res.status(404).json({ error: 'Transaction not found' });
  if (tx.type !== 'expense') return res.status(400).json({ error: 'Only expenses can be subscriptions' });
  if (!tx.category_id) return res.status(400).json({ error: 'Give this expense a category first' });
  if (tx.recurrence_id) return res.status(409).json({ error: 'Already part of a subscription' });
  const state = mockState();
  const rep = repeatingFor(tx, state.repeatProtos);
  if (rep) {
    return res.status(409).json({
      error: 'Trim already logs this automatically — manage it on Subscriptions',
      repeating: mockSubRef(rep),
    });
  }
  const includeOwned = includeTransactionIds
    .map((tid) => transactions.find((t) => t.id === tid && t.type === 'expense'))
    .map((t) => (t && !t.recurrence_id ? repeatingFor(t, state.repeatProtos) : null))
    .find(Boolean);
  if (includeOwned) {
    return res.status(409).json({
      error: 'One of the other charges is one Trim already logs automatically — leave it out',
      repeating: mockSubRef(includeOwned),
    });
  }
  const conflict = exactNoteConflict(tx, state.protos);
  if (conflict) {
    return res.status(409).json({
      error: 'You already track this subscription',
      existing: { ...mockSubRef(conflict.proto), kind: conflict.kind, strength: 'exact' },
    });
  }
  const id = randomUUID();
  recurrences.push({
    id, user_id: USER.id, category_id: tx.category_id, type: 'expense', amount: Number(tx.amount),
    description: tx.description || null, interval, next_run_at: null, last_run_at: null,
    cancelled_at: null, created_at: new Date().toISOString(), auto_log: false,
  });
  let linkedCount = 0;
  let leftTrip = 0;
  for (const tid of new Set([transactionId, ...includeTransactionIds])) {
    const t = transactions.find((x) => x.id === tid);
    if (t && t.type === 'expense' && !t.recurrence_id) {
      t.recurrence_id = id;
      t.is_recurring = false; // as the real route: a tracked charge is never "logged by a schedule"
      linkedCount += 1;
      // Phase 18: a subscription is home spending, as routes/subscriptions.js.
      if (t.trip_id) {
        if (trips.find((x) => x.id === t.trip_id)?.keep_out_of_monthly) t.is_special = false;
        t.trip_id = null;
        t.trip_stop_id = null;
        leftTrip += 1;
      }
    }
  }
  res.status(201).json({ subscription: { merchantKey: manualMerchantKey(id), linkedCount }, leftTrip, unstarFailed: 0 });
});

/** Resolve a manual key to a TRACKED recurrence, or send the same errors as the route. */
function mockTrackedFromKey(req, res) {
  const key = decodeURIComponent(req.params.merchantKey);
  if (!MOCK_MANUAL_KEY.test(key)) {
    res.status(400).json({ error: 'Only subscriptions you marked can be changed here' });
    return null;
  }
  const r = recurrences.find((x) => x.id === key.slice('manual:'.length));
  if (!r) {
    res.status(404).json({ error: 'Subscription not found' });
    return null;
  }
  if (!isTracked(r)) {
    res.status(400).json({ error: "Repeat-this schedules aren't changed by hand — cancel it instead" });
    return null;
  }
  return r;
}

app.post('/api/subscriptions/:merchantKey/attach', (req, res) => {
  const { transactionId, reactivate } = req.body ?? {};
  if (!MOCK_UUID.test(transactionId ?? '')) return res.status(400).json({ error: 'Invalid request' });
  const r = mockTrackedFromKey(req, res);
  if (!r) return;
  const t = transactions.find((x) => x.id === transactionId);
  const st = mockState();
  const proto = st.protos.find((p) => p.id === r.id);
  const blocker = t && proto ? repeatingBlocks(t, proto, st.repeatProtos) : null;
  if (blocker) {
    return res.status(409).json({
      error: "Trim already logs this automatically, so it can't be added to another subscription",
      repeating: mockSubRef(blocker),
    });
  }
  const clash = reactivate && r.cancelled_at && proto ? repeatingClash(proto, st.repeatProtos) : null;
  if (clash) {
    return res.status(409).json({
      error: 'Trim already logs this automatically with a Repeat-this schedule — cancel that first',
      repeating: mockSubRef(clash),
    });
  }
  if (!t || t.type !== 'expense' || t.recurrence_id) {
    return res.status(409).json({ error: "That expense can't be added — it may already be part of a subscription" });
  }
  t.recurrence_id = r.id;
  t.is_recurring = false;
  // Phase 18, as routes/subscriptions.js: off its trip, un-starred only if keep-out.
  const leftTrip = !!t.trip_id;
  const unstarred = !!trips.find((x) => x.id === t.trip_id)?.keep_out_of_monthly;
  if (leftTrip) {
    if (unstarred) t.is_special = false;
    t.trip_id = null;
    t.trip_stop_id = null;
  }
  if (reactivate && r.cancelled_at) r.cancelled_at = null; // only AFTER the link succeeded
  res.json({ ok: true, leftTrip, unstarred });
});

app.post('/api/subscriptions/:merchantKey/detach', (req, res) => {
  const { transactionId } = req.body ?? {};
  if (!MOCK_UUID.test(transactionId ?? '')) return res.status(400).json({ error: 'Invalid request' });
  const r = mockTrackedFromKey(req, res);
  if (!r) return;
  const t = transactions.find((x) => x.id === transactionId && x.recurrence_id === r.id);
  if (!t) return res.status(404).json({ error: "That expense isn't part of this subscription" });
  t.recurrence_id = null;
  res.json({ ok: true });
});

app.delete('/api/subscriptions/:merchantKey', (req, res) => {
  const r = mockTrackedFromKey(req, res);
  if (!r) return;
  for (const t of transactions) if (t.recurrence_id === r.id) t.recurrence_id = null;
  recurrences = recurrences.filter((x) => x.id !== r.id);
  res.status(204).end();
});

app.patch('/api/subscriptions/:merchantKey', (req, res) => {
  const merchantKey = decodeURIComponent(req.params.merchantKey);
  const validKey = /^[a-z0-9 ]{1,100}$/.test(merchantKey)
    || /^auto:(?:[a-f0-9-]{36}|none):\d+:(?:monthly|annual)$/.test(merchantKey)
    || MOCK_MANUAL_KEY.test(merchantKey);
  if (!validKey) return res.status(400).json({ error: 'Invalid merchant key' });
  const { status, amount, displayName } = req.body ?? {};
  if (status !== undefined && !['active', 'cancelled', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid update' });
  }

  if (merchantKey.startsWith('manual:')) {
    if (status === undefined && amount === undefined) return res.status(400).json({ error: 'Invalid update' });
    if (amount !== undefined && !(typeof amount === 'number' && amount > 0 && amount <= 1_000_000_000)) {
      return res.status(400).json({ error: 'Invalid update' });
    }
    const r = recurrences.find((x) => x.id === merchantKey.slice('manual:'.length));
    if (status === 'dismissed') {
      return res.status(400).json({ error: 'Manually-marked recurrences cannot be dismissed — cancel it instead.' });
    }
    if (!r) return res.status(404).json({ error: 'Recurrence not found' });
    if (amount !== undefined && isTracked(r)) {
      return res.status(400).json({ error: "A subscription you marked follows your latest charge — its amount can't be edited." });
    }
    // One note, one kind — as patchManualRecurrence.
    if (status === 'active' && r.cancelled_at) {
      const st = mockState();
      if (isTracked(r)) {
        const proto = st.protos.find((p) => p.id === r.id);
        const rep = proto ? repeatingClash(proto, st.repeatProtos) : null;
        if (rep) {
          return res.status(409).json({
            error: 'Trim already logs this automatically with a Repeat-this schedule — cancel that first',
            repeating: mockSubRef(rep),
          });
        }
      } else {
        const tracked = activeTrackedFor(r, st.protos);
        if (tracked) {
          return res.status(409).json({
            error: 'You already track this as a subscription you marked — cancel or remove that one first',
            existing: mockSubRef(tracked),
          });
        }
      }
    }
    if (status === 'cancelled') r.cancelled_at = new Date().toISOString();
    else if (status === 'active') r.cancelled_at = null;
    if (amount !== undefined) r.amount = amount;
    return res.json({
      recurrence: {
        merchantKey: manualMerchantKey(r.id),
        status: r.cancelled_at ? 'cancelled' : 'active',
        amount: Number(r.amount),
        cancelledAt: r.cancelled_at,
      },
    });
  }

  if (status === undefined && displayName === undefined) return res.status(400).json({ error: 'Invalid update' });
  let name = displayName;
  if (typeof name === 'string') {
    name = name.trim() || null;
    if (name && name.length > 40) return res.status(400).json({ error: 'Display name must be 40 characters or fewer.' });
  }
  const existing = subscriptionOverrides.get(merchantKey);
  const merged = {
    status: status ?? existing?.status ?? 'active',
    display_name: name !== undefined ? name : existing?.display_name ?? null,
    decided_at: new Date().toISOString(),
  };
  subscriptionOverrides.set(merchantKey, merged);
  res.json({
    override: {
      merchantKey,
      status: merged.status,
      displayName: merged.display_name,
      decidedAt: merged.decided_at,
    },
  });
});

// Task 6.12a — cron endpoint. Unlike every other mock route (any Bearer
// token passes, no real auth), this one deliberately mirrors production's
// CRON_SECRET-shaped gating: unset -> 503 fail-closed, missing/wrong -> 401,
// correct -> runs. That's the only way to prove the security contract (and
// the idempotency of a double-run) without real Supabase or the live app.
app.all('/api/cron/recurrences', (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ error: 'Cron endpoint not configured' });

  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  const bufA = Buffer.from(token || '');
  const bufB = Buffer.from(secret);
  const valid =
    scheme === 'Bearer' && token && bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
  if (!valid) return res.status(401).json({ error: 'Unauthorized' });

  const today = todayUTC();
  // dueRecurrences FAILS CLOSED: only auto_log === true with a real date can fire,
  // so tracked subscriptions (auto_log false) are never touched — as in production.
  const due = dueRecurrences(recurrences, today);
  let created = 0;
  const skipped = 0;
  let errors = 0;
  for (const r of due) {
    try {
      const anchorDay = Number(String(r.created_at).slice(8, 10));
      let next = nextRunDate(r.next_run_at, r.interval, anchorDay);
      while (next <= today) next = nextRunDate(next, r.interval, anchorDay);
      r.next_run_at = next;
      r.last_run_at = today;
      // Cron-created transactions award NO XP and do NOT extend the streak —
      // stats is intentionally untouched here (Alex's decision, 2026-07-18).
      transactions.push({
        id: randomUUID(),
        amount: r.amount,
        type: r.type,
        description: r.description,
        date: today,
        category_id: r.category_id,
        is_recurring: true,
        is_special: false,
        recurrence_id: r.id,
        trip_id: null,
        trip_stop_id: null,
        created_at: new Date().toISOString(),
      });
      created += 1;
    } catch (err) {
      errors += 1; // one bad row never stops the rest, as in lib/runRecurrences.js
      console.error('[mock cron] recurrence failed', { recurrenceId: r.id, message: err?.message });
    }
  }
  res.json({ created, skipped, errors });
});

app.get('/api/projections/month', (_req, res) => {
  const { firstISO, nextFirstISO } = monthBoundsForUser();
  const specialEnabled = !!stats.special_expenses_enabled;
  const now = new Date();
  const daysElapsed = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const monthTx = transactions.filter(
    (t) => t.type === 'expense' && t.date >= firstISO && t.date < nextFirstISO && !(specialEnabled && t.is_special),
  );
  const spendSoFar = monthTx.reduce((s, t) => s + Number(t.amount), 0);
  // Task 10 A4/A5 — mirror the real route: one shared resolver so pace measures
  // spend on the same basis as the limit, and monthly_limit is no longer gated
  // behind simple_mode.
  const paceSpendByCat = new Map();
  for (const t of monthTx) {
    paceSpendByCat.set(t.category_id, (paceSpendByCat.get(t.category_id) ?? 0) + Number(t.amount));
  }
  const resolved = resolveTotalBudget({
    monthlyLimit: stats.monthly_limit,
    monthlyBudgets: budgets.filter((b) => b.period === 'monthly'),
    spendByCat: paceSpendByCat,
  });
  const monthlyBudget = resolved.limit;
  const pace = buildPace({
    limit: resolved.limit,
    spent: resolved.spent,
    daysElapsed,
    daysInMonth,
  });
  if (daysElapsed < 3 || monthTx.length === 0) {
    return res.json({ ready: false, daysElapsed, daysInMonth, pace });
  }
  // Mirror the real route's outlier guard: one dominant charge (rent) counts
  // once instead of exploding the linear extrapolation.
  const largest = monthTx.length > 0 ? Math.max(...monthTx.map((t) => Number(t.amount))) : 0;
  const projectedSpend =
    spendSoFar > 0 && largest / spendSoFar > 0.4
      ? spendSoFar + ((spendSoFar - largest) / daysElapsed) * (daysInMonth - daysElapsed)
      : (spendSoFar / daysElapsed) * daysInMonth;
  res.json({
    ready: true,
    projectedSpend: round2(projectedSpend),
    monthlyBudget: monthlyBudget !== null ? round2(monthlyBudget) : null,
    delta: monthlyBudget !== null ? round2(monthlyBudget - projectedSpend) : null,
    spendSoFar: round2(spendSoFar),
    daysElapsed,
    daysInMonth,
    paceLabel: 'tracking calmly',
    pace,
  });
});

app.post('/api/affordability', (req, res) => {
  const { amount, categoryId, includeSpecial } = req.body ?? {};
  const { firstISO, nextFirstISO } = monthBoundsForUser();
  const specialEnabled = !!stats.special_expenses_enabled;
  const spendByCat = new Map();
  let totalSpent = 0;
  for (const t of transactions) {
    if (t.type !== 'expense' || t.date < firstISO || t.date >= nextFirstISO) continue;
    // Mirrors routes/affordability.js: only skip while the pref is on AND the
    // user is viewing the excl.-special total.
    if (specialEnabled && !includeSpecial && t.is_special) continue;
    const amt = Number(t.amount);
    spendByCat.set(t.category_id, (spendByCat.get(t.category_id) ?? 0) + amt);
    totalSpent += amt;
  }
  let categoryRemaining = null;
  let categoryLimit = 0;
  if (categoryId) {
    const budget = budgets.find((b) => b.category_id === categoryId && b.period === 'monthly');
    if (budget) {
      categoryLimit = Number(budget.amount_limit);
      categoryRemaining = round2(categoryLimit - (spendByCat.get(categoryId) ?? 0) - amount);
    }
  }
  // Task 10 A5 — same shared resolver as projections, so the two agree.
  const resolvedTotal = resolveTotalBudget({
    monthlyLimit: stats.monthly_limit,
    monthlyBudgets: budgets.filter((b) => b.period === 'monthly'),
    spendByCat,
  });
  const totalLimit = resolvedTotal.limit ?? 0;
  const totalRemaining =
    resolvedTotal.limit === null ? null : round2(resolvedTotal.limit - resolvedTotal.spent - amount);
  const totalSource = resolvedTotal.source;
  const open = goals.filter((g) => Number(g.current_amount) < Number(g.target_amount));
  let goal = null;
  let goalImpactDays = null;
  if (open.length > 0) {
    const picked = open.filter((g) => g.target_date).sort((a, b) => a.target_date.localeCompare(b.target_date))[0] ?? open[0];
    const contributed = contributions.reduce((s, c) => s + Number(c.amount), 0);
    if (contributed > 0) {
      goalImpactDays = Math.max(1, Math.round(amount / (contributed / 90)));
      goal = { id: picked.id, name: picked.name, emoji: picked.emoji };
    }
  }
  const signals = [];
  if (categoryRemaining !== null && categoryLimit > 0) signals.push({ remaining: categoryRemaining, limit: categoryLimit });
  if (totalRemaining !== null && totalLimit > 0) signals.push({ remaining: totalRemaining, limit: totalLimit });
  const verdict = signals.length === 0
    ? 'Comfortably yes'
    : signals.some((s) => s.remaining < 0)
      ? 'Would push you over'
      : signals.some((s) => s.remaining < s.limit * 0.15)
        ? 'Tight but yes'
        : 'Comfortably yes';
  res.json({ categoryRemaining, totalRemaining, totalSource, goalImpactDays, goal, verdict });
});

app.get('/api/ask/history', (_req, res) => {
  res.json({ messages: askMessages.slice(-50) });
});

app.delete('/api/ask/history', (_req, res) => {
  askMessages = [];
  res.status(204).end();
});

app.post('/api/ask', (req, res) => {
  const message = String(req.body?.message ?? '').slice(0, 2000);
  const userRow = { id: randomUUID(), role: 'user', content: message, created_at: new Date().toISOString() };
  askMessages.push(userRow);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.flushHeaders?.();
  const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);

  send({ type: 'user_message', message: userRow });

  const reply =
    "Great question! Looking at your last 90 days: you've spent about £312 on Groceries this month against a £260 budget — a touch over, mostly the big Saturday shops. Food (dining out) is comfortably inside budget with £41 left. If you want somewhere easy to trim, the £12.99 Netflix + £10.99 Spotify pair is £287.76 a year — worth a quick audit on the Subscriptions page. (Demo answer from the mock server.)";
  const words = reply.split(' ');
  let i = 0;
  const timer = setInterval(() => {
    if (i >= words.length) {
      clearInterval(timer);
      const assistantRow = { id: randomUUID(), role: 'assistant', content: reply, created_at: new Date().toISOString() };
      askMessages.push(assistantRow);
      send({ type: 'done', message: assistantRow, usage: { input_tokens: 0, output_tokens: 0 } });
      res.end();
      return;
    }
    send({ type: 'delta', text: (i === 0 ? '' : ' ') + words[i] });
    i += 1;
  }, 24);
  res.on('close', () => clearInterval(timer));
});

app.use((_req, res) => res.status(404).json({ error: 'Not found (mock)' }));

app.listen(PORT, () => {
  console.log(`[trim-mock] in-memory API on :${PORT} — data resets on restart`);
});
