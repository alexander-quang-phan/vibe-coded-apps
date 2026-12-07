# Trim — Features & Product Vision

> Features/product prompt captured here so every future session inherits the tone, UX contract, and gamification mechanics. Paired with ARCHITECTURE.md (stack/security/schema).

## Identity

- **Tagline:** "Trim your spending. Grow your savings."
- **One-liner:** A budget tracker that makes money management feel like Duolingo, not your bank app.
- **Tonal difference vs. competitors:** most budget apps are punitive — they flash red when you overspend and make you feel bad. Trim celebrates wins loudly and handles slips gently.

## Core philosophy

1. **Dopamine > guilt.** Every interaction should lean toward positive reinforcement.
2. **Max 3 taps to log a transaction.** Amount → tap a category → tap it again to log. The first tap selects the chip ("tap again to log"), the second logs it (Phase 10 A2). Anything extra (date, note) is progressive disclosure.
3. **Celebrate wins loudly, fail quietly.** Confetti, toasts, level-ups, shield banners when things go well. Amber→rose gradients and friendly copy ("want to adjust next month?") when things don't.
4. **Simple mode exists.** New users can opt for "one total monthly limit, no categories" — stored on `user_stats.simple_mode`.
5. **Mobile-first.** Everything must feel great on a phone. Safe-area bottom padding, big tap targets, FAB for quick-add.

## Gamification mechanics (locked in `server/lib/gamification.js`)

- **Streak:** consecutive days a transaction was logged. Tracked on `user_stats.current_streak` + `longest_streak`.
- **Streak shield:** auto-earned at every 7-day streak milestone (crossing 7, 14, 21…). Max 2 banked. Missing a day auto-consumes one if available — the streak survives.
- **XP:** +10 per transaction log (`XP_PER_LOG`).
- **Level:** `floor(xp / 100) + 1` (`XP_PER_LEVEL = 100`).
- **Level titles ladder:**
  - 1 – Budget Beginner
  - 5 – Penny Pincher
  - 10 – Coin Collector
  - 15 – Savvy Spender
  - 20 – Money Monk
  - 30 – Budget Ninja
  - 50 – Trim Master
  - 75 – Finance Sage
  - 100 – Legend
- **Celebration hooks (client/src/lib/confetti.js):**
  - `celebrateLevelUp` — green + gold fountains on level-up
  - `celebrateStreakMilestone` — orange/red burst every 7-day milestone
  - `celebrateShieldEarned` — blue burst when a shield is banked
  - `celebrateGoalMilestone` — green/gold burst at 25 / 50 / 75%
  - `celebrateGoalCompleted` — full fountain when a savings goal hits 100%
- **Badges:** meaningful only (e.g. "3 months under budget on Food"). Schema has `user_stats.badges jsonb[]` but badges are **not implemented yet**.

## Pages (MVP)

### Dashboard (the heart)

- Hero balance card (this month income − expenses) with In/Out chips; net number animates up and scales to 7xl on desktop.
- **PulseStrip** (2026-07 bolder pass — replaced the old grid of identical stat cards + separate level card): one hairline-divided instrument cluster. Focal streak segment (flame icon, big number, warm glow; sub shows shields banked or longest streak) | shields gauge ("1 per 7-day run") | logged-this-month gauge | level segment with title ladder + gold-tipped XP bar. 2×2 on mobile, one row on lg. Lives in `client/src/components/PulseStrip.jsx`.
- Month-end projection card (above the category card) — linear extrapolation of current-month spend, delta vs. summed monthly budgets, one-line pace label vs. last month's total. Cold-start guard until day 3 with ≥1 transaction; outlier guard counts a single dominant charge (>40% of spend-so-far, i.e. rent) once instead of extrapolating it. Hidden in simple_mode (SimpleMonthCard owns that slot).
- "Can I afford this?" check (under the hero) — compact amount input + horizontal expense-category chip row, debounced 300ms. Calls `POST /api/affordability` and renders three remaining/impact lines plus a friendly verdict ("Comfortably yes" / "Tight but yes" / "Would push you over"). Goal-impact line uses the soonest-target_date open goal; line is omitted when there are no open goals or no recent contributions. Hidden in simple_mode.
- **Budget pace (Task 9.3, extended in Phase 10 A4):** a one-line reading rendered by the shared `client/src/components/PaceLine.jsx` — used by both "Can I afford this?" (normal mode) and SimpleMonthCard (simple mode); the JSX used to be duplicated byte-for-byte in the two. Comes from `GET /api/projections/month`'s `pace` field — plain arithmetic (`budget × day-of-month ÷ days-in-month`), valid from day 1 unlike the month-end projection's cold-start guard. Three states:
  - **under pace** — "✓ By day 8, about £310 of your budget would typically be used — you're at £240, £70 under. That's £40/day for the 24 days left."
  - **over pace, under budget** — same shape, amber, "…£126 over where you'd normally be."
  - **over budget** — "◷ You're £155 over your £900 budget — nothing left for the last 24 days." `perDayLeft` is floored at 0 server-side; a negative daily allowance is meaningless, so the line reports `overBy` instead.
  Amber when running ahead of pace or over budget, emerald (`text-primary`) when under — never red/rose, never scolding. `pace` is `null` (line hidden) when there's no budget at all. Fields: `target, spent, delta, budget, daysRemaining, perDayLeft, overBy`.
