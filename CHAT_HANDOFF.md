# Chat Handoff — updated 2026-11-18 (TRIPS + ROUND 2 LIVE; encryption still off)

## DUAL-AGENT BATON  (both models: update this the MOMENT you finish work)
- Latest (7 Dec): **VND is now an expense currency, converting to GBP automatically** (BUILD_PLAN Phase 22).
                  **LIVE**: trim-api `trim-789ss1btc…`, then client `trim-budget-7ea8i6x69…` (`main` at `1f05491`).
                  - **What changed:** server (`/api/fx` gets VND pairs from ExchangeRate-API's free feed, since the
                    ECB has no dong rate) and client (VND in the currency list, plus the feed's required credit).
                    No migration.
                  - **Rollback:** promote trim-api `trim-2l68yz48s…` and client `trim-budget-2jpm5b7an…`.
                  - **Up next, Alex:** log one real dong expense and compare the £ figure with his bank.
                  - Single-model change (Claude Code); not red-teamed.
- Latest (3 Dec): **the public Payday Gap Planner is LIVE** at https://trim-budget.vercel.app/payday-gap/
                  (BUILD_PLAN Phase 21).
                  - **What changed:** a static page only, with no server change and no migration. It stores nothing
                    (see SECURITY.md, the third `innerHTML` exception). Client deploy `trim-budget-2jpm5b7an…`.
                  - **Rollback:** promote client `trim-budget-gn6bldvl2…`.
                  - **The copy here is generated** from its source outside this repo; never edit it by hand.
- Earlier (2 Dec): **the Leak Finder's three small labels are now 12px or more** (BUILD_PLAN 19.3–19.4).
                  - **What changed:** CSS only. Client deploy `trim-budget-gn6bldvl2…`.
                  - **Rollback:** promote client `trim-budget-bwcts75ga…`.
- Earlier (27 Nov, late): **the public Christmas Gift Planner is LIVE** at https://trim-budget.vercel.app/gift-planner/
                  (BUILD_PLAN Phase 20).
                  - **What changed:** a static page only, with no server change and no migration. It stores the
                    viewer's list in one localStorage key, `trim-gift-planner:v1` (see SECURITY.md). Client deploy
                    `trim-budget-bwcts75ga…`.
                  - **Rollback:** promote client `trim-budget-6mo6rcsra…`.
                  - **The copy here is generated** from its source outside this repo; never edit it by hand.
- Earlier (27 Nov): **the public Leak Finder page is LIVE** at https://trim-budget.vercel.app/leak-finder/
                  (BUILD_PLAN Phase 19).
                  - **What changed:** a static page only, with no server change and no migration. Client deploy
                    `trim-budget-6mo6rcsra…`.
                  - **Rollback:** promote client `trim-budget-omr3vq6v9…`.
                  - **The copy here is generated** from its source outside this repo; never edit it by hand.
                    Everything below is unchanged.
- Current stage:  **Trips round 2 is LIVE (18 Nov):** category budgets inside each city ("Budget each city by
                  category") and the Special panel led by this month's spend, every group and keep-out trip listed at
                  its all-time total. 017c applied (Supabase migration `trip_city_budgets`), `main` pushed, trim-api
                  `trim-2l68yz48s…` then client `trim-budget-omr3vq6v9…` deployed, each checked (BUILD_PLAN 18b.7).
                  **Encryption (9.5) is still OFF** and its runbook is unblocked: 017c needed no edit to 018/018a/019.
- Up next:        **Alex** — the logged-in check (round-2 checklist section 6: close and reopen the app first), and
                  whether archiving a trip should turn Special on. Then, when he wants it, encryption runbook Step 1.
- Rollback:       promote the 17 Nov trim-api and client deployments in Vercel; LEAVE 017c in place.
- Model A is:     Claude Code. Independent review by `code-reviewer` (Codex unavailable for security work).
- Last actor did: Claude Code, 2026-11-18 — built round 2 (live DB re-checked with his yes: 0 trips existed), clicked
                  through in the real app, red-team pass (FAIL, 2 P1 + 1 P2 + 4 P3, all fixed and pinned, BUGS-FIXED
                  2026-11-18), then shipped it on his "Deploy now": 017c, push, API, client, live checks.
- Last red-team:  2026-11-18 FAIL (0 P0, 2 P1 reproduced) → fixed, each fix re-run by its reproduction; not yet
                  re-attacked by an independent agent (Alex chose to deploy instead).
- Not verified:   a logged-in run with real data, and the routes against real PostgREST.
- Noted, not fixed: older routes still use the loose id check `/^[0-9a-f-]{36}$/i` (36 dashes pass, then a generic
                  500); `?q=` search text sits in URLs that the error log records. Both pre-date trips.

## Requested 17 Nov — LIVE since 18 Nov (the durable record of the ask)
Alex's words: "I still don't see the trips feature, and trips are special expenses, and within each trip I want
to be able to set a budget for each city on the trip and category" · "I also want the special expenses total to
be for every new month, while the dropdown shows the different special expense groups and totals so I can see
the whole breakdown. And the trips will go into this dropdown and into special expenses"
His answers to the follow-up questions:
1. **Budgets inside a trip: "Do both and give me the option to toggle the simple version on and off".** Keep
   city budgets and whole-trip category budgets (live today), add category budgets inside each city, with a
   switch between the two. Still open for the plan: is the switch per trip, and how does it behave in Simple
   mode? (`TripEditor.jsx` hides category budgets in Simple mode today.)
2. **"Show trips under Special".** Trips stay on their tab and are also listed in the Dashboard's Special panel.
3. **Special panel: "All-time totals only"** for the rows. The header becomes **this month's** special spend,
   resetting on the 1st (today it's the lifetime sum of group totals). Each group and each trip is a row with
   its **all-time** total, so the rows won't add up to the header. That's chosen, so label it clearly.
4. **"Keep the switch, on by default"**: "Keep this trip out of my monthly budget" stays.
"Not visible" was checked: Trips is the 4th nav item, fully visible at 375px, with no flag hiding it and no
service worker. Most likely a stale open tab or home-screen app; not confirmed with Alex yet.

## Goal
Alex (13 Oct): (1) trips with a set budget per category and per city; (2) "I don't see a way to mark a
transaction as a subscription myself." 1 Nov: asked for the steps to move forward, then "You can't do and
check everything for me?" → "Yes, do it all" — so Claude ran the database steps and the deploy itself.

## Current state
**Phase 17 — LIVE** at https://trim-budget.vercel.app.
- **Database:** 017a applied as Supabase migration `subscription_tracking`. Before: two CHECKs (amount;
  interval monthly/weekly), `recurrences` had **0 rows**. After: `recurrences_amount_check`,
  `recurrences_interval_check` (now with `annual`), `recurrences_next_run_required`; `auto_log` boolean
  NOT NULL default true; `next_run_at` nullable; still 0 rows, so no existing data changed.
- **Nightly job:** its own select (`cancelled_at is null and auto_log = true and next_run_at <= …`, with the
  full column list) ran clean against the live schema, so the 03:00 UTC cron cannot fail on the new column.
  The "check the logs next morning" step from the 16 Oct checklist is no longer needed.
- **Code:** live code = `main` at `895ec39` (later commits are handoff notes only), and `origin/main` matches.
- **Pushing:** on 3 Nov `git push` failed because git's osxkeychain helper returned -128 in the Claude session.
  Alex then said "Use my gh login", so the fixes and this note were pushed with `gh auth git-credential`, set
  per command; git's saved config is unchanged. If it recurs, ask him again: that OK isn't a standing rule.
- **API (3 Nov):** trim-api deployment `trim-o3f5huyc9…` (adds `current_amount: 0` to `POST /api/goals`) — `/api/health`
  200 (fresh uptime), `/api/goals`, `/api/subscriptions` and `POST /api/transactions/parse` 401 without login. Encryption
  env vars still absent. Not verified: creating a goal while logged in (Savings → New goal).
- **Client (3 Nov):** `trim-budget-d5x19bctp…` aliased to trim-budget.vercel.app; bundle `index-CXu4igOF.js`
  contains `effectiveLimit` and " a week" (0 before), and still points at trim-api-jade.
- **Rollback, if ever needed:** to undo only the goals fix, promote trim-api `trim-rly8wvq7h…`. Otherwise promote trim-api `trim-375ms327g…` and client
  `trim-budget-8liqaliub…` (the 1 Nov builds). To go back before Phase 17: `trim-8bxbhdwgr…` and
  `trim-budget-566fimvrc…`. LEAVE 017a in place either way (the old API works with it).
- **Not verified:** any logged-in click-through with real data (Claude can't sign in): Phase 17, the weekly
  budget card, and pre-dated Simple-mode Quick Add. All were checked against `dev:mock` and the live bundle.
- Alex has **no Repeat-this items** in the live DB, so "Logs itself" tags won't show until he makes one.
- Known limit (documented, not fixed): after a >30% price rise, unattached new-price charges can form a
  second detected row until attached.

**Phase 18 — trips:** spec `docs/superpowers/specs/2026-10-13-trips-design.md` (+ PDF). Plan and the pure
date/money logic are on `claude/confident-northcutt-6cd9f9` (not merged, nothing visible in the app yet). Its
session is waiting for Alex's answers; see that session, not this file, for the questions.

## Key decisions (and why)
- **Claude ran the production SQL this time**, because Alex said "Yes, do it all" in chat; with that
  approval the auto-mode guard allowed the reads and the migration (it had blocked a read on 16 Oct).
  **No blanket "always allow execute_sql" rule was added** — it can't tell a count from a delete.
- **`apply_migration`, not raw SQL**, because every earlier migration (monthly_limit … user_timezone) is
  recorded in Supabase's migration list that way.
- Phase 17 design decisions stand: track only (never auto-logs); ask before attaching; one note, one kind;
  tracked amount/last/next derived, never stored; 017a sorts before 019; 012/018/018a/019 stay unapplied.

## Files that matter
- `docs/superpowers/specs/2026-10-13-subscription-marking-design.md` ("As built" first) + PDF
- `docs/superpowers/specs/2026-10-13-trips-design.md` + PDF — the next feature
- `server/lib/subscriptionMatch.js`, `server/lib/subscriptionRows.js`, `server/routes/subscriptions.js`,
  `server/routes/transactions.js`, `client/src/components/SubscriptionMarker.jsx`
- `BUGS-FIXED.md` (read before coding), `BUILD_PLAN.md` 17.11 (shipped) and Phase 18

## Next steps (in order)
1. **Alex — logged-in check at https://trim-budget.vercel.app:**
   Transactions → pencil on any expense → **Subscription** section → "This is a subscription";
   Subscriptions → **Add a subscription**; Quick Add with "Repeat this" ticked still saves; a weekly budget
   on **Budgets** reads "£X a week" and "of £Y this month", and its left/over agrees with the bar.
   Report anything odd (a screenshot is ideal).
2. **Phase 18 trips** continues in its own session once Alex answers. Before merging, sync with `main`.
3. Unmerged branches `claude/affectionate-shirley-83720f`, `claude/phase-10-batch-a`,
   `docs/task-6.12-spec-unbuilt` are kept on purpose (their features shipped other ways; see older notes).

## Bugs filed 13 Oct (the task cards EXPIRED unstarted — task cards last 7 days, this list is the durable record)
1. ✅ **Fixed and live 3 Nov** — weekly budget card's of/left/over now use the month-scaled `effectiveLimit`.
2. ✅ **Fixed and live 1 Nov** — Simple-mode Quick Add dropped Special / Repeat on pre-dated adds.
3. ✅ **Fixed, on `main` 3 Nov** — backfill skipped half-encrypted rows (it was real). Not yet run on a real
   database; the runbook PDF still needs regenerating after trips merges.
4. ✅ **Fixed and live 3 Nov** — AI parse route now reads categories through the codec.
5. **Partly fixed 18 Nov: stale docs.** The "category tap auto-submits" line in FEATURES.md and the matching
   comment in `QuickAddDialog.jsx` now say two taps. Not yet checked: the rest of the 13 Oct brief, such as
   "No FX" (true only for the base currency), the detector description, and ARCHITECTURE's schema list. Docs-only.

## Known flaky test — a FALSE ALARM, don't chase it (found 3 Nov)
**Symptom:** roughly 1 `npm test` run in 25 fails a random route test with `404 !== 200` and a `null` body (seen
twice in about 50 runs; the one captured was `[phase=dual] PATCH: changing expense↔income…`). A re-run passes.
**Cause:** `test/helpers/routeHarness.js:197` calls `app.listen(0)`, which binds all addresses. macOS can then
hand it a port another app already holds on 127.0.0.1 (Cursor holds two here), and the more specific address
wins, so the request never reaches the test's server. Proven: with two of my own processes, the 127.0.0.1 one
answered; `listen(0)` was handed one of Cursor's ports 1 time in 6,000. Inferred, not observed: that Cursor sent
the 404 (no request was sent to it). The route's own 404s are JSON, so a `null` body isn't the route.
Not a product bug, and it can't happen on Vercel. **FIXED 17 Nov:** the harness now binds
`app.listen(0, '127.0.0.1', …)`. Proof and details are in BUGS-FIXED.md (2026-11-17). If a stray 404
ever comes back, investigate it properly: it isn't this one.

**DECIDED 1 Nov — trips first** (Alex: "Trips first"). The trips spec edits the UNAPPLIED 018/018a/019
in place, so encryption runbook Steps 1–4 (which apply 012/018/018a) wait until trips is merged and
deployed.

## Open questions for Alex
- Delete the unused `SUPABASE_JWT_SECRET` line from `server/.env`? (pending since 13 Oct)
- (Carried from 23 Sep) repo public? account-deletion path? rotate service-role key? `RECOVERY.md`?

## How to resume
Trips has its own session; continue it there. Otherwise start a new session in this folder and say:
"Read @CHAT_HANDOFF.md and continue with next step 2."

## Previous sessions

### 2026-10-14 → 16 — Built Phase 17 on a branch, three review rounds, deploy-guard GO
- Built subscription marking (Transactions edit → "This is a subscription"; Subscriptions → "Add a
  subscription"; Quick Add asks). Track only. Review rounds found 5 → 9 → 5 confirmed issues, all fixed
  ("one note, one kind" enforced on every path; marker state derived — BUGS-FIXED shapes #7, #8).
- 722 server tests; every flow clicked through against `npm run dev:mock`. deploy-guard: GO provided 017a
  goes in before the API. Live-DB read was blocked for Claude that day, so the steps were left to Alex
  (`docs/2026-10-16-phase17-deploy-checklist.pdf`) — Claude did them on 1 Nov instead.

### 2026-10-13 — Designed subscription marking and trips
- Explored the code with 4 readers; designed both features with Alex section by section; wrote both
  specs; 3-lens red teams plus verification rounds; stopped per the validator-loop rule; PDFs; filed 5
  side-task bugs. Decisions are carried in "Key decisions" above.


### 2026-09-23 — Security audit of Trim, LifeChat and Morning Briefing (DONE, DEPLOYED)
- No key leaks, no data leaks. Fixed P1 (open signup → `ALLOWED_EMAILS` allowlist, fail-closed at
  boot, 403), P2 (`/api/ask` cap counted in Postgres, since in-memory limits don't survive
  serverless), and 9 P3s. All committed and deployed 23 Sep (`a4a30ee`…`3236ab0`, BUILD_PLAN 16.5).
- Full report kept **outside** the public repo: `../SECURITY-AUDIT-2026-09-22.md` / `.pdf`.
- Still-open decisions from it: repo public?; account-deletion path; service-role key rotation;
  `RECOVERY.md`; client major bumps (vite 8, react-router-dom 7 — judged not urgent); recover
  `rls_auto_enable()`'s body into the migrations folder; LifeChat's Supabase project was paused.

# Previous session — 2026-09-23 (Phase 15 Analytics chip SHIPPED AND LIVE)

## Goal
Alex reported: on Analytics, flipping incl./excl. special expenses left **last month's numbers
unchanged** — and with them the chart, the category bars and the history table. He wanted one
toggle to move every figure on the page.

## Current state — DONE, DEPLOYED AND VERIFIED LIVE

**The real bug was not the code. A complete, correct fix already existed and had never shipped.**
It was written 2026-09-05, ticked ✅ in BUILD_PLAN, and left **uncommitted in the working tree for
17 days**; `main`'s last commit was 2026-08-19. Alex kept seeing the bug because nothing had reached
`main` or Vercel. Diagnosed in two commands by fetching the live bundle and grepping it — the new
chip's strings and the new API fields appeared **0 times**.

Shipped 2026-09-23: commit `15dd560` -> pushed `b871ef8..15dd560` -> **both** Vercel projects
deployed (`trim-api` first, then `trim-budget` — see Key decisions).

Evidence, observed rather than assumed:
  - `cd server && npm test` -> **459 passed, 0 failed**
  - `cd client && npm run build` -> **PASS**
  - `vercel env ls production` on `trim-api` -> `ENCRYPTION_PHASE` and `DATA_ENCRYPTION_KEY` still
    **absent**, so the 9.5 codec stays inert and the unapplied migrations stay irrelevant. Re-checked
    before deploying, not assumed.
  - Live after deploy: `/api/health` **200**; `/api/analytics` **401** (auth intact); client **200**,
    login screen renders, **no console errors**.
  - Live client bundle changed `index-DzoT22hD.js` -> `index-QlQ5k1Pj.js`, and every marker that was
    0 before is now present: `out of every figure on this page`, `deltaPctExclSpecial`,
    `topCategoriesExclSpecial`, `Applies to every figure on this page`.

**UI proof before shipping.** An agent has no Supabase login, so the real `pages/Analytics.jsx` was
rendered with the TanStack cache pre-seeded from the mock API's actual payload. One click moved
every figure:

| | incl. special | excl. special |
|---|---|---|
| Average month (6m) | £678.65 | £638.65 |
| This month | £1,647.36 | £1,467.36 |
| **Last month** | **£1,543.47** | **£1,303.47** |
| Change | +6.7% | +12.6% |
| Top categories | Rent, **Shopping £274.49**, Bills, Groceries, Food | Rent, Bills, Groceries, Food, **Shopping £94.49** |
| History — Aug spent / net | −£1,543.47 / £906.53 | −£1,303.47 / £1,146.53 |
| History — Sep spent / net | −£1,647.36 / £802.64 | −£1,467.36 / £982.64 |

Also verified: the choice survives a reload (`trim:avgIncludeSpecial`), and with the pref **off** —
even with a remembered "excl." choice — there is no chip, no amber note, no star column and every
figure is all-in, exactly as Phase 9.2 promises.

**Still Alex's to do:** a logged-in click-through on the live site. Claude cannot sign in, so
everything above is proven against the mock payload and the deployed bundle, not against his real
Supabase data.

## Key decisions (and why)
- **Server deployed BEFORE client**, reversing the deploy skill's usual client-then-server order.
  The new client reads `mom.deltaPctExclSpecial` / `topCategoriesExclSpecial`, which the old API did
  not send — client-first would have left the toggle half-working (change % showing "—", categories
  not reordering). Server-first is harmless: the old client ignores extra fields.
- **The page owns the toggle, not the card.** The chip was `AverageMonthCard`'s own `useState`, so
  nothing else could see it. Ownership moved up to `pages/Analytics.jsx` and is passed down, the way
  `Dashboard.jsx` owns `trim:heroIncludeSpecial`.
- **The localStorage key kept its old `trim:avgIncludeSpecial` name** even though it is no longer
  about the average — renaming it would silently reset a choice Alex had already made.
- **Both bases are served in one response**, so flipping never refetches. `topCategoriesExclSpecial`
  is its **own** top five rather than a filter of the incl. list, because removing special spend can
  change *which* five categories are on top.
- **The percentage is computed only on the server**, on both bases, so the change can never disagree
  with the two figures beside it.
- **`BUGS-FIXED.md` created** — the ledger Alex's global CLAUDE.md requires and this project never
  had. It records "done but not shipped" as a recurring failure shape alongside "one number, two
  definitions" and "route and mock disagree".

## Files that matter (this session)
- `client/src/pages/Analytics.jsx` — **owns the chip.** Anything added to this page later must read
  its `excluding` flag rather than inventing its own.
- `client/src/components/AverageMonthCard.jsx` — now *reads* `includeSpecial` as a prop; its own
  toggle is gone. The 3m/6m/12m window stays local (it changes nothing outside the card).
- `client/src/components/MonthlyHistory.jsx` — Spent and Net follow the chip; the Special column
  keeps showing the slice either way, so while excluding it reads as "what was taken out". Which
  months are listed is measured on the all-in figures, so the list never grows or shrinks.
- `server/routes/analytics.js` — serves both bases.
- `server/scripts/devMock.js` — mirrored, **and** its `pctChange` now rounds to 1dp like the route
  (it used 2dp, so dev read `+12.57%` where production read `+12.6%`).
- `server/test/helpers/dashboardAnalyticsRouteSuite.js` — 3 new tests × 3 encryption phases
  (450 -> 459). They assert the excl. side genuinely *differs*; a test that only checked the new
  fields exist would pass on a response that echoed the incl. numbers back.
- `BUGS-FIXED.md` — **NEW.** Read before writing or reviewing code here.

## Next steps (in order)
1. **Alex: log in to https://trim-budget.vercel.app, open Analytics, flip the chip** beside the
   heading and confirm last month moves with everything else. This is the only unverified step.
2. Nothing else is pending on Phase 15.
3. **Phase 9.5 Part A, whenever Alex wants it** — the four manual steps, unchanged since
   2026-08-19. See "WHAT ALEX DOES NEXT" in the previous-session block below and
   `docs/PHASE-9.5-PART-A-RUNBOOK.md`. Nothing about them changed today.
4. Three branches remain deliberately unmerged and are NOT forgotten work — their features shipped
   by other routes: `claude/affectionate-shirley-83720f`, `claude/phase-10-batch-a`,
   `docs/task-6.12-spec-unbuilt`.

## Open questions for Alex
- **None blocking on Phase 15.**
- The 9.5 open questions below are unchanged and still Alex's call.

## How to resume
Start a session in this folder and say: "Read @CHAT_HANDOFF.md and continue with next step 1."

---

# Previous session — 2026-08-19 (Phase 9.5 Part A) — PENDING WORK, not just history
The four manual steps below are still outstanding. Everything in this block is carried forward
unchanged; only its baton has been demoted, since the current baton is at the top of this file.

### Baton as it stood on 2026-08-19 (superseded by the block at the top — kept for the 9.5 record)
- Current stage:  **stage 4 BUILD — Part A is CODE-COMPLETE. The WHOLE sweep is MERGED AND DEPLOYED
                  (batch 1 `e9dfbc4`, batch 2 `62ab15f`, both 2026-08-19). No code work remains in
                  Part A. What is left is Alex's four manual steps — see "WHAT ALEX DOES NEXT".**
- Model A is:     Claude Code (build + revise). Model B / verifier: **Codex — CURRENTLY UNAVAILABLE**
- Last actor did: Started Part A. Built the query-boundary codec (`lib/encryptionCodec.js`) and swept
                  the first TWO routes through it. Added a reusable route-test harness that mounts
                  the REAL router on Express and speaks HTTP to it over a fake PostgREST, and proved
                  both routes return **byte-identical JSON at all three phases** (off/dual/enc).
                  `routes/transactions.js` is the one that tested the design hardest — three
                  encrypted columns, the merchant blind index, a second encrypted table written in
                  the same request, and the derived foreign-currency amount — and it needed no
                  change to the codec. `goals.js` and `wins.js` followed. Suite **244 -> 353**,
                  client build PASS. **4 of ~15 route files swept — a mergeable batch.**

### BATCH 2 MERGED AND DEPLOYED 2026-08-19 — Part A's route sweep is fully live (and still inert)

`phase-9.5-part-a-batch-2` merged to `main` as `62ab15f` (`--no-ff`, matching batch 1) and `trim-api`
deployed from it. **The client was untouched, so only the API was deployed.**

Batch 2 carried the remaining eleven files: `dashboard`, `analytics`, `affordability`, `projections`,
`specialGroups`, `subscriptions`, `ask`, `lib/askContext.js`, `me`, `categories`, and
`lib/runRecurrences.js` (the 03:00 cron). **No migration file and no dependency change** — checked
before merging, which also means `pg`/`embedded-postgres` did not ride along into the deploy.

Evidence, all re-run on `main` after the merge rather than taken from the branch:
  - `cd server && npm test` -> **450 passed, 0 failed** (the 13 real-PostgreSQL barrier tests ran too)
  - `cd client && npm run build` -> **PASS**
  - `vercel env ls production` on `trim-api` -> **`ENCRYPTION_PHASE` and `DATA_ENCRYPTION_KEY` are
    both absent.** This is the single fact that makes the deploy inert; it was re-checked, not assumed.
  - Live after deploy: `/api/health` **200**; `/api/dashboard`, `/analytics`, `/subscriptions`,
    `/categories`, `/me`, `/ask`, `/affordability`, `/projections`, `/special-groups`,
    `/transactions`, `/budgets`, `/goals`, `/wins` all **401**; client **200**.

**What that verification does and does not prove.** The 401s prove every swept module imports and the
auth middleware runs — not that the queries return correct data for a logged-in user. That is covered
by the 450 tests at all three phases, and at phase `off` the codec is identity functions, so no
behaviour should have changed. A logged-in click-through is still Alex's to do; Claude cannot sign in.

**Still not independently verified.** Claude Code built batch 2 and Claude Code checked it, which
breaks the dual-agent invariant. Merged on Alex's explicit decision (2026-08-19), the same call he
made for batch 1, because Codex remains unusable on this branch. If Codex ever becomes available,
Part A is still worth a VERIFY pass — ask it as ordinary feature code, not as security machinery.

### WHAT ALEX DOES NEXT — the four manual steps, in order
**Follow `docs/PHASE-9.5-PART-A-RUNBOOK.md`** (PDF beside it) — it expands each step below into the
exact command or dashboard click, a verification, and an undo. Every figure in it was checked against
the live database on 2026-08-19: migrations 012/018/018a have NEVER been applied (0 `_enc` columns,
0 blind-index columns, 0 barrier triggers), and the database holds 7 users / 267 rows / 159
transactions / 85 categories. A pre-flight snapshot was taken to
`~/Trim-backups/trim-data-2026-08-19T05-15-52-043Z` via the new `server/scripts/snapshot-data.mjs`.

None of these are code, and none of them can be done by a model (AGENTS.md reserves the key to Alex):
  1. Generate and **back up** `DATA_ENCRYPTION_KEY`. Losing it loses the data once 019 runs.
  2. Apply migrations **012, 018, 018a** in Supabase (additive and reversible).
  3. Set **`ENCRYPTION_PHASE=dual`** in Vercel on `trim-api` and redeploy. Every write then writes
     plaintext AND ciphertext.
  4. Run **`node scripts/encrypt-backfill.mjs`** to encrypt the rows that already exist.
At the end of those four, financial data is encrypted with the plaintext still beside it — nothing
irreversible has happened. **Part B (migration 019, the drop) can wait months**, and must not run
until the parked cutover machinery gets an independent review.

### DEPLOYED 2026-08-19 — and what that did and did not do
`main` now carries Part A's first four routes, and `trim-api` was deployed from it
(commit `e9dfbc4`). The client was unchanged, so only the API was deployed.

**It shipped INERT.** `ENCRYPTION_PHASE` is not set in Vercel — verified with `vercel env ls` before
merging — so it resolves to `off`, where `selectFor`/`encodeWrite`/`decodeRow` are identity
functions. No `_enc` column is touched, which is why no migration was needed. **Nothing in the
database is encrypted and `DATA_ENCRYPTION_KEY` is still unset.**

Verified live: `/api/health` 200; `/api/budgets`, `/api/transactions`, `/api/goals`, `/api/wins` all
401 (auth intact, not 500); client 200.

The parked, unverified cutover machinery rode along to `main`. It is inert — no route imports it and
migrations are files until applied — but it IS on main now. The rule stands: **independent review
before migration 019 is ever run.**

### Part A — THE ROUTE SWEEP IS COMPLETE (2026-08-19)
Every file that queries an encrypted table now goes through the codec, verified by an audit that
reads `.from('…')` out of every file in `routes/` and `lib/` and checks it against the registry:

    13 routes + lib/askContext.js + lib/runRecurrences.js  -> swept
    lib/defaultCategories.js, lib/merchantMemory.js        -> phase-aware directly (predate the codec)
    lib/userZone.js                                        -> reads `timezone` only, nothing encrypted

Suite **450**, client build PASS, every route + the cron imports cleanly at all three phases.

**What remains before encryption can actually be switched on** — none of it code:
  1. Alex generates and backs up `DATA_ENCRYPTION_KEY` (only he may; AGENTS.md).
  2. Apply migrations 012, 018, 018a (additive, reversible).
  3. Set `ENCRYPTION_PHASE=dual`, redeploy, let it run — every write then writes both columns.
  4. Run `node scripts/encrypt-backfill.mjs`.
  5. **Part B only:** the gate, the barrier, migration 019. The parked machinery MUST be
     independently reviewed first — see the PARKED note above.

### Part A progress — the route sweep
- **Done:** `lib/blindIndex.js` (extracted from the backfill), `lib/encryptionCodec.js` +
  `presentRow` (27 tests), `test/helpers/routeHarness.js` + per-phase route suites,
  **`routes/budgets.js`**, **`routes/transactions.js`**, **`routes/goals.js`**, **`routes/wins.js`**,
  **`routes/dashboard.js`**, **`routes/analytics.js`**, **`routes/affordability.js`**,
  **`routes/projections.js`**, **`routes/specialGroups.js`** and **`routes/subscriptions.js`** swept,
  each with a route suite run at all three phases. Suite **425**. Routes 1-4 are merged and deployed;
  5-10 are on `phase-9.5-part-a-batch-2`.
- **`subscriptions.js` is the only route the codec could not finish alone**, and the pattern is worth
  copying if another ever needs it. `subscription_overrides.merchant_key` is encrypted AND is the
  primary key, which migration 019 moves onto `merchant_key_hmac` — so the equality lookup and the
  upsert's `onConflict` target both have to follow the phase. Two small helpers at the top of the
  file (`whereMerchantKey`, `MERCHANT_KEY_CONFLICT`) do that; `encodeWrite` fills the hash in by
  itself because the registry declares it. Getting it wrong is SILENT: the lookup finds nothing and
  the upsert inserts a duplicate instead of updating, losing the user's dismissal. RED-checked — with
  a phase-blind lookup, `off` still passes and `enc` fails two tests.
- **Decode the RESPONSE too, not just the query.** `specialGroups.js` POST/PATCH built their JSON as
  `{ id: data.id, name: data.name }` straight off the query result. Sweeping the `select` was not
  enough — at phase `enc` the response carried `name: undefined`. This was the FIRST failure that
  differed by phase rather than being a wrong test expectation, and the three-phase suites are what
  caught it.
- **`select('*')` needs no `selectFor`, only a decode.** `*` returns the `_enc` column too, so
  `decodeRow` fills the plaintext name back in. `dashboard.js` reads `user_stats` that way and then
  returns `stats.monthly_limit` — without the decode that was `Number(undefined)` = NaN, served as
  the user's monthly cap with nothing throwing.
- **A lesson from `wins.js`, worth repeating on every remaining route:** adding the decode block is
  only half the job — five downstream reads still used the raw `*Res.data`, which at phase `enc`
  would have been `undefined` and turned every total into NaN. After sweeping a route, grep it for
  the original result variables and make sure nothing still reads them.
- **Next, in rough order of risk:** `routes/ask.js` + `lib/askContext.js`,
  `lib/runRecurrences.js` (the 03:00 cron — it INSERTs transactions and MUST go through the codec),
  and the remaining reads in `routes/categories.js` / `routes/me.js`.
- **The pattern to copy** is `routes/budgets.js`: keep the route's own column list as a constant,
  wrap reads in `selectFor(...)` + `decodeRows(...)`, wrap writes in `encodeWrite(...)`, and return
  through `presentRow(...)` so no ciphertext or `user_id` can reach the client. Then add a
  three-phase route suite like `test/routeBudgets.*.test.js`.
- **`npm test` now needs `--experimental-test-module-mocks`** (already in package.json) because the
  route suites swap `lib/supabase.js` for a fake.

### ⚠️ PARKED AND UNVERIFIED — do not treat as blessed
Codex refused to display output for this branch twice on 2026-08-19: **"This content can't be shown
— we take extra caution with cybersecurity requests."** It is a false positive (this is defensive
work on Alex's own app), but it makes Codex unusable as the verifier for the cutover machinery, and
rewording the request did not help.

So **REVISE #4 (commit `b4d5987`) HAS NEVER BEEN INDEPENDENTLY VERIFIED.** Specifically unreviewed:
  - the fail-closed branch in `018a` (`if not found or is_engaged is null`),
  - the database-owned `generation` continuity counter and the gate's use of it,
  - the rewritten conditional/self-healing category repair,
  - `lib/merchantMemory.js` (new production read path),
  - the documentation corrections.
Rounds 1-3 *were* reviewed by Codex. Round 4 was not.

**Why it is safe to park:** the gate and the barrier are used at exactly ONE moment — running
migration 019. Nothing in Part A touches either. Nothing is merged, nothing is deployed, and no
migration has been applied to any database. The unverified code is inert.

**BEFORE MIGRATION 019 IS EVER RUN, this machinery must get an independent review.** That is the
condition of parking it. Do not let a later session read "220/244 tests pass" as a substitute.

### Part A / Part B — the split, now DECIDED (2026-08-19)
Four verification rounds found real defects, but four and a half of the last five were in machinery
added *during* the loop rather than in the feature it protects (table below). The way out is to stop
treating one irreversible step as inseparable from the feature:

- **Part A — everything reversible. THIS IS THE CURRENT WORK.** Apply 012/018/018a, generate the key,
  build the dual-write route sweep, run the backfill. At the end, financial data is encrypted in the
  `_enc` columns *and the plaintext is still beside it*. No irreversible step anywhere, so it needs
  neither the gate nor the barrier. This is also where all the remaining work is.
- **Part B — the one destructive step.** Migration 019. Can wait months. When it happens: take a
  backup, **verify it restores**, then drop. A restorable backup covers every failure mode the gate
  tries to prove away — including the concurrency ones — because a bad drop is simply restored and
  retried. The gate becomes a pre-flight sanity check rather than the sole authorisation.

- Last verdict:   **FAIL (Codex RE-VERIFY #3, at `a75c095`)** — all five findings fixed in `b4d5987`,
                  which is unreviewed. DO NOT merge, deploy, or apply migrations 012/018/018a/019
                  without a fresh decision.
- Last red-team:  n/a — stage 6 not reached.
- Handoff log:
  - 2026-08-11 Claude Code: Phase 12b + 13 + 14, migration 017, DEPLOYED
  - 2026-08-12 Claude Code: third validation sweep — CLEAN. Repo cleanup. No code change.
  - 2026-08-18 Claude Code: 9.5 re-audit + hardening, branch, NOT merged. Codex to verify.
  - 2026-08-18 Codex: stage 4 VERIFY **FAIL** — false-PASS states in the gate, unrecoverable
    subscription PK, migration order, ILIKE contract, custom-category gap.
  - 2026-08-18 Claude Code: stage 5 REVISE — all blocking items fixed, 21 new tests.
  - 2026-08-18 Codex: stage 4 RE-VERIFY **FAIL** — two new gate false-PASS probes, prefix-trie
    leakage/24-char regression, stale docs, category seeding trigger.
  - 2026-08-18 Claude Code: stage 5 REVISE #2 — enforced write barrier added, suite 161 -> 201.
  - 2026-08-18 Codex: stage 5 RE-VERIFY #2 **FAIL** at `793aa80` — barrier does not drain
    pre-engagement transactions, omits TRUNCATE; 012-before-014 replay; dual-signup and paging gaps.
  - 2026-08-18 Claude Code: stage 5 REVISE #3 — all seven fixed on real PostgreSQL. Suite 201 -> 220.
  - 2026-08-18 Codex: stage 5 RE-VERIFY #3 **FAIL** at `a75c095` — pre-018a snapshot writes through
    the engaged barrier; caller-controlled continuity; repair TOCTOU; test-only paging.
  - 2026-08-18 Claude Code: stage 5 REVISE #4 — all five fixed. Suite 220 -> 244. `b4d5987`.
  - 2026-08-19 Codex: **COULD NOT RUN** — output withheld twice as a "cybersecurity request",
    including after rewording. No review performed; no commit; nothing changed.
  - 2026-08-19 Alex: **decision — park the cutover machinery unverified, build Part A.**
  - 2026-08-19 Claude Code: Part A batch 2 — the remaining 11 files. Suite 353 -> 450. **Merged to
    main (`62ab15f`) and deployed to trim-api** at Alex's go-ahead, again without Codex review.
    Shipped inert at phase `off`. Part A is code-complete; only Alex's four manual steps remain.
  - 2026-08-19 Claude Code: Part A routes 1-4 (budgets, transactions, goals, wins) + the codec.
    Suite 244 -> 353. **Merged to main and deployed to trim-api** at Alex's go-ahead. Shipped inert
    at phase `off`; no migration applied, nothing encrypted.

### WHERE THE FINDINGS ARE COMING FROM  (read this before starting round 5)

Alex asked in round 4 whether this loop is converging. Classifying RE-VERIFY #3's five findings by
what code they live in:

| Finding | Lives in | Age |
|---|---|---|
| 1. Old-snapshot barrier bypass | `018a` write barrier | added in REVISE #2, one round old |
| 2. Caller-controlled continuity | `018a` + gate barrier check | added in REVISE #2 |
| 3. Category repair TOCTOU | `lib/defaultCategories.js` repair | added in REVISE #3 |
| 4. Merchant read path | half original (Task 6.9's ILIKE contract), half REVISE #3's test-only paging | mixed |
| 5. Overclaiming tests/docs | claims written in REVISE #2 and #3 | one to two rounds old |

**Four and a half of five are in machinery added during this loop, not in the feature being
protected.** The gate, the barrier and the repair exist to make ONE irreversible step safe
(migration 019), and each round has been auditing the previous round's safety equipment. That is a
real dynamic, not a complaint about Codex — every finding has been genuine and two were Critical.
The deferred proposal below is the way out of it, and it is still deferred, not decided.

### Codex RE-VERIFY #3 FAIL -> response (every item)

| # | Codex finding | Verdict | Fix |
|---|---|---|---|
| 1 | Critical — a snapshot older than the flag row bypasses the engaged barrier | **Reproduced on real PostgreSQL** | The trigger's `select ... for share` reads through the CALLING transaction's snapshot, so a REPEATABLE READ transaction that started before 018a existed found no row — and the explicit "missing row = allow" branch, which I wrote deliberately to avoid an outage, waved it through. Now `if not found or is_engaged is null then raise`. A safety barrier that cannot read its own flag must refuse; the outage that risks is recoverable in one statement, the data loss it prevents is not. New real-PG regression creates a scratch database, opens the RR snapshot BEFORE applying 018a, then engages — RED-checked, it fails against the old branch. |
| 2 | High — barrier continuity is caller-controlled | **Valid** | `engaged_at` was nullable and written by the caller, so release + re-engage keeping the same value (or NULL) was invisible, and the old test only proved the case where it CHANGED. Added a `generation bigint not null` bumped by a BEFORE UPDATE trigger, with `engaged_at` now DERIVED by the database. The gate compares generations and fails closed if the column is absent (i.e. the old 018a). Real-PG test forges the timestamp and still catches the cycle. |
| 3 | Medium — dual category repair is TOCTOU and not self-healing | **Valid** | The update is now scoped by `id` + `user_id` + **the exact plaintext that was read**, and verified via `.select()`, so a concurrent rename makes it match zero rows instead of stamping a stale cipher over a correct one; anything skipped is repaired on the next request. Repair also now JUDGES every category — null, stale, half-written or undecryptable cipher/hash — rather than only `name_enc IS NULL`, which is what made the corrupted state unhealable. Separately the existence probe now looks for `is_default = true`, so a custom category POSTed before the first GET can no longer suppress the twelve defaults. |
| 4 | High — merchant memory does not reproduce the source contract, and the pagination fix is test-only | **Valid on both counts** | The paging existed only inside a unit-test loop over a pre-materialised array. There is now a real **`server/lib/merchantMemory.js`**: keyset paging (`id > lastSeen`, not offset), a short page treated as a short page rather than the end, errors surfaced rather than swallowed, a candidate ceiling that reports truncation, and it is wired into `/suggest` behind `ENCRYPTION_PHASE`. And the contract is restored rather than narrowed: `%term%` mid-word and later-word matching work again through a bounded decrypt-and-scan fallback that runs only when the index finds nothing. The FEATURES.md "documented losses" are deleted. **One honest deviation remains and is stated in the code, the tests and FEATURES.md: the fallback looks at the most recent 500 transactions, not all of them.** |
| 5 | Low/Medium — tests and current docs overclaim | **Valid** | The migration-dependency test now also reads CREATE INDEX / POLICY / TRIGGER targets, and its name and comment say plainly that it is not a replay proof and cannot resolve `execute format(...)` targets. SECURITY.md now discloses the bounded trie in full — exact common-prefix length, strict-prefix families, known-row labelling along the path, and frequency — instead of just short-name length. The trigger-moves-in-018a and both-routes-seed corrections are made in SECURITY.md, FEATURES.md, `lib/defaultCategories.js` and the migration headers; 012 and 014's current-looking 013 references are corrected or marked historical. |

### Codex RE-VERIFY #3 FAIL -> new evidence

1. **Critical — a snapshot older than the flag row bypasses the engaged barrier on real PostgreSQL.**
   Exact probe against the real 018a migration on throwaway PostgreSQL 18.4: create the guarded
   tables; T1 `BEGIN ISOLATION LEVEL REPEATABLE READ` and read `transactions` to establish its
   snapshot; apply 018a; engage and wait for the barrier UPDATE to return; then T1 INSERTs and
   COMMITs. The trigger exists, but its `SELECT ... FOR SHARE` cannot see a row created after T1's
   snapshot. Lines 134-136 explicitly allow a missing row, so the result was
   `{"writeError":null,"committedRows":1}`. Sequence this INSERT after the gate returns and before
   019, and 019 drops its plaintext. Make `NOT FOUND`/NULL fail closed and commit this probe as a
   regression. The nine existing PG tests all install 018a before opening their transactions, so
   they cannot exercise the baton's “writer opens BEFORE the flag row exists” case.

2. **High — barrier continuity is caller-controlled, not database-enforced.** `engaged_at` is
   nullable and ordinary UPDATE may preserve it. The gate detects release/re-engagement only when
   the ending timestamp differs; its test changes the timestamp. Release and re-engage while
   retaining the same value (including NULL) is invisible. Give the row a database-owned generation
   that changes on every transition, require a valid engaged state, and compare that generation.

3. **Medium — dual category repair is TOCTOU and not self-healing.**
   `repairMissingCiphertext()` reads `{id,name}` where `name_enc IS NULL`, then updates by `id` only.
   A concurrent dual-written rename can write `Rent` + its cipher/hash, after which repair overwrites
   only cipher/hash with stale `Food`. The gate catches the mismatch, but both repair and backfill
   skip it because `name_enc` is now non-NULL, so normal reruns cannot heal it. Scope the update by
   user/original plaintext/NULL state, verify the affected row, and repair missing/stale HMAC states.
   Separately, the existence probe treats any custom category as proof all defaults exist, so a
   direct POST before either GET suppresses the twelve defaults indefinitely.

4. **High requirement gap — merchant memory still does not reproduce the source contract, and the
   pagination fix is test-only.** The source spec requires decrypted substring matching / behaviour
   identical; the live route still uses `%term%` ILIKE, while `merchantMatches()` uses `startsWith`
   and tests explicitly accept losing infix (`esco`) and second-word-only (`Express`) matches. No
   production paging helper exists: the only loop is `runSuggest()` inside the unit test over a
   pre-materialised array that already knows `candidates.length`. The future Supabase read must be
   implemented/tested with containment plus real pagination (prefer keyset over mutation-sensitive
   offset), error/short-page handling, and a bounded false-candidate workload. The cap itself is
   fixed symmetrically and the static 203-candidate fixture now passes.

5. **Low/Medium — tests and current docs overclaim.** The “general migration dependency” test sees
   only literal CREATE TABLE/ALTER TABLE; it ignores indexes, policies, grants, foreign keys and
   dynamic trigger targets. Current migrations happen to order their inspected targets correctly,
   but this is not a replay proof. SECURITY, FEATURES, route comments and migration comments still
   say the signup trigger changes in/after 019 or that only `/api/me` seeds; the actual change is in
   018a and `/api/categories` seeds too. 012/014 also retain current-looking 013 references. The
   prefix scheme still exposes a bounded trie through character 8 (exact LCP/strict-prefix families
   below the cap and known-row labelling along every stored node), not merely short-name length.

**Evidence:** `cd server && npm test` -> **220/220 PASS** (including 9/9 committed real-PG tests);
`cd client && npm run build` -> **PASS**; focused category/migration tests -> **44/44 PASS**;
focused merchant tests -> **23/23 PASS**. The new real-PG old-snapshot probe fails the safety
assertion with one committed late row. Scratch probe removed before this baton update. No external
database, migration, deploy, merge or secret access.

### Codex RE-VERIFY #2 FAIL -> response (every item)

| # | Codex finding | Verdict | Fix |
|---|---|---|---|
| 1 | Critical — the barrier can PASS while a pre-engagement write is still able to commit | **Reproduced on real PostgreSQL 18.4** | Codex was right, and the old regression suite could never have caught it: its fake bumped write counters synchronously, while PostgreSQL's cumulative stats exclude in-progress transactions. Measured before the fix — engage returned immediately, the gate saw `engaged=true`, 0 rows and 0 stat writes, i.e. **WOULD PASS**, then T1 committed a plaintext row. The trigger now does `select engaged ... where id = true FOR SHARE`, so every admitted writer holds a share lock until its transaction ends and the engaging UPDATE blocks until they drain. Measured after — engage was still blocked when the gate ran, so the gate saw `engaged=false` and failed closed. New `test/writeBarrier.pg.test.js` proves it against the real migration file. |
| 2 | Critical companion — `TRUNCATE` is not guarded | **Reproduced** | `or truncate` added to every statement trigger. It is a separate trigger event, and `pg_stat`'s tuple counters do not record it either, so it went through both the barrier and the witness. Covered by a real-PostgreSQL test that RED-fails without the fix. |
| 3 | High — fresh filename-order replay is invalid (012 alters `recurrences`, 014 creates it) | **Valid** | `recurrences.amount_enc` moved from 012 to 018, which sorts after 014. The registry is unchanged — only the file that creates the column moved. New test walks every migration in filename order, in statement order within each file, and fails if anything alters a table no earlier statement creates. RED-checked by putting the ALTER back. |
| 4 | High — dual-phase signups still write plaintext-only category names | **Valid** | Two fixes. The `handle_new_user()` replacement moved from 019 **forward into 018a**, so the trigger stops seeding at the START of the dual window rather than at the drop. And `ensureDefaultCategories()` now REPAIRS: in `dual` it fills `name_enc`/`name_hmac` for any category that has a plaintext name and no ciphertext, instead of returning `already-present`. Not attempted in `off` (columns may not exist) or `enc` (no plaintext left to derive from). |
| 5 | Medium — exact refinement can lose true matches at the 200-row limit | **Valid** | The read path now pages candidates in a stable primary-key order, refining each page, until 200 rows have PASSED the exact test or the candidates are exhausted. Regression reproduces Codex's 203-candidate probe and asserts both that paging finds the three true rows and that cap-then-refine finds zero. SECURITY.md's "not which merchant" is also softened to admit known-row and frequency labelling. |
| 6 | Medium — fresh-category visibility can race | **Valid** | `GET /api/categories` now seeds before it reads, so whichever of it and `GET /api/me` arrives first does the work and neither can cache an empty list. Test asserts the seeding call precedes the read in the source. |
| 7 | Docs still contain current-looking stale 013 references | **Valid** | The sole-authorisation trap, the cron trap, the dual-write decision, the subscription-PK note, the file list and BUILD_PLAN's registry line all say 019 now. Genuinely historical mentions are kept and marked as history. |

**The barrier tests are OPT-IN (changed 2026-08-19).** `pg` and `embedded-postgres` were briefly
devDependencies. `embedded-postgres` ships a real PostgreSQL binary — **144 MB** — and Vercel installs
devDependencies during a build, so that would have been added to every deploy of a five-user app for
a test production never runs. Caught while checking what a merge would actually ship. To run the 13
barrier tests:

    cd server && npm install --no-save pg embedded-postgres && npm test

Without them the suite reports **340 passed, 13 skipped**, and the skip message prints that command.
The trade is real: a default `npm test` no longer exercises the barrier. That is only acceptable
because the barrier is PARKED and runs at exactly one moment — migration 019, which is Part B.
**Whoever reviews it before that moment must run the install line above.**

### Codex RE-VERIFY #2 FAIL -> new evidence

1. **Critical — the barrier can PASS while a pre-engagement write is still able to commit.**
   `018a_encryption_write_barrier.sql` checks the flag with a plain `SELECT` in a BEFORE STATEMENT
   trigger. Sequence: T1 executes a plaintext-only INSERT while `engaged=false` and stays open; T2
   engages the flag; the gate cannot see T1's uncommitted row and cumulative stats omit in-progress
   transactions; the gate returns PASS; T1 COMMITs (COMMIT does not fire the trigger again); 019 then
   waits for T1's table lock and drops the newly committed plaintext. The regression fake increments
   counters synchronously, unlike PostgreSQL, whose cumulative statistics explicitly lag. Make the
   trigger acquire `SELECT ... FOR SHARE` on the singleton row so every admitted writer holds a lock
   until transaction end and engagement drains them. Add a real two-session PostgreSQL test.

2. **Critical companion — `TRUNCATE` is not guarded.** The generated triggers list only INSERT,
   UPDATE and DELETE, while PostgreSQL has a separate TRUNCATE trigger event. The counter RPC sums
   only tuple insert/update/delete counters, so it is not an independent TRUNCATE witness. Add
   `OR TRUNCATE` to every statement trigger. Keep `pg_stat` as defence-in-depth, not the proof.

3. **High — fresh filename-order migration replay is still invalid.** Static probe: 012 sorts before
   014 and `012_encryption_columns.sql` alters `public.recurrences`; 014 is what creates that table.
   The test added for ordering checks only that destructive 019 is last, so it misses this dependency.

4. **High — signups during `ENCRYPTION_PHASE=dual` still write plaintext-only category names.**
   The migration-001 trigger remains installed until 019 and inserts only `categories.name`.
   `ensureDefaultCategories()` sees any existing category and returns without filling
   `name_enc/name_hmac`; the local reproduction returned `{ seeded: 0, reason: 'already-present' }`.
   The gate should fail closed, but the documented "every write writes both" invariant is false.

5. **Medium — the proposed exact prefix refinement can lose true matches at the existing 200-row
   database limit.** The test refines an unlimited in-memory candidate set. Probe with 200 false rows
   sharing capped prefix `sainsbur` followed by three true `Sainsburys Local` rows produced
   `{ candidates: 203, limitedThenRefined: 0, refinedThenLimited: 3 }`. The future route must page a
   stable candidate order until 200 refined matches or exhaustion. The 8-character scheme still
   exposes a bounded per-user prefix trie; SECURITY.md now substantially discloses that, but "not
   which merchant" should acknowledge known-row/frequency labelling.

6. **Medium — fresh-category visibility can race.** After 019, the client starts `/api/me` and
   `/api/categories` independently and renders child routes immediately. `/api/categories` does not
   seed, so it can return and cache `[]` before `/api/me` finishes. Seed before the category read (or
   serialize/invalidate it). Current race handling for two `/api/me` seeders itself is sound.

7. **Docs still contain current-looking stale 013 references.** In particular the CHAT handoff's
   sole-authorisation warning/file list points at deleted migration 013, and BUILD_PLAN still has old
   current-path wording. Historical discussion can remain, but operational instructions must say 019.

Evidence: `cd server && npm test` -> **201/201 PASS**; `cd client && npm run build` -> **PASS**;
focused category/migration and 203-candidate probes reproduced the states above. Review was read-only
apart from this baton update: no Supabase connection, migration, deploy or merge.

### Codex RE-VERIFY FAIL -> new evidence

1. **Digest omits `user_id`, and pass two's failures are ignored.** `verifyRows()` selects
   `user_id` but hashes only the PK/field/index values (`verify-encryption.mjs:110-141`). For normal
   `id`-PK tables, changing only `user_id` before the second pass leaves the digest byte-identical.
   The ciphertext no longer decrypts under the new owner, but the caller discards `again.failures`
   at lines 306-309. Reproduced result:
   `{"pass":true,"drifted":[],"failures":0,"finalUser":"...0002"}`.

2. **`checked === total` does not prove a changing offset scan covered the final table.** With 600
   valid rows, pass two read page 1, then the fake deleted an already-read row and inserted a new
   plaintext-only row whose PK sorted inside that page. Page 2 was unchanged, so the observed row
   stream and digest matched pass one; count stayed 600; the new row was never read. Reproduced:
   `{"pass":true,"checked":600,"finalRows":600,"drifted":[],"skipped":[],"badFinalRows":["00000-new"]}`.
   No finite sequence of independent offset-paged HTTP reads proves quiescence under concurrent
   writes; the irreversible window needs an enforced write barrier or a consistent DB snapshot.

3. **The prefix array discloses a same-user prefix trie, not only length/equality.** Each row stores
   ordered hashes for every character prefix from 2 through 24. Comparing arrays reveals exact
   longest-common-prefix length and strict-prefix families: `Tesco Express`/`Tesco Metro` share five
   tokens, proving six common normalised characters; every `Tesco` token is the start of the longer
   array. Array cardinality reveals exact normalised length below the cap and `>=24` above it. A
   known row labels its whole prefix path and clusters neighbouring rows. SECURITY.md:152-158 does
   not even disclose length, while merchant.js:70-73 says it does. SECURITY.md:180-194 and the
   narrative below this baton still describe the removed two-scalar-index/plaintext-category design.

4. **The 24-character bound is asymmetric.** Stored prefixes stop at 24, but the proposed read
   helper hashes the uncapped normalised query. Local probe: 23/24 chars match; 25/26 do not. Add a
   boundary regression and cap both sides identically, or choose/document a different bound.

5. **Migration 019 drops `categories.name` but leaves the signup trigger inserting it.**
   `001_init.sql:158-192` defines `handle_new_user()` with `insert into categories (..., name, ...)`.
   Migration 019 never replaces that function before dropping the column, despite the encryption
   spec and BUILD_PLAN.md explicitly requiring category seeding to move to `GET /api/me`. A later
   signup therefore fails (or the drop is blocked), and the route-side replacement is not built.

### Codex RE-VERIFY FAIL -> response (every item)

| # | Codex finding | Verdict | Fix |
|---|---|---|---|
| 1 | Digest omits `user_id`; pass two's failures discarded | **Reproduced** | `digestRow()` covers the table, every PK column, **`user_id`**, every plaintext/ciphertext pair and every blind index, with LENGTH-PREFIXED framing so no value can forge a delimiter (the old `name=value` join was forgeable from user text). Pass two's `failures` and `checked` now feed the verdict instead of only its digest. Tests: RE-VERIFY REGRESSION 1, 1b, 1c. |
| 2 | `checked === total` does not prove the scan saw the final table | **Reproduced** | Conceded in full — no finite sequence of independent offset-paged reads can prove quiescence, and the script no longer claims it does. **`migrations/018a_encryption_write_barrier.sql`** adds a `encryption_cutover` flag + statement-level triggers that reject writes on all ten guarded tables, and an `encryption_write_counters()` RPC over `pg_stat`. The gate fails closed unless the barrier is engaged before it starts, still engaged at the same `engaged_at` when it ends, and not one counter moved. Tests: RE-VERIFY REGRESSION 2 (Codex's exact delete-then-insert probe) + six barrier tests. **Verified the probe is faithful:** with the counter witness removed the two-pass digest still returns `{"pass":true,"checked":600,"drifted":[]}` over a table holding a plaintext-only row. |
| 3 | The prefix array discloses a same-user prefix trie | **Valid** | `MAX_PREFIX` 24 -> **8**, so the trie is bounded at 8 and array length saturates: two merchants of 21 and 13 normalised characters now store identically sized arrays, and two sharing 14 leading characters store IDENTICAL arrays. Residual leak (exact length *below* 8) is pinned by a test and stated in SECURITY.md in the same words. |
| 4 | The 24-character bound is asymmetric | **Reproduced** | One cap, applied by one function per side: `merchantQueryPrefix()` is the read side and cannot drift from `merchantPrefixes()`. Above the cap the hash returns a superset and `merchantMatches()` re-tests candidates on the DECRYPTED text, so the contract stays exact at every length rather than becoming approximate. Regression sweeps every query length from 2 to 21. |
| 5 | 019 drops `categories.name` but leaves the signup trigger inserting it | **Valid, severe** | 019 now `create or replace`s `handle_new_user()` — user_stats only — BEFORE the drop, with a test asserting that ordering and that the replacement contains no `insert into public.categories`. The route-side replacement the spec always required is built: `lib/defaultCategories.js` seeds from `GET /api/me`, idempotent, phase-aware via the new `lib/encryptionPhase.js` (`off` by default = today's behaviour exactly). Migration 018 adds a partial unique index on `(user_id, sort_order) where is_default` so two tabs cannot double-seed. |

**Found while fixing, not on Codex's list:** the digest's `name=value` framing was forgeable from
user-supplied description text — two different rows could hash identically. Fixed by length
prefixes and pinned by RE-VERIFY REGRESSION 1c.

### Codex FAIL -> response (every item)

| # | Codex finding | Verdict | Fix |
|---|---|---|---|
| 1 | Gate false-PASS: 501-row composite PK, only 500 checked | **Reproduced** | Ordered offset paging over ALL pk columns, plus a `checked === exact count` invariant that fails the gate on ANY paging bug. Test: "501 rows under a composite PK are all verified". |
| 2 | Gate false-PASS: value-only post-scan edit, no drift reported | **Reproduced** | Drift is now a SHA-256 digest over every row's keys, plaintext, ciphertext and indexes, compared across two full passes. A count cannot see 250->25; a digest can. Test: "a value-only edit after the read pass is detected as drift". |
| 3 | Gate must prove target / role / key identity / row totals | Valid | Preflight prints the database host, decodes the JWT role and FAILS unless `service_role` (through the anon key RLS hides rows and every count reads zero), prints a 12-char key fingerprint (never the key), and reports `checked/total` per table. |
| 4 | Field `kind` not enforced | Valid | `encryptRegistered` / `decryptRegistered` in lib/crypto.js. Gate and backfill now reject an "amount" that decrypts to `""`/`"abc"` — previously certified as fine, then 0/NaN in the app after the drop. |
| 5 | Capped responses could skip rows | Valid | The read window advances by rows RETURNED, not requested. Test simulates a 137-row server cap over 1200 rows. |
| 6 | `merchant_key` HMAC-only is not rebuildable after key rotation | Valid, serious | Added `merchant_key_enc` — an encrypted, recoverable copy — beside the hash. Rotation can decrypt under the old key and re-hash under the new one. |
| 7 | Ordered migrations run 013 before 018 | Valid | Renumbered **013 -> 019**. A test asserts the destructive migration sorts last of all. |
| 8 | 019 drops DB integrity constraints | Valid | Every NOT NULL the dropped columns carried is re-applied to its `_enc` column, derived from `notNull` in the registry and asserted by test. The `> 0` and length CHECKs genuinely cannot survive encryption — now documented in 019 and SECURITY.md as living only in Zod. |
| 9 | `merchantMemory.test.js` models prefix equality, not `%term%` ILIKE | Valid | **Merchant memory is a typeahead** (QuickAddDialog fires per keystroke from 2 chars), so exact-match hashing would have broken it. Replaced the two scalar hashes with `merchant_prefix_hmacs text[]` (GIN) holding every prefix. Tests now exercise the real route path incl. vote counting and the `>=3 -> high` confidence rule, and pin the two DOCUMENTED LOSSES (infix, second-word-only). |
| 10 | `blindIndex()` accepts a missing user id | Valid | Throws. Previously derived from the literal `"blind:undefined"` — one shared key making those rows comparable ACROSS users, the exact thing per-user keys prevent. |
| 11 | `categories.name` is not only 12 seeded defaults | Valid — my error | `POST /api/categories` accepts any name; PATCH renames. Now encrypted with a blind index for the exact `.eq('name', …)` keyword lookup. The false claim is corrected in the code, migration 018 and SECURITY.md. |

Found while fixing, not on Codex's list: comparing a kind-converted value would have
turned a stored `"12.50"` into `12.5` and mismatched **every two-decimal amount** — a gate
that could never pass. And `verifyRows` originally skipped blank-ciphertext rows, trusting a
count taken at a different instant, so a row inserted between the two was invisible to both.
Both fixed and tested.

### Goal
Alex asked to continue the encryption feature "so I can't see other people's transactions and other
private information". This session did **not** build the route sweep — it made the half-built 9.5
feature safe to switch on, because the re-audit found two defects that would have destroyed data the
first time Alex ran it.

**Read this before anything else — the goal is only partly achievable as designed.** The server holds
one master key and must decrypt everything to compute totals and run Ask Trim, so this stops *casual*
viewing (Supabase dashboard, SQL console, a leaked backup all show `v2:…`) but **not Alex**. True E2E
was considered and rejected in the spec: it kills Ask Trim, the parser, subscription detection and
bank sync.

**Alex answered both open questions on 2026-08-18:** encrypt descriptions too, via a blind index; and
the dual-write/no-rename cutover is confirmed. Descriptions are now in scope, so the dashboard hides
*what* was bought as well as *how much* — at the cost that a deterministic index makes it visible
which rows share a merchant — not its name, though a single known row labels every row that shares
its hash. That trade is documented in SECURITY.md and pinned
by tests.

### Current state

**Branch `phase-9.5-encryption-hardening`. NOT merged, NOT deployed.**
Server suite **86 → 244**, client builds clean, working tree clean.
Nothing in the live database changed: migrations 012, 018, 018a and 019 are all unapplied and
`DATA_ENCRYPTION_KEY` is still unset. The feature remains inert — deliberately.

Nine of those 220 tests now run against a REAL PostgreSQL (embedded, booted and discarded per run),
because the barrier's correctness is a question about transaction visibility and no in-memory fake
can answer it. That is what caught Codex's Critical finding: the previous fake incremented write
counters synchronously, modelling a database that cannot exist.

One nuance since the last handoff: `GET /api/me` now imports the encryption code, via
`ensureDefaultCategories()`. It writes `name_enc`/`name_hmac` **only** when `ENCRYPTION_PHASE` is
`dual` or `enc`; the default is `off`, where it writes exactly the columns it always did and is a
single indexed `limit 1` that finds a row and returns. It had to exist before 019, because 019
drops the column the signup trigger still writes.

### Scope expansion (second pass, after Alex's answer)
Encrypted on top of the money: `transactions.description`, `recurrences.description`,
`savings_goals.name`, `savings_contributions.note`, `special_groups.name`,
`subscription_overrides.display_name`. **`categories.name` is encrypted too** (corrected after
Codex's first VERIFY — "only the 12 seeded defaults" was false; `POST /api/categories` accepts any
name and `PATCH` renames one), with `name_hmac` answering the exact `.eq('name', …)` lookup.

- **`blindIndex()` in `lib/crypto.js`** — per-user keyed HMAC. The two scalar hashes this started
  with (`merchant_hmac`, `merchant_hmac_1`) are GONE: merchant memory is a typeahead, and an
  exact-match hash would have lit the category chip only once the merchant was typed in full. They
  were replaced by `transactions.merchant_prefix_hmacs`, a `text[]` holding one hash per prefix of
  the normalised merchant from 2 to **8** characters (capped at 8 since Codex's RE-VERIFY; 24
  published a prefix trie). Queries longer than the cap match a superset in the database and are
  then re-tested exactly against the decrypted description. `test/merchantMemory.test.js` proves the
  typeahead, the vote counting, the confidence rule and both documented losses.
- **`lib/merchant.js`** — the ONE normalisation. There were two, and they disagreed on apostrophes:
  `routes/categories.js` produced `"sainsbury s"` while `lib/subscriptions.js` produced
  `"sainsburys local"`, so **merchant memory has silently never matched an apostrophe merchant**.
  A blind index makes that class of drift fatal rather than merely wrong, so it is now shared — and
  the bug is fixed as a side effect.
- **`subscription_overrides.merchant_key`** was the PRIMARY KEY holding the merchant name, or a
  synthetic key embedding an amount bucket (`auto:<cat>:25:monthly`) — leaking merchants AND roughly
  their cost in a column no amount encryption touched. Replaced by `merchant_key_hmac`; migration
  019 moves the primary key onto it.
- **Composite-PK paging restored** in the backfill, with tests. I had deleted it earlier the same
  session as unreachable dead code — correct then, wrong once `subscription_overrides` entered scope.
- **Migration 018** adds every new column plus the lookup indexes. Additive, re-runnable, applied in
  the same step as 012.

### The re-audit
Six adversarial lenses, 36 findings, each handed to a separate skeptic told to refute it.
**24 got a verdict (15 survived, 9 refuted). 12 never got a skeptic** — the operational and
test-quality refuters died on a session limit, twice, at 7:20am and 1:40pm. Those 12 are recorded
in full in `docs/2026-08-18-encryption-reaudit.md` as *leads, not defects*. This is the third time
this project has lost audit findings to a session limit; the difference is they are written down now.

### The two that would have destroyed data — both fixed
1. **The draft plaintext-drop migration in the plan document** (numbered 013 then, 019 now). Written
   in July against the original scope; the
   2026-08-09 re-scope removed five columns from migration 012, so their `_enc` twins were never
   created — but the draft still dropped `transactions.description`, `categories.name`,
   `savings_goals.name`, `savings_contributions.note` and `subscription_overrides.display_name`.
   Each `drop column` succeeds, the following `rename` fails on a column that doesn't exist. Pasted
   into the SQL editor that is the permanent loss of every description, category name, goal name,
   contribution note and subscription label — for a feature whose purpose is protecting that data.
   The SQL has been REMOVED from the plan and replaced by a real migration file.
2. **Encrypting `amount` never hid foreign-currency amounts.** `amount = original_amount × fx_rate`,
   and migration 016 added both as plaintext numerics a month after 012 froze its column list. Every
   EUR expense Alex logged in France and Italy was one multiplication away in the dashboard.
   `original_amount` is now encrypted.

Both were **drift between four hand-maintained lists**, not logic errors — which is why the fix is
`server/lib/encryptedFields.js`, one registry everything derives from, with a test that fails the
build if the migrations, the backfill or the gate diverge from it.

### Also landed
- **Envelope v2 with AAD.** `table.column` is now GCM additional authenticated data. Proven
  RED/GREEN: under v1 a `savings_goals.target_amount` ciphertext decrypted cleanly as
  `current_amount`. **This could only be added before the first row is encrypted** — afterwards it
  means re-encrypting everything. That timing is the whole reason it was done now.
- **The gate was rewritten.** It could return PASS on a database it would then destroy — it asked
  only "plaintext present, ciphertext NULL?" and was blind to a row where both were present and
  **disagreed**, which is what every missed UPDATE path produces. Now checks all four states, reads
  **every** row (five users — sampling bought nothing but false confidence), fails closed on an
  absent count, and re-counts afterwards to detect writes during its own run. **First 11 tests it
  has ever had.**
- **Backfill:** verifies against the database's *current* plaintext, not its own stale snapshot (a
  row edited mid-run was being "verified" as the old value); an empty table is now reported as
  suspicious rather than as success; unreachable composite-PK dead code removed.
- **`node encrypt-backfill.mjs dry-run`** — forgetting the dashes — used to perform a **live write
  pass**. The old guard only inspected arguments starting with `-`.
- **`decryptField` no longer echoes user data** into an error that `index.js:120` logs to Vercel.
- **SECURITY.md documents encryption for the first time**, including `DATA_ENCRYPTION_KEY` custody —
  it appeared in no operational document despite two scripts telling readers to see SECURITY.md.

### Key decisions (and why)

- **Dual-write, NO rename.** Migration 019 drops plaintext and renames nothing; `_enc` suffixes stay
  forever. The spec's drop-and-rename had no safe deploy ordering — a rename turns a `numeric` column
  into `text`, so any still-running old instance or the 03:00 cron writes a bare number into the
  column the new code reads as ciphertext, and that row never decrypts again. Ugly column names are
  cheaper than a one-shot cutover. **Decided by me on the audit evidence, not by Alex** — see Open
  questions.
- **AAD binds `table.column`, not the row id.** Every `id` is `default gen_random_uuid()`, so the
  server doesn't know it until after the INSERT; binding it would mean server-generated uuids on
  every insert path. Consequence stated plainly: a ciphertext can still be copied between two rows
  of the same user and column — strictly less freedom than a DB-write attacker already has.
- **No key id in the envelope.** A skeptic refuted this properly: `masterKey()` re-reads env per
  call, so one process can hold two generations and identify a row by trial decryption (GCM
  false-accept is 2⁻¹²⁸). A key id would save one failed decryption per row, nothing more.
- **`fx_rate` stays plaintext.** A public market rate reveals only a currency pair and a date, and
  keeping it numeric keeps the `fx_rate > 0` CHECK enforceable in the database.
- **The gate reads every row rather than sampling.** Five users. Full verification costs seconds and
  is the only thing that makes PASS mean what it says. `--sample` still exists but prints INCOMPLETE
  and cannot authorise the drop.

### Traps — read before touching these areas

1. **Never hand-list what is encrypted.** `server/lib/encryptedFields.js` is the one registry;
   migrations, backfill and gate all derive from it. Both data-destroying defects this session were
   drift between hand-maintained copies of that list.
2. **The AAD envelope can only change before the first row is encrypted.** After the backfill, any
   change to the wire format means re-encrypting every row under a new key derivation.
3. **`server/scripts/verify-encryption.mjs` exit 0 is the ONLY thing that may authorise migration
   019.** Not the backfill's exit code, not a UI click-through. And its exit 0 now MEANS something
   only because migration 018a's write barrier was engaged for the whole run — the gate refuses to
   pass otherwise.
4. **Engage the write barrier and disable the 03:00 recurrences cron** for the whole window from the
   gate passing to 019 finishing. `lib/runRecurrences.js` INSERTs transactions and cannot write
   `_enc`. Engaging BLOCKS until in-flight writers drain; that wait is the mechanism, not a hang.
5. Everything from previous sessions still applies: `invalidateMoney()`, `server/lib/month.js` for
   period boundaries, mirror route changes in `devMock.js`, `position: fixed` vs `animate-fade-up`,
   and a passing `npm run build` is not working code.

### Files that matter
- `server/lib/encryptedFields.js` — **NEW, the one registry** (15 encrypted fields + 3 blind
  indexes). Start here.
- `server/lib/merchant.js` — **NEW.** The one merchant normalisation. Both sides of every blind
  index must use it.
- `server/migrations/018_encryption_text_columns.sql` — **NEW.** Free text + blind indexes + lookup
  indexes, plus the partial unique index that makes route-side category seeding atomic. Apply with 012.
- `server/migrations/018a_encryption_write_barrier.sql` — **NEW, and the answer to Codex's second
  false-PASS.** The `encryption_cutover` flag, statement-level reject triggers on all ten guarded
  tables, and the `encryption_write_counters()` RPC. Inert until engaged. Apply with 012/018.
- `server/lib/defaultCategories.js` — **NEW.** The 12 defaults + idempotent seeding from
  `GET /api/me`. This is what lets 019 stop the signup trigger writing `categories.name`.
- `server/lib/merchantMemory.js` — **NEW, and the first real piece of the route sweep.** The
  production read path for merchant memory: keyset-paged prefix candidates from the blind index,
  exact re-test on the decrypted text, and a bounded substring fallback that restores the mid-word
  and later-word matching Task 6.9 shipped. Wired into `/suggest` behind `ENCRYPTION_PHASE`.
- `server/test/merchantMemoryRead.test.js` — **NEW.** 22 tests driving that helper through a fake
  PostgREST that pages, short-pages and fails.
- `server/lib/encryptionPhase.js` — **NEW.** `ENCRYPTION_PHASE` (`off` | `dual` | `enc`), validated
  at import so a typo stops the server instead of writing the wrong columns. 019's footer has told
  the operator to set this since July; nothing read it until now.
- `server/migrations/018a_encryption_write_barrier.sql` — read the `FOR SHARE` section of its header
  before touching it. A plain `SELECT` there is a Critical bug, not a style choice, and the reason is
  written out with the measurements.
- `server/test/defaultCategories.test.js` — **NEW.** 16 tests, incl. the two migration-ordering
  regressions for finding 5.
- `server/test/merchantMemory.test.js` — **NEW.** Proves encrypting descriptions did not break the
  suggested-category chip.
- `server/lib/crypto.js` — v2 envelope, AAD, redacted errors, `blindIndex()`. 34 tests.
- `server/migrations/012_encryption_columns.sql` — additive, never applied, now includes
  `original_amount_enc`.
- `server/migrations/019_encryption_drop_plaintext.sql` — **NEW.** Irreversible; preconditions in
  its own header. Replaces the draft removed from the plan doc. (Written as 013, renumbered to 019
  so filename order is a safe apply order — there is no 013 in this repo.)
- `server/scripts/verify-encryption.mjs` — the gate. Rewritten. 11 tests.
- `server/scripts/encrypt-backfill.mjs` — 14 tests.
- `server/test/encryptionScope.test.js` — **NEW.** Fails the build if the registry, 012, 018, 018a
  and 019 drift — including if any migration alters a table an earlier one has not created.
- `server/test/writeBarrier.pg.test.js` — **NEW.** Runs migration 018a against a REAL PostgreSQL
  (embedded, thrown away afterwards) and proves the barrier drains in-flight writers.
- `docs/2026-08-18-encryption-reaudit.md` — all 36 findings + verdicts, incl. the 12 unverified.
- `SECURITY.md` — "Encryption at rest" section + key custody + the 10-step rollout order.

### Next steps (in order)

1. **Codex re-verifies this branch (RE-VERIFY #2).** Not me — CLAUDE.md forbids the builder
   validating its own stage, and names 9.5 as the change that needs the two-model loop.
2. ~~Alex decides the description question~~ — **ANSWERED 2026-08-18: encrypt them, via a blind
   index.** Done and tested; see "Scope expansion" above.
3. **The route sweep — the whole remaining feature, ~111 DB call sites.** Not started. Recommended
   shape: a thin codec at the query boundary so the ~180 arithmetic sites are untouched, phased on
   `ENCRYPTION_PHASE` (`off` default = identical to today), so it can ship and be proven in
   production *before* any key exists. Two routes need real thought rather than mechanical porting,
   and both now have a proven design to port TO:
   - `routes/categories.js` `/suggest` — swap `.ilike('description', …)` for an equality match on
     `merchant_prefix_hmacs` — hash `merchantQueryPrefix(typed)`, then re-test the candidates
     with `merchantMatches()` against the decrypted description, because above the 8-character cap
     the database can only narrow, not decide. The exact read-path logic is in
     `test/merchantMemory.test.js`.
   - `routes/subscriptions.js` — `.eq('merchant_key', …)` and `onConflict: 'user_id,merchant_key'`
     move to `merchant_key_hmac`.
4. **Alex generates and backs up `DATA_ENCRYPTION_KEY`** — `openssl rand -base64 32`, two offline
   places, before it goes anywhere near `.env`. Only he may do this (AGENTS.md).
5. **Verify the 12 unverified audit leads** in `docs/2026-08-18-encryption-reaudit.md`.
6. Longer-standing: the `user_stats` lost-update lead (`routes/transactions.js:289-305`, XP/streak
   only, money unaffected); Phase 8 bank sync; custom domain; the Supabase leaked-password toggle
   (still the only security-advisor lint).

### Open questions for Alex
- **None blocking.** Both previous questions are answered: descriptions ARE encrypted (blind index),
  and dual-write/no-rename is confirmed.
- **A judgement call I made for you, easy to overturn:** Codex offered two ways to resolve the
  prefix-trie leak — "cap the read query consistently at 24, or change the design". I changed the
  design: the cap is now **8 characters on both sides**, with exact server-side refinement above it.
  Capping at 24 would have satisfied the letter of the finding while still publishing a 24-deep
  prefix trie and every merchant's exact length. Cost of my choice: `/suggest` decrypts a slightly
  larger candidate set per keystroke (irrelevant at five users). If you want the strictest option
  instead — one hash of the whole merchant, which leaks only "these rows share a merchant" and
  nothing else — say so; the typeahead would then need the server to scan and decrypt your recent
  descriptions rather than letting the database narrow first.
- **DEFERRED, not decided: split the phase at the irreversible line.** Raised 2026-08-18 after the
  third verification round. Observation: rounds 2 and 3 both found Criticals in machinery that
  existed only to authorise ONE destructive step (migration 019), and round 3's Critical was in the
  barrier written to fix round 2's. Meanwhile the actual feature — the ~111-site route sweep — has
  not been started and nothing in the live database has changed.
  Proposal was to split the work: **Part A** (apply 012/018/018a, generate the key, build the
  dual-write route sweep, run the backfill) contains NO irreversible step and therefore needs
  neither the gate nor the barrier; **Part B** (migration 019, dropping the plaintext) is the only
  destructive step and can wait months. And for Part B, a verified-restorable backup covers every
  failure mode the gate tries to prove away — including the concurrency ones — because a bad drop is
  then simply restored and retried. That would make the gate a pre-flight sanity check rather than
  the sole authorisation.
  **Alex's call, 2026-08-18: verify this round with Codex first — it is a safety feature, so the
  independent check comes before the shortcut.** The split stays on the table for afterwards.

- **The write barrier makes Trim briefly unwritable** during the cutover window, on purpose. Engage
  it, run the gate, run 019, release it. If a write is attempted meanwhile the app returns an error
  rather than silently losing a row. That is the trade Codex's finding 2 forces, and I think it is
  the right one for a five-user app.
- Worth a look when convenient, not blocking: `subscription_overrides.merchant_key_hmac` uses the
  raw stored key as its hash input, so two users with the same merchant still hash differently
  (per-user key) but a re-run after any change to `normaliseMerchant` would need the index rebuilt.
  That is inherent to blind indexes; noted so it is not a surprise.

### How to resume
Start a session in this folder and say: "Read @CHAT_HANDOFF.md and continue with next step 2."

### Previous sessions
- **2026-08-12 (third sweep + cleanup):** Six lenses, no new defects; one low-severity lead (the
  `user_stats` lost update). Repo cleanup: 6 of 8 stale worktrees removed — 2 blocked by the sandbox
  (`.claude/worktrees/reverent-poitras-5090fb`, `…/stripe-payment-integration-d042da`), clear with
  `git worktree remove --force`. Scratch state backed up to
  `~/.claude/backups/trim-worktrees-2026-08-12/`. Three branches deliberately KEPT (unmerged):
  `claude/affectionate-shirley-83720f`, `claude/phase-10-batch-a`, `docs/task-6.12-spec-unbuilt`.
- **2026-08-11 (final pass):** Four sweep leads, all real. Weekly budgets measured against a month of
  spend (£50/week read ~430%); the donut divided a special-excluded category total by a
  special-included month total; Ask Trim had both faults independently. Suite 86.
- **2026-08-11 (Phases 12b/13/14):** Currency editing; the FX rate gate; `invalidateMoney()`;
  offline guards on Dashboard/Analytics/Settings; Phase 14 timezone fix (migration 017) — 3 duplicate
  `monthBounds` and 16 `getUTCMonth` calls replaced by one lib across 7 money paths.
- **2026-08-10 (Phases 11/12):** Running average + multi-currency, migration 016. Two sweeps; the
  first lost 11 of 14 agents to a session limit and reported `confirmed: 0`, which meant "nothing was
  verified", not "nothing is wrong". **Same failure hit this session twice — treat a low
  `confirmed` count as a broken run, never as a clean bill of health.**
- **2026-08-08 (Phase 10):** A1–A6 + B1 + B2, migrations 014 + 015, deployed. CRON_SECRET set.
- **2026-07-18 (Phase 9 + 6.12a):** 9.1–9.4 deployed, migrations 010 + 011. 9.5 left half-built and
  inert; its review found 3 Critical defects, two from the plan's own example code.
- **2026-07-15 / 07-14 / 07-13:** Bank-sync design (blocked on Enable Banking); signup confirmation
  fix; v1 deploy to Vercel. Test account `trim.tester@example.com`; mock via `npm run dev:mock`.

### Live-and-working features (unchanged this session)
Running average (3/6/12 completed months, Analytics) · foreign-currency expenses (Quick Add currency
chip) · currency editing (Transactions → edit) · "Can I afford this?" follows the special toggle ·
special-expense groups save · floating + button on Transactions · weekly budgets measured correctly.
