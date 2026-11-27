---
name: deploy
description: Ship Trim to production (Vercel) safely — merge, build-check, push, deploy, verify. Use whenever Alex says deploy, ship, push live, "make it live", "merge and deploy", asks "is it deployed?", or finishes a feature he wants to use in the real app.
---

# Deploy Trim

Hosting (since 2026-07-13): **Vercel free tier**, two projects on Alex's account — `trim-budget` (client, https://trim-budget.vercel.app) and `trim-api` (server, https://trim-api-jade.vercel.app). Deploys happen from `main` via the authenticated Vercel CLI — **pushing to GitHub does NOT auto-deploy** (no git integration connected). See DEPLOY.md for env vars and the Railway alternative.

## Step 0 — confirm the target
Alex has previously said "deploy" when he meant "run it locally so I can look at it" (May 2026 sessions). If there's any chance that's the case — early-stage feature, no explicit mention of "live"/"production"/"push" — ask one question first: **"Live site, or just running locally?"** A wrong local run costs a minute; a wrong production push is public.

## Step 0.5 — unapplied migration? That gates everything

Check `server/migrations/` against what's applied in Supabase. If any migration is unapplied, the
order is **migration → API → client**, and nothing deploys until the SQL has run.

API-first 500s every write to the new column. Client-first is worse — the old server silently
strips unknown fields, so on 2026-08-10 a €45 expense would have stored as £45 with no error.
Task 6.12a hit the same hazard on 2026-08-08 (migration 014 vs the Subscriptions page).

Give Alex the SQL and wait, or apply it via the Supabase connector if he approves. Confirm with a
before/after row count that no existing row changed, then deploy.

## Steps

1. **Get the work onto main.**
   - If on a feature/worktree branch: confirm the working tree is committed, then merge into `main`. List any other unmerged `claude/*` branches and tell Alex what's in them (`git branch --no-merged main`), so finished features don't sit forgotten in worktrees.
   - If already on `main`: commit pending changes with a clear message.
2. **Build check before deploying.** Run `npm run build` in `client/`. A broken build deployed means a broken live site.
3. **Push, then deploy — server FIRST when the client depends on it.** `git push origin main`, then from the main checkout. If server code changed, deploy it first: `cd server && vercel deploy --prod --yes`, then `cd client && vercel deploy --prod --yes`. Same reason as Step 0.5 — backend before frontend. On 2026-09-23 the client read two new `/api/analytics` fields; client-first would have left the toggle visibly half-working (change % showing "—", categories not reordering) until the API caught up. Server-first is always safe: the old client ignores fields it doesn't know. Client-only UI changes don't need the server deploy at all.
4. **Verify live.** After a couple of minutes, load the live client URL and hit the API health/login flow. Fetch the live JS bundle and confirm a string from this change is in it (that is how the missing fix was found on 2026-09-23). Look at the public pages at desktop and phone width, with a clean console. Never click anything that saves data on the live site (it holds Alex's real finances); screens behind login go in the report for him to click through. Report what you actually observed, not what should have happened.
5. **Report.** Tell Alex in plain terms: what got deployed (features/commits), the live URL, and anything he should click through to double-check.

## Safety rails
- Never commit or push `.env` files or keys. If a secret ever ends up in a commit, stop and flag it before pushing.
- If `main` has half-finished work that shouldn't go live, say so and let Alex decide — don't push blind.