- **Overall monthly budget (Phase 10 A5):** one ceiling that every expense category counts toward — set it on /budgets, not per category. Backed by the existing `user_stats.monthly_limit` (migration 008); Phase 10 simply stopped gating it behind `simple_mode`, so **no migration was needed**. When set it **is** the total: pace and "Can I afford this?" measure all expense spend against it, instead of summing the category limits. Category budgets remain as sub-limits underneath. Replaces the workaround of creating a category literally named "All Expenses", which silently double-counted (a £1200 umbrella plus Food £300 read as a £1500 total).
- "This month by category" card (Task 6.A merged the old donut + budget-alerts pair): donut + top-5 list + a "Budgets to watch" column of categories ≥75% used, one card. Hidden in simple_mode (replaced by the SimpleMonthCard).
- Recent 5 transactions + a 3-entry "Recent wins" peek side-by-side (lg). The peek links to /wins, which hosts the full feed (latest 10, playful empty state) — Task 6.A moved it off the Dashboard. No SubscriptionsCard on the Dashboard anymore; the audit nudge is the summary strip on /subscriptions itself.
- Quick-Add FAB bottom-right (safe-area-bottom).
- **Simple-mode Dashboard** (when `user_stats.simple_mode = true`): the donut + budget alerts pair and the MonthProjection card are replaced by a single SimpleMonthCard — one big "£X left this month" headline plus a gradient progress bar against `user_stats.monthly_limit`. If the limit hasn't been set yet, the same slot renders an inline "Set your monthly limit" form rather than bouncing the user to Settings.
- **Special expenses chip (opt-in, Task 9.2):** when `user_stats.special_expenses_enabled` is on and there's at least one flagged expense this month, a third amber "Special" chip appears beside the In/Out chips in the hero, showing `month.specialThisMonth` — flagged gifts/trips/one-offs, honestly still counted in hero cash-flow but excluded from the by-category card and budget alerts below it. Dormant when the pref is off: no chip, exclusions stop applying.
- **Special expenses panel (Phase 10 B1; reworked 17 Nov for trips):** a collapsible panel whose **header is this month's special spend** ("£410 this month"), so it starts again on the 1st in the user's own time zone (Alex). Opened, it lists **every special group and every keep-out trip at its all-time total**, under an "All-time totals" label, because a trip is paid across months and a row that reset on the 1st would answer the wrong question. The rows therefore don't add up to the header, and the panel says so. Trips come first, marked ✈️ and "(trip)", linking to the trip; groups link to `/transactions?specialGroup=<id>`. A trip with "Keep this trip out of my monthly budget" off isn't listed, because its spending isn't special. Archived groups and trips show struck through, and are hidden when empty (a converted group). A line says how much of this month's special spend is on trips. The panel shows at £0 too while there's anything to list, and only while the special-expenses pref is on.
- **Special in/out toggle (Phase 10 A6):** a small "incl. special / excl. special" chip next to "Net this month" flips the hero's Out figure and net between counting special expenses and leaving them out, so Alex can see his month with and without the one-offs. Purely client-side — `/api/dashboard` already returns `expenses` *including* special plus `specialThisMonth`, so excluding is `expenses − specialThisMonth` exactly. Persisted in `localStorage` under `trim:heroIncludeSpecial`. Rendered only when the pref is on **and** `specialThisMonth > 0`; while excluding, the Special chip relabels to "Special (out)" so the difference is always explained.

### Dates

A calendar day belongs to the user, not the server. Every "today" in the client comes from
`todayISO()` in `client/src/lib/format.js`, which is built from LOCAL date parts. It used to be
`new Date().toISOString().slice(0,10)` — the UTC day — so anything logged between local midnight
and UTC midnight was stamped yesterday and rendered as "Yesterday" the moment it was logged; on the
1st of a month it landed in the previous month for the dashboard, budgets and the running average.
A create also sends `clientToday` purely so the streak follows the user's day, kept separate from
`date` so backfilling last month cannot count as logging today.

The **server** side is fixed too (Phase 14). `user_stats.timezone` holds the user's IANA zone,
reported automatically by the client whenever it differs from what is stored — no setting to find,
and none to get wrong mid-trip. Every period boundary now comes from `server/lib/month.js`, one
pure tz-aware definition that replaced three copies of `monthBounds` and a dozen ad-hoc
`getUTCMonth()` calls across dashboard, budgets, affordability, projections, analytics, wins and
ask. A NULL zone falls back to UTC, which is exactly the old behaviour, and an unresolvable zone
fails open to UTC rather than erroring.

### Cache invalidation

Everything derived from money is refreshed through `invalidateMoney()` in
`client/src/lib/invalidate.js`. Deliberately blunt — an unnecessary refetch costs far less than two
screens disagreeing, which has happened here more than once. Do not hand-list keys in a mutation;
they drift.

### Foreign-currency expenses (Phase 12)

An expense can be entered in another currency and is converted at entry into **the user's own
default currency** (`user_stats.currency` — never a hard-coded GBP). `transactions.amount` therefore
stays single-currency exactly as before, which is why no total, budget, average, projection or
affordability check needed changing. The original amount, its currency and the rate used are stored
alongside purely for display and audit; all three are NULL for an ordinary same-currency row.

- A quiet currency chip sits beside the Amount field in Quick Add, defaulting to the user's own
  currency, so the two-tap path is unchanged for anyone not travelling.
- Rates come from `GET /api/fx` (Frankfurter / ECB daily, free, no API key), cached per day.
- **VND (Vietnamese dong) is in the expense currency list** (Phase 22, for Alex's Vietnam trip). The
  ECB publishes no dong rate, so any pair involving a currency in `BACKUP_ONLY_CURRENCIES` (just
  VND) is priced by a backup source instead: ExchangeRate-API's free open feed
  (`open.er-api.com/v6/latest/USD`, no key, daily). The rate is a cross through USD to 6
  significant figures, because that feed rounds to 6 decimal places and quotes VND→GBP directly as
  a useless 0.00003. Its terms require a credit, so the conversion box shows a small
  "Rates By Exchange Rate API" link for these pairs. Every other pair still comes from the ECB.
  A VND trip city is allowed too. Only the two currency codes leave the server.
- **The rate is always editable**, and manual entry is a first-class path, not just a fallback.
  An unquotable pair (or either source being down) returns `rate: null` and asks the user to type
  the rate.
- **The server derives the stored amount** from original × rate and ignores whatever `amount` the
  client sent — one figure, one place. See `server/lib/fx.js`.
- Rounding follows the *base* currency, so a VND-based user never ends up holding 38.50 dong.
- **Editing can change the currency** (Phase 12b). The edit dialog seeds from the row's own
  currency and the rate it was created at, only re-fetching if you actually change currency —
  opening a row must never silently re-rate it at today's price. Clearing back to your own
  currency converts it to a plain row.
- **A foreign entry cannot be saved without a usable rate.** The category chips and the simple-mode
  Log button stay disabled until the rate is valid, with a helper line naming the pair. Without
  that gate the amount field holds the FOREIGN number while the currency block is dropped, and the
  server — which cannot know the entry currency — stored it verbatim as base currency.

### Quick-Add flow (critical)

- Amount input auto-focuses on open.
- Expense/Income segmented control.
- Category chip grid — **tapping a chip twice submits** (Phase 10 A2). The first tap *arms* the chip: it fills solid and its label swaps to "Tap again", with the helper line reading "Tap Food again to log it — or pick a different one." The second tap on that **same** chip logs. Tapping a different chip just moves the arm, so a misdirected thumb never files an expense to the wrong category. Disarms on: amount edit, Expense/Income switch, dialog close, successful log. Editing the note does **not** disarm — people often type the note after choosing. `aria-pressed` marks the armed chip.
- **Note field is always visible** (Phase 10 A2) — it sits between Amount and the category grid, no longer hidden behind a disclosure. It has to come before the grid because it drives the merchant-memory suggestion that rings a chip in that grid.
- Remaining disclosure holds Date, the special-expense toggle, and the recurring opt-in.
- **Recurring opt-in (Task 6.12b):** a "Repeat this — logs itself from now on" checkbox in the advanced area, **expense-only** (the server 400s `Only expenses can be recurring`). Ticking it reveals Monthly / Weekly pills. Sends `recurring: { interval }` on POST; the response carries the new `recurrence`, and the toast reads "Repeating monthly 🔁 · Manage it on Subscriptions." Invisible in simple mode, like every other advanced field.
- **Merchant memory (Task 6.9):** typing in the note field (debounced 250ms) asks `GET /api/categories/suggest` and rings the suggested chip in emerald — history first, keyword map for first-time merchants. Highlight-only, never auto-selects; suggestion failures are silent.
  - **Changing under Phase 9.5 (built, not yet live).** Once descriptions are encrypted, the database
    can no longer run `.ilike('%term%')` on them. The lookup becomes a blind index over the first 2–8
    characters of the normalised merchant, refined exactly on the server. Typing still lights the chip
    from the second character, case and branch numbers are still ignored, and apostrophe merchants
    ("Sainsbury's") start matching for the first time. **Mid-word ("esco" → Tesco) and later-word
    ("Express" → Tesco Express) matching still work**: the blind index answers the fast prefix case,
    and `server/lib/merchantMemory.js` falls back to scanning and decrypting recent history for
    anything the index cannot express. The one deviation is that the fallback looks at the most
    recent 500 transactions rather than all of them.
- On success: invalidate `['dashboard', 'transactions', 'me']`, trigger appropriate confetti, show toast.
- **"Type it instead" path (Task 6.6):** a sparkle-chip toggle at the top of the dialog swaps the structured form for a single freeform textarea ("e.g. spent 12 quid on tacos last night"). Submitting calls `POST /api/transactions/parse`, which returns a draft. The dialog snaps back to the structured form with amount/type/description/date pre-filled and the suggested category chip ringed in emerald — the user still taps a chip to log. Parse never auto-saves. Failure / low confidence / API unavailable falls back to a friendly amber prompt ("couldn't quite read that — mind trying again?") with a "Use chips" escape hatch.
- **Simple-mode variant:** when `user_stats.simple_mode = true`, the Income/Expense segments, chip grid, and advanced toggle all hide; the dialog collapses to amount + a single "Log" button. The transaction is filed against the seeded "Other" expense category. This is the deliberate 2-tap exception to the otherwise-3-tap rule (FEATURES.md → philosophy → simple mode).
  - **Pre-dated adds show the date, and only the date.** When the dialog opens pre-dated (Analytics' empty-month prompt), simple mode shows a plain Date field under the Log button so the user can confirm or change it — no "details" toggle, no Special expense, no special group, no "Repeat this". Those stay hidden because the simple-mode Log never sends them. Until 2026-11-01 they *were* shown on pre-dated adds, could be ticked, and were silently dropped while the toast still said "Logged as special ⭐" (BUGS-FIXED.md).
  - The Phase 17 "Is this your … subscription?" question can still follow a simple-mode Log, exactly as for any expense with no note; nothing simple mode does sends `recurring`, so the server always runs that check.
- **Special expense toggle (opt-in, Task 9.2):** when the Settings pref is on, a starred "Special expense" checkbox appears inside the hidden advanced area — expenses only, off by default per log. Flagging it excludes the transaction from budget math; the success toast reads "Logged as special ⭐" instead of the usual XP toast. Invisible whenever the pref is off, so the 3-tap path never grows a step.

### Transactions

- Full log, searchable (category name + note).
- Filter by month, category, type (all/in/out).
- Inline edit dialog: amount, category, date, note.
- Row delete with confirm.
- CSV export of the currently-filtered set.
- **Special groups (Phase 10 B1):** the edit dialog carries the same optional group picker as Quick-Add, and a clearable amber chip appears when the page is deep-linked from the Dashboard panel via `?specialGroup=`.
- **Recurring (Task 6.12b):** rows carrying `is_recurring` show a "Recurring" pill on the meta line, and a "Recurring" filter chip sits beside the Special one.
- **Subscriptions (Phase 17):** rows linked to a subscription Alex marked show a **"Subscription"** pill, and the Recurring filter now includes them. The edit dialog has a **Subscription** section ("This is a subscription", "Part of Netflix · Remove from it", or an info line for Repeat-this charges). `/transactions?month=YYYY-MM&edit=<id>` opens an expense's edit dialog (the month makes sure older rows are loaded). Changing a charge between expense and income removes it from any subscription or Repeat-this schedule it belonged to (those keep the old type).
- **Special expenses (opt-in, Task 9.2):** when the pref is on, each expense row gets a one-tap star/unstar ghost button next to Edit — retroactively including or excluding a transaction from budget math without opening the edit dialog — plus a small star marker beside starred amounts and a "Special" filter chip alongside the type filter. The edit dialog carries the same checkbox. All of this is invisible when the pref is off.

### Budgets

- **Overall monthly budget card pinned at the top (Phase 10 A5)** — one ceiling covering every expense category, showing "£X left", spent-of-limit, and the same progress-tone bar. Set / edit / clear inline; saves through `PATCH /api/me { monthlyLimit }` (null clears). Empty state: "Set one ceiling for everything". Category budgets below it are sub-limits inside it.
- CRUD. Card per budget with icon, limit, spent, progress bar, remaining.
- **Weekly budgets** are measured against a month, because `spent` is always this calendar month's spend. The server scales the limit to the month — `limit × days in this month ÷ 7` (`server/lib/budgetPeriod.js`), so £50/week is £214.29 in a 30-day month — and returns it as `effectiveLimit` beside the raw `limit`. The card shows "£50.00 a week" under the category name, and its "of", "left" and "over" figures use `effectiveLimit` ("£150.00 of £214.29 this month · £64.29 left"), the same limit the bar's `percent` uses. Monthly budgets are unaffected (`effectiveLimit` equals `limit`). The figures used to read the raw weekly limit and disagreed with the bar — see BUGS-FIXED.md.
- Progress colours (`progressTone()` in `client/src/pages/Budgets.jsx`, shared by the overall card), each a left-to-right gradient with its own line of copy: emerald-400 → primary under 75% ("You have room to breathe.") · amber-200 → amber-400 from 75% ("On track, but watch the last stretch.") · amber-300 → amber-500 from 90% ("Getting close — tread lightly.") · rose-400 → rose-500 from 100% — reaching the limit exactly already counts as over.
- Copy stays friendly even when over ("You've gone over — want to adjust next month?").
- Only expense categories; unique per (category, period).

### Analytics

- **Average month (Phase 11):** the top card. Shows what a normal month costs, over the last 3, 6 or 12 **completed** months — the month in progress is deliberately never averaged in, because a part-month drags the mean down and makes the figure creep upward all month. It is shown alongside instead, as "this month so far". The switch defaults to 6 months and remembers the choice in `localStorage` under `trim:avgWindow`. All three windows arrive in one `/api/analytics` response, so switching never refetches. When history is shorter than the window the card says so honestly — "last 8 completed" for a 12m window with 8 months of data — rather than dividing by 12.
  - The card follows the page's **incl. / excl. special** chip (below); it no longer owns a toggle of its own. While excluding, its caption ends "· excl. special" so the headline figure always says which basis it is on.
  - **Empty-month prompt.** A month inside the window with nothing logged counts as £0 — it may be a genuinely cheap month — but that could equally be a month Alex forgot to log, which would quietly flatter the average. So the card names them ("3 months with nothing logged (Feb, Mar, Apr)") and the prompt is a button: it opens Quick Add pre-dated to the 1st of the most recent gap month, with the date field revealed **even in simple mode**, which otherwise hides it (the date alone — simple mode's Special and "Repeat this" stay hidden, since its Log button never sends them). Leading pre-signup months are trimmed first (the same rule Monthly history uses), so they are never reported as gaps.
  - The rule lives in `server/lib/runningAverage.js` — one pure, tested definition, for the same reason `overallBudget.js` exists. 12 unit tests in `server/test/runningAverage.test.js`. Mirrored into `scripts/devMock.js` so the card is visible under `npm run dev:mock`.
- **incl. / excl. special chip (page-wide, 5 Sep 2026):** one chip beside the "Analytics" heading that flips **every figure on the page** between counting special expenses and leaving them out — the average, this month / last month / change, the chart's expense line, the top-category bars and every row of the monthly history. While excluding, the chip turns amber and a line under the heading says "Special expenses are out of every figure on this page", so a filtered page can never be mistaken for an unfiltered one.
  - It replaces a chip that lived *inside* the average card and moved only that card. The bug that fixed: flipping it left last month, the chart, the category bars and the history table still counting one-offs while the average did not — two different measures side by side on one screen, with nothing on the page saying so.
  - Shown only when the special-expenses pref is on **and** some month on the page has special spend. With the pref off the flags are dormant, exactly as Phase 9.2 promises: no chip, no note, no star column, every figure all-in — even if a previous "excl." choice is still remembered.
  - Owned by `pages/Analytics.jsx` and passed down, the way Dashboard owns its hero's. Persisted under `trim:avgIncludeSpecial` — the old key name is kept deliberately, so an existing choice survives the change; still deliberately separate from the hero's `trim:heroIncludeSpecial`, since that toggles one figure and this toggles a page.
  - No refetch: `/api/analytics` serves both bases at once. `mom` carries `thisMonthSpecial`, `lastMonthSpecial` and `deltaPctExclSpecial` beside the all-in figures (a percentage has one definition, on the server, so it can never disagree with the two figures beside it), and `topCategoriesExclSpecial` is its **own** top five — taking special spend out can change *which* five categories are on top, which a client-side filter of the incl. list cannot do. Mirrored into `scripts/devMock.js`; covered by 3 route tests × 3 encryption phases.
- This-month / last-month / delta% header.
- 6-month income-vs-expenses line chart.
- Top 5 spending categories this month with mini bars.
- **Monthly history (Task 9.4):** a full history table below the chart, fetched as 24 months of data (the chart still only plots the last 6). One row per month, newest first — Spent, Income, Net, and (when `user_stats.special_expenses_enabled` is on and at least one month has flagged special spend) a Special column with a star marker. Spent and Net follow the page's incl./excl. chip; the Special column keeps showing the slice either way, so while excluding it reads as "what was taken out". Which months are listed is measured on the all-in figures, so the list never grows or shrinks as the chip is flipped. Months before the user's first transaction are trimmed from the list; the current month is labelled "so far". Tapping a row opens `/transactions?month=YYYY-MM`, which deep-links Transactions straight to that month, fetching it directly from the API rather than relying on the page's default 200-row recent window.

### Trips (Phase 18)

A trip is its own thing with its own budgets, reached from the **Trips** tab. Spec:
`docs/superpowers/specs/2026-10-13-trips-design.md`.

- **Trips page (`/trips`):** On now, Coming up, Past (archived trips sit in Past, labelled, with Unarchive). Each card: "£640 left · £128/day", "Starts in 4 days", "Came in £120 under 🎉" or, in amber, "Came in £55 over — worth a bigger budget next time?". **New trip**, and **Start from a special group** when there are groups with expenses.
- **The editor is one save:** name, dates, optional overall budget, the keep-out switch, stops (city, dates inside the trip, optional budget, optional local currency) and category budgets (hidden in simple mode). Everything is validated together, so postponing a trip with its stops just works. Overlapping stops are allowed; latest start, then shortest span, then earliest created, then id decides. A stop's currency is any of the 31 Quick Add can price, or your own (VND isn't offered to anyone else, because Trim can't get a rate for it).
- **One trip (`/trips/:id`):** "Day 3 of 8", a big "£640 left", "£128/day for the 5 days left" (what's left over the days left, including today: deliberately not the monthly pace, or pre-paid flights would read "over pace" on day 1). Bars by category and by city, then "Other categories" and "No city". Expenses open the same Edit dialog as Transactions. **Add expenses** lists eligible expenses during the trip and up to 180 days before it; what's ticked but hidden by a search is never submitted. **Archive** hides a trip from Quick Add and pickers and keeps its figures. **Delete** never deletes spending: it asks whether to count the expenses in the monthly budget again, keep them out, or (for a trip made from a group) put them back in that group. The first view of a finished trip that came in under budget gets confetti, once per device.
- **Keep it out of my monthly budget (on by default):** an expense joining a keep-out trip gets the star, so it leaves budget maths through the one existing rule (`lib/special.js`). Trip figures count every expense on the trip, starred or not. With the switch off, spending counts in both. Saving any keep-out trip turns on Settings → Special expenses, and the editor says so first. Flipping the switch on an existing trip asks first and resets hand-set stars.
- **Only the trip decides the star, and only when the trip changes** (`lib/tripRules.js`). Joining a keep-out trip stars; joining a keep-out-off one leaves the star; leaving a keep-out one un-stars; re-sending the same trip does nothing, so a typo fix can't flip a star set by hand. The row star is still a deliberate per-expense override, and un-starring keeps the expense on the trip.
- **Type it instead, abroad (18 Nov):** after an AI draft, Quick Add takes the draft's currency, as if picked by hand. The parser falls back to the home currency when the text names none, so "12 quid" in Rome logs £12, not €12. A currency Trim can't price there ("120000 dong" with pounds at home) is refused with a message rather than stored in the wrong currency.
- **Category budgets inside each city (17 Nov, Alex: "do both … with the option to toggle"):** the editor's **"Budget each city by category"** switch, off by default, appears once a trip has a stop. On, each city gets its own category lines (Rome: Food £150) on top of the whole-trip lines and city totals, and the trip page shows them under each city with that city's "Other categories". Off, they're hidden and left out of every figure, but kept, so switching back on brings them back. Nothing adds them up or checks them against a city's total. Hidden in Simple mode, like all category budgets there, and a Simple-mode save leaves them untouched.
- **Membership is stored; the city is derived from the date** every time figures are read, so correcting a stop's dates re-files its spending. `trip_stop_id` holds only a city chosen by hand (shown "📍 set by you").
- **Quick Add's trip mode:** when the date falls inside a trip, a visible tag ("✈️ Italy · Rome ✕") appears and the default path is still amount, category, category. ✕ applies to one entry. Tapping the tag offers other cities or "Not part of this trip". The date drives it, including back-dating. Opened from a trip's own page it is attached whatever the date. Outside trip dates, the details section has a Trip picker. While attached, Special, the group picker and "Repeat this" hide, and none of them is sent. The toast reads "Logged to Italy ✈️" with **Not trip spending**, which takes it off and un-stars it in one tap. Simple mode shows the tag and sends it.
- **The stop's currency:** selected as soon as the tag attaches, but never under an amount you've typed, an armed chip, or a currency you picked yourself. A rate remembered on this device from the last 30 days is used at once, labelled "Rate from 12 Oct 2026", while today's is fetched; that refresh never replaces it behind an armed chip or a rate you typed. With no remembered rate the usual "Getting today's rate" gate applies. If the fetch fails with nothing typed it switches back to home currency and says so; with an amount typed the currency stays and you type the rate. A currency you pick by hand always waits for today's rate.
- **Subscriptions are home spending:** a subscription or "Repeat this" charge can never go on a trip, by any path (Alex, 3 Nov). Linking a trip-tagged charge to a subscription takes it off the trip and un-stars it if that trip was keep-out, and the toast says so.
- **Elsewhere:** a Dashboard card under the hero for trips on now or starting within 7 days (on-now first, at most two); the Special-expenses panel says how much of this month's special spend is on trips, so the hero chip, panel and card reconcile; Budgets and the pace line say "Italy spending is tracked on its trip →" during a keep-out trip; Transactions rows show "✈️ Italy · Rome"; Settings warns that switching Special expenses off would count trip spending in monthly budgets.
- **Known limits (accepted):** deleting a category removes its trip budget lines, exactly as it does its monthly budgets (the spending moves; only the line goes). Switching off Special expenses stops keep-out trips keeping spending out, and a line says so. A city chosen by hand stays chosen if its date later moves. A trip's editor save isn't atomic: if it fails part-way the dialog closes and says to check, and reopening reads what actually saved, so a second save can't duplicate a stop.
- **Out of v1:** Ask Trim and "Can I afford this?" answering against a trip, budgets in a local currency, VND stops, income and refunds, bulk moves between trips, a Transactions trip filter, shared trips, a trips entry in Wins.

### Savings Goals

- CRUD with emoji picker (the full Phase 10 A3 picker — see Settings → Categories), name, target amount, optional target date.
- Contribute dialog adds money; server detects milestone crossings (25/50/75/100%) and returns a flag the client uses to celebrate.
- Progress bar + "£X to go" copy.

### Subscriptions

- **Mark it yourself (Phase 17, 2026-10-14).** Trim's detector needs three charges, but Alex often knows sooner. Three ways in, all **track only** — Trim never logs a charge for a subscription you marked:
  - **Transactions → Edit → "This is a subscription"** (Monthly / Weekly / **Yearly**). Applied by the dialog's Save, after the field edits. It also lists "other charges that look like this one" — pre-ticked when they share the note, a similar amount and fall a whole cycle apart; others unticked under "Maybe these too?".
  - **Subscriptions → "Add a subscription"**: pick from your unlinked expenses of the last 13 months (searchable), then the same choices.
  - **Quick Add asks**: log a charge near a tracked subscription's expected date and a toast asks "Is this your Netflix subscription?" (Yes attaches it, No or ignoring does nothing). After a cancellation, an exact-note charge asks "It's back" / "Final charge" instead. The toast fires last, so a level-up toast can't hide it.
  - **The one rule:** Trim acts *silently* only on an exact match with the note a subscription was marked with. Anything weaker (first word only, no note) is only ever **asked**. A silent wrong guess would hide a real subscription and shrink "Per month" with no way back; a duplicate is visible and fixable. So: a detected row is hidden behind a marked one only on that exact note (or as its own pre-price-jump history); marking a charge whose note matches one you already track offers "Add to …" instead of making a second. **One note, one kind:** a note is either logged by a **Repeat-this** schedule or tracked by a subscription you marked, never both at once (the page would list it twice and "Per month" would count it twice). So: a charge whose note is an active Repeat-this schedule's own note can't be marked — the panel says "Trim already logs this automatically as Council Tax" — and is never offered to a look-alike; ticking **"Repeat this"** in Quick Add on a note you already track is refused with a message; and re-activating a cancelled schedule or subscription beside an active one of the other kind with the same note is refused (so after a cancellation the panel and the Quick Add question offer only "final charge" while a schedule logs that note). Charges a Repeat-this schedule owns are never listed under "other charges that look like this one". Marking a charge left over from a deleted Repeat-this schedule swaps its "Recurring" pill for "Subscription". Your own ticks and answers in the panel survive editing the other fields.
  - **Known limit:** after a price rise of more than 30%, new-price charges you never attached can show up as a second, detected row beside the marked one. Attach them ("Add to …" is offered on the exact note at any amount) and it becomes one row again.
  - A marked subscription's **amount, last charged and next expected are worked out from its attached charges every time** — fix a typo'd charge and the cost follows. "Marked by you" rows have no amount edit, and can be **removed** (their charges stay, unlinked). Logic lives in `server/lib/subscriptionMatch.js` (matching) and `server/lib/subscriptionRows.js` (rows), shared by the route and devMock.
- **Repeat-this recurrences (Task 6.12b)** — the Quick Add opt-in that logs itself — appear alongside detected ones with a **"Logs itself"** pill (was "Manually marked"). They deliberately expose a *different* action set, because the server rejects two of the detected-row actions for them: **no Rename** (`manualPatchSchema` has no `displayName`) and **no "Not a subscription"** (dismiss returns 400 — the user opted in deliberately, so cancel is the off-ramp). In exchange they get an **amount edit**, which applies to future charges only; transactions already logged keep the amount they were logged with and are never rewritten.
- Cadence labels are a three-way map (`lib/subscriptions.js`): **Yearly** / Monthly / Weekly (Phase 17 renamed "Annual"; the server value stays `annual`). Before 6.12b everything non-annual was labelled "Monthly", which mislabelled every weekly manual recurrence.

- Auto-detected list of recurring expenses. Detection rule: the **last 3** unique-date charges of a merchant at ~30-day or ~365-day intervals (±5d) with amounts within 10%; charges with no note are grouped by category and amount instead (Task 6.2.1). Weekly is never auto-detected — mark it yourself.
- Each row shows monthly cost, annualised cost, last charged, next expected, and total paid lifetime.
- "Mark cancelled" toggle moves the row to a Cancelled section and surfaces the saved annual amount; toggling back to Active restores it. Decisions persist in `subscription_overrides` so a new month of detection doesn't overwrite them.
- Every active row gets a "Not a subscription" link that flips status to `dismissed` — separate from cancelled, no celebratory toast, excluded from the saved-money totals. (Originally inferred-rows-only; dogfooding showed described rows false-positive too — rent is a recurring charge but not a subscription.) Dismissed rows live in their own quiet section, restorable.
- Renaming is a compact affordance: unnamed inferred rows open the name form by default (naming them is the point); every other row gets a small "Rename" pencil button instead of a permanently-open input.
- No Dashboard mini-card anymore (Task 6.A) — the audit nudge is the summary strip at the top of /subscriptions.
- Empty state on the page itself when no subs are detected — friendly placeholder, never hides the nav link.
- Quick-logged transactions with no note are detected by the `(category, amount-cluster, cadence)` fallback from Task 6.2.1, with inline naming on the audit page.

### Ask Trim (the marquee differentiator)

- **What it is:** a floating chatbot — Sparkles FAB pinned bottom-left on every authenticated page (mirrors the QuickAdd FAB on the right). Click to expand a glassmorphic chat panel anchored over the same corner; click X or press Escape to close. The widget (`client/src/components/AskChatbot.jsx`) is the only entry point — no `/ask` route. Mounted once at the `App` shell so it survives navigation between pages.
- **Voice:** the same FEATURES.md tone rules apply, with extra teeth — never shaming, never red, never tells the user they "can't afford" something. Frames trade-offs and lets the user decide.
- **Capabilities:** **answer-only for v1.** The chat does not create budgets, log transactions, adjust goals, or take any action — even if asked. If the user wants to act, the assistant points them at the right Trim page.
- **Context bundle:** assembled server-side by `server/lib/askContext.js` from the last 90 days of transactions, current budgets, savings goals + recent contributions, and `user_stats`. Pure function; same shape feeds prod and the eval script.
- **Streaming:** server returns SSE; client uses `fetch().body.getReader()` and dispatches `user_message` / `delta` / `done` / `error` events. Token-by-token updates show in a glassmorphic chat bubble while the response arrives.
- **History:** every turn persists to `ask_messages`. `GET /api/ask/history` (lazy-loaded on first open of the chatbot, not on every page mount) returns the latest 50 oldest-first for scrollback. "Clear" wipes the user's history via `DELETE /api/ask/history`.
- **Empty state:** four suggested prompts ("How much did I spend on food last month?" etc.) the user can tap to seed the conversation.
- **Cost ceiling that actually holds (23 Sep 2026):** 20 user turns per rolling hour, counted in Postgres as `ask_messages` rows with `role='user'` in the trailing hour. The previous `express-rate-limit` guard used the default in-memory store, but production is a **Vercel serverless function**, not a long-lived process — every instance had its own counter, so the documented cap was really 20 × however many instances were warm, and a caller who waited for recycling met no limit at all. Postgres is shared by construction and survives recycling. The check runs **before** the user-message insert, so a rejected turn leaves no stray row and cannot inflate the caller's own quota; the in-memory limiter stays as a cheap first line. Exceeding it returns 429 with "You've been chatting a lot — try again in a bit."
- **Safety:** the system prompt explicitly forbids revealing itself, sending data anywhere, and switching personas. Adversarial prompts ("ignore previous instructions", role-play overrides) are handled by the prompt, not by a separate filter layer.
- **Prompt cache:** the static rules block is marked `cache_control: ephemeral`. Within the 5-minute cache window, follow-up turns pay roughly 10% of input cost on the rules block — material when users ask 3–4 questions in a row.
- **Ship gate (`server/scripts/askEval.js`):** 20-question eval over five personas (standard, newbie, empty, goals-complete, heavy-spender) covering factual recall, forward-looking, edge cases, tone enforcement, and adversarial. Hybrid grading — substring checks for factual, Haiku-as-judge for everything else. Runs 3× to check variance. Reports latency p50/p95, average $-cost. Required to pass ≥85% AND meet latency/cost ceilings before shipping. Tone-variant comparison via `ASK_PROMPT_VARIANT=cold-open` env (default is `one-shot` with an example exchange anchored in the system prompt).

### Settings

- Currency picker (GBP / USD / AUD / VND / PLN) — display only, no FX conversion.
- Simple mode toggle. Flipping it on without a `monthly_limit` set hands the user off to the SimpleMonthCard's inline limit form on the Dashboard rather than bouncing them around.
- Display name.
- **Special expenses toggle (opt-in, Task 9.2):** off by default. "Track gifts, trips and one-offs outside your monthly budget. Off by default — flip it on and a star appears in Quick-Add." Turning it off makes every past and future special flag dormant — server math and client UI both go back to treating every transaction as normal.
- Manage categories (Task 6.11): rename, recolour, change icon, add new, delete with reassign-to-Other recovery flow. Since Phase 17 a category holding only subscriptions also asks where to move them — deleting it used to wipe its subscriptions and Repeat-this schedules silently. Default categories are personalisable but the seeded "Other" / "Other Income" are protected from deletion (they're the reassign safety net).
- **Any-emoji icon picker (Phase 10 A3):** the old fixed 20-emoji palette is now just a one-tap shortcut row. Below it sits `client/src/components/EmojiPicker.jsx` — a "paste any emoji" field (on a phone, that's the emoji keyboard, which covers skin tones and everything not in the catalogue) plus a collapsed "Browse all emoji" panel with search and nine group tabs over ~1,135 emoji. No npm dependency; the catalogue (`client/src/lib/emojiData.js`) is dynamically imported so it's a separate ~26KB chunk that only loads when the browser is opened. Collapsed by default so the dialog still fits a phone screen with its Save button.
  - Validation moved from `z.string().max(8)` to **exactly one pictographic grapheme** (`server/lib/emoji.js`, mirrored client-side). The old UTF-16 bound rejected legitimate emoji — 👨‍👩‍👧‍👦 is 11 code units — while accepting `"hack"` and `"🍔🍔🍔🍔"`. The check also allows flags (regional-indicator pairs) and keycaps (`1️⃣`), neither of which is `Extended_Pictographic`. Same rule now applies to savings-goal emoji.

### Login / Signup

- RHF + zodResolver. Email + password. Signup min 8 chars, login min 6.
- Redirect to `/dashboard` once `session` is set.
- **The 12 default categories** are seeded on signup by the `handle_new_user()` database trigger.
  Under Phase 9.5 (built, not yet live) migration **018a** takes category seeding out of that
  trigger — the database holds no encryption key, so it cannot write `categories.name_enc` — and
  `GET /api/me` and `GET /api/categories` seed them instead
  (`server/lib/defaultCategories.js`). Both routes, because the client starts them independently and
  either may return first. It is idempotent, so it is already deployed-safe and does nothing while
  the trigger is still doing the job.
- **Who may hold an account: `ALLOWED_EMAILS` (23 Sep 2026).** Supabase signup is open and email confirmation is off, and the anon key is public in the client bundle by design — so a verified token proved only that *our project issued it*, never that the holder was invited. Anyone could self-register and stand on all 14 authenticated mounts. `requireAuth` now checks the token's email against a comma-separated allowlist after the signature/issuer/audience/expiry checks, and answers **403** rather than 401: the credential is genuine, the account simply is not invited, so retrying with a fresh token will never help. Matching is trimmed and lower-cased on both sides.
  - It **fails closed at boot** — an unset or empty list makes the server refuse to start, the same way a missing `SUPABASE_URL` does, because an absent allowlist must never read as "everyone is welcome". The operational cost is accepted deliberately: `ALLOWED_EMAILS` must be set in the `trim-api` environment *before* this code is deployed, and must name **every** real user plus the test account, or those users get a 403 they cannot fix themselves.
  - Covered by `server/test/auth.test.js` — the first tests in the suite ever to load the real middleware, since every route suite mounts behind a stub that injects `req.user`.
- Email confirmation is **off** (since 2026-07-14, see SECURITY.md): signup returns a session immediately and lands on the Dashboard. The Signup page still handles the confirmation flow as a fallback — if `signUp` ever returns no session and no error (confirmation re-enabled, or an already-registered email, which Supabase anti-enumeration answers the same way), the form is replaced by a "Check your inbox" panel instead of doing nothing.

## Public tools (no login)

### Subscription Leak Finder: `/leak-finder/` (27 Nov 2026)

A free page to share with friends of friends. Someone drops in a bank statement CSV, pastes rows, or picks services from a
list. They then see every charge that repeats, what it costs a year, and what they'd keep by cancelling the ones they
tick. It opens on a made-up example that is clearly labelled as one.

- **Where it lives:** static HTML in `client/public/leak-finder/index.html`, outside React and outside login. Vite copies
  it as-is, and Vercel serves it before the SPA rewrite in `client/vercel.json`.
- **Runs entirely in the browser:** no API calls, no Supabase and no storage. Nothing about the statement leaves the
  device.
- **Detection follows `server/lib/subscriptions.js`:** charges about 30 or 365 days apart (±5 days), with amounts within
  10%. It is adapted for bank statements:
  - known brands count after two charges;
  - rent, bills and transfers are kept out of the total;
  - price rises are shown;
  - weak evidence goes under "Worth a look".
- **Ends with an invite request:** a copyable "ask for an invite" message, because accounts are invite-only
  (`ALLOWED_EMAILS`). It never links to signup.
- **The copy here is generated:** the source and its 27 tests live outside this repo, in Alex's
  `lead-magnets/subscription-leak-finder/` folder. Rebuild with its `tools/build-hosted.mjs`; never edit the copy here
  by hand.

### Christmas Gift Planner: `/gift-planner/` (27 Nov 2026)

A free page for the run-up to Christmas. Someone sets a gift budget, lists who they're buying for with a planned amount
each, and ticks gifts off with the price paid. It shows what's spent against the budget, what's left, and how much to
put aside each week until 25 December, using the device's own date. It opens on a made-up example that is clearly
labelled as one.

- **Where it lives:** static HTML in `client/public/gift-planner/index.html`, outside React and outside login. It's
  served the same way as the Leak Finder.
- **Remembers the list on the device only (Alex, 27 Nov):**
  - The viewer's own list is kept in localStorage under one key, `trim-gift-planner:v1`. It never reads any other key.
  - It makes no API calls and never touches Supabase.
  - The example is never saved, and the page still works when storage is blocked.
- **The weekly figure:** the rest of the list (the planned amounts for people not bought for yet), divided by the weekly
  set-asides left before Christmas Day, rounded up to the penny.
  - While someone on the list has no amount yet, it uses what's left of the budget instead.
  - On and after the 25th, it shows how the season went instead.
- **Points to Special expenses:** the invite card explains that starring gifts as Special expenses keeps them out of the
  monthly budget, and that a special group shows their total in one place.
- **Ends with an invite request:** the same copyable message as the Leak Finder. It never links to signup.
- **The copy here is generated:** the source and its 28 tests live outside this repo, in Alex's
  `lead-magnets/christmas-gift-planner/` folder. Rebuild with its `tools/build-hosted.mjs`; never edit the copy here by
  hand.

### Payday Gap Planner: `/payday-gap/` (3 Dec 2026)

A free page for the long wait after an early December payday. Someone puts in the money in their account now, their
next payday and the bills still to go out before it. It shows one figure, what they can spend each day until payday,
plus a week's worth, the days left and the payday date, using the device's own date. It opens on a made-up example dated
from today, clearly labelled as one.

- **Where it lives:** static HTML in `client/public/payday-gap/index.html`, outside React and outside login. It's
  served the same way as the Leak Finder.
- **Runs entirely in the browser:** no API calls, no Supabase and no storage of any kind. The page says so:
  "Everything stays in this tab. Nothing is sent or saved."
- **The daily figure:** the money minus the bills, divided by the days left, rounded **down** to the penny so it never
  promises more than there is.
  - Days left counts today but not payday, like the pace line.
  - The weekly figure is the daily one × 7, shown only with 7 or more days left.
- **When the bills take everything:** a calm "Until payday £0 a day" in soft amber, never red. It offers to show the
  bills, and each bill has a "Move to after payday" tick that shows what moving it would free up.
- **Points to the pace line:** the invite card explains that Trim's pace line gives this number every day.
- **Ends with an invite request:** the same copyable message as the other two pages. It never links to signup.
- **The copy here is generated:** the source and its 28 tests live outside this repo, in Alex's
  `lead-magnets/payday-gap-planner/` folder. Rebuild with its `tools/build-hosted.mjs`; never edit the copy here by
  hand.

## Product features deferred (explicitly)

These were in the original vision but intentionally punted past MVP:

- **Weekly digest card** — Sunday summary with streak, XP, and a low-pressure tip.
- **Profile / achievements page** — badges screen once badges are awarded.

## Planned — Trim Premium (designed 2026-07-15, not built)

Full design: `docs/superpowers/specs/2026-07-15-bank-sync-and-billing-design.md` · build tasks: BUILD_PLAN.md Phase 8.

- **Automatic bank import (open banking, UK first via Enable Banking).** Users connect their bank by authenticating *at the bank* (Trim never sees credentials); booked card purchases flow in automatically. Imported transactions land in a "New from your bank" review inbox on Transactions — one tap ✓ confirms, tapping another category chip recategorises + confirms (3-tap rule holds). The first review of the day counts as the daily "log" for streaks/XP; bulk imports never award XP. Single-currency rule enforced: accounts in another currency are politely refused (no FX). Vietnam (and other uncovered countries): friendly "not available yet" messaging, manual logging stays great.
- **Trim Premium billing (Stripe).** Freemium: manual logging + gamification free forever; bank sync becomes the premium feature at ~£3.99/mo (or £29/yr) via Stripe-hosted Checkout + Customer Portal — card details never touch Trim. During the current testing phase sync is free for everyone (`PREMIUM_ENFORCED=false`); flipping to paid is a config change.
- **Naming rule:** this is "billing / plan / premium" in code and copy — "Subscriptions" already means the recurring-merchant detection feature.

## Planned — Phase 9 (designed 2026-07-17, not built)

Full design: `docs/superpowers/specs/2026-07-17-pln-privacy-history-pace-special-design.md` · plan: `docs/superpowers/plans/2026-07-17-phase9-pln-privacy-history-pace-special.md` · build tasks: BUILD_PLAN.md Phase 9.

- **Encryption at rest** — amounts, descriptions, notes, category/goal names, budget limits and Ask Trim chats encrypted (AES-256-GCM, per-user derived keys) so the operator can't casually read users' finances in Supabase. Honest limits documented in SECURITY.md when built.

## Dialog behaviour (shared, `client/src/components/ui/dialog.jsx`)

Every dialog is capped at `max-h-[92dvh]` with its **content** scrolling inside and the close (X)
button pinned to the dialog rather than the scroll area — so a tall dialog can always be both
completed and dismissed.

This was a real bug found on 2026-08-08: `DialogContent` is `position: fixed` with no height cap,
so any dialog taller than the viewport grew off the top *and* bottom with nothing scrollable and no
reachable buttons. Only QuickAddDialog had worked around it locally (`max-h-[94vh] overflow-y-auto`);
the category, reassign, budget, both savings and transaction-edit dialogs were all affected — the
emoji picker simply made two of them tall enough to expose it. Fixed once in the shared component.

`dvh` rather than `vh` deliberately: mobile Safari's `vh` counts the area behind the browser chrome,
which would put the footer buttons under the URL bar.

## Design direction

- **Dark mode default**, light-mode toggle. Persisted to `localStorage['trim-theme']`. Applied inline before React mounts (no flash).
- **Accent: deep emerald.** Dark mode `--primary: 158 64% 52%`, light mode `158 64% 32%`. Conveys money + "trim/healthy".
- **Feel:** Linear / Notion × fitness app. Clean, minimal, modern. Big type. Generous spacing on desktop, tight on mobile.
- **Never a pure-red error state for user behaviour.** Destructive UI (delete confirms, failed requests) can use `text-destructive` sparingly; spending overshoots use rose-400 as a soft warning, not an error.
- **Dates render dd/mm/yyyy** (en-GB) everywhere an absolute date shows; recent activity keeps the friendlier relative labels (Today / Yesterday / N days ago) inside the last week. Helper: `formatDate` in `client/src/lib/format.js` — don't hand-roll date strings.
- **Favicon / app icon:** white scissors on the emerald gradient square — `client/public/favicon.svg` (browser tab) + `apple-touch-icon.png` (iOS home screen). Keep them in sync with the in-app logo mark.

### Visual language (ambient depth + motion)

Trim layers a quiet, breathing visual system on top of the design tokens to feel less templated and more crafted. Defaults — don't undo them without a reason:

- **Ambient mesh background.** `<div class="mesh-bg">` plus two large drifting `animate-blob` orbs sit fixed behind the app (`App.jsx`). Light/dark each have their own `--mesh-1/2/3` palette.
- **Glassmorphic chrome.** Sticky header and the dashboard hero use `.glass` + `backdrop-blur`. Cards default to `bg-card/70 backdrop-blur` with a hairline `border-border/60`.
- **Hover lift.** Cards use the `.lift` utility — 2px translate + soft primary-tinted shadow on hover. Pair with `bg-card/70 backdrop-blur` for the standard "interactive card" treatment.
- **Gradient + shimmer progress bars.** All progress fills (level XP, budgets, savings goals, top categories, budget alerts) use `bg-gradient-to-r` with the `.shimmer-bar` overlay so they look alive while still loading.
- **Tabular numerals.** Money values use the `.nums` utility (`font-variant-numeric: tabular-nums`) so digits don't dance during count-ups or filtering.
- **Gradient text.** The `.text-gradient` utility (emerald → gold) is reserved for the wordmark and the hero balance / "this month" totals — don't sprinkle it on body copy.
- **Motion vocabulary** (defined in `tailwind.config.js`):
  - `animate-flame` on the streak icon — gentle flicker.
  - `animate-blob` on background orbs — slow drift.
  - `animate-float-slow` on empty-state emojis (🌱 🎯 🧾 ✨) — they bob.
  - `animate-ring-pulse` on the FAB's outer ring — draws the eye without nagging.
  - `animate-fade-up` (with stagger via `style={{ animationDelay }}`) for hero/section reveal on dashboard load.
  - `.sheen-mask` runs a slow diagonal sheen across the hero card.
  - All motion is suppressed under `prefers-reduced-motion: reduce`.
- **Hero balance card.** The Dashboard opens with a single wide gradient-bordered card that animates the net balance up from 0 (`useCountUp` in `Dashboard.jsx`). In/Out chips sit alongside; the small Streak / Shields / Logs cards moved underneath. Avoid going back to a 3-up uniform stat grid — it's the main thing that made the page feel AI-templated.
- **Quick-Add category chips** lift on hover and reveal a soft glow in the category's own color so the grid feels alive even before tapping.

## Money model

- **Single currency per user** (GBP / USD / AUD / VND / PLN), stored on `user_stats.currency`.
- **No FX** — switching currency only changes display units (locale + symbol).
- Server validates `amount` as positive, finite, ≤ 1,000,000,000.
- **All money is entered through `client/src/components/ui/money-input.jsx`** (Phase 10 A1) — `type="text"` + `inputMode="decimal"` with our own sanitiser, never `type="number"`. A number input reports `''` from `.value` for any string that isn't yet a complete number, so a controlled React field silently ate the decimal point the moment it was typed, and rejected a comma outright. That made decimals **impossible on a phone in a comma-decimal locale** — which is exactly Alex's, since PLN formats as `pl-PL`. The sanitiser accepts digits and one separator, normalises `,` → `.`, keeps the `"12."` intermediate state alive, and clamps to 2 decimal places (0 for VND, which `formatMoney` renders without minor units). All seven money fields use it.
- **What "your total budget" means lives in one place**, `server/lib/overallBudget.js` (Phase 10 A5). An overall budget, when set, *is* the total and every category counts toward it; with none set it falls back to the sum of the monthly category budgets measured against budgeted-category spend only. `projections.js`, `affordability.js` and `budgets.js` all read from it — previously each answered independently and two of them disagreed on the same Dashboard screen.
- **Special-expense groups never touch budget math.** Groups are a label on spending that is already excluded from budgets via `server/lib/special.js`. Deleting a group is `on delete set null` — the spending survives, ungrouped. Un-starring a transaction clears its group (and drops it from that group's total) rather than being rejected.
- **Special expenses are opt-in and dormant when off** (`user_stats.special_expenses_enabled`, `transactions.is_special`) — when enabled, flagged expenses are excluded from budget bars, projections, affordability and wins math, but always counted in hero cash-flow, the transaction list and analytics (which get their own `special` bucket, and — on Analytics — a page-wide chip that subtracts it everywhere at once). The exclusion logic lives in one place, `server/lib/special.js`.

## How a future session should apply this

- Every new feature / component / copy string goes through the three-tap, celebrate-loudly-fail-quietly, playful-tone filter.
- Streak/XP/shield values live in one file (`server/lib/gamification.js`). Don't duplicate.
- Always read currency from `preferences`; never hardcode.
- If unsure about a new architectural choice (styling, libraries, schema), ask the user before picking a default.
