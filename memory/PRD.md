# Pennywise PRD
## Original problem
Continue (not rebuild) the existing Lovable-built Pennywise personal finance site (ZIP upload). Keep Supabase (no MongoDB), keep cream/beige/deep-teal/mint/peach design, RLS on, no service-role keys in frontend. Every feature functional: transactions CRUD, dashboard from real DB data, reports/budgets/goals accurate, persistence, Penny AI on real records.
## Architecture
- /app/frontend: TanStack Start SSR (Vite 8) served on :3000 via `yarn start`; Supabase JS client (publishable key) + RLS.
- /app/backend: FastAPI, only /api/penny/chat (verifies Supabase JWT, reads user's records via REST with user token, Gemini 3 Flash via Emergent LLM key, SSE stream).
- Supabase project hcoslymsdupsrpfasjan; schema in supabase/migrations/0000_pennywise_schema.sql.
## Done (Dec 2026)
- Rebuilt flattened ZIP into original folder structure; restored dot-files; installed deps; generated missing logo/piggy assets.
- Replaced Lovable OAuth broker with native Supabase Google OAuth; removed "Continue with Lovable".
- Built 8 missing routes: transactions (filter/search/edit/delete/CSV), reports (6-month chart, category totals, rule-based summary, CSV), budgets (overall + category), goals (create/contribute/delete), penny (AI chat), recurring (add/toggle/delete + auto-generation RPC), converter (live rates), settings (profile, currency, avatar, notifications, theme, categories).
- Unit tests (10) pass. Public pages verified.
## Login findings (Dec 2026)
- Supabase project is Lovable Cloud managed: user has NO dashboard access.
- Google provider enabled but has no OAuth secret -> Google button hidden via VITE_ENABLE_GOOGLE_LOGIN=false.
- All email links (confirm/reset) redirect to Lovable preview site (Site URL); preview URL not allowlisted. Sign-up still works: confirm via email link, return, log in.
- Recommended next: move to user-owned Supabase project (same schema) for full control.
## Migration to user-owned Supabase (Dec 2026)
- New project ref rtlqgqdeqmsltawaxylp connected (frontend VITE_SUPABASE_URL/KEY, backend SUPABASE_URL/KEY). URL normalised (strips /rest/v1).
- Setup SQL: /app/frontend/supabase/setup_new_project.sql (also served at /pennywise-setup.sql). Waiting on user to run it, set Site URL/Redirect URLs, enable Google.
- Google button now auto-shows when Supabase reports google provider enabled.
## Weekly spending email (Dec 2026)
- Cron .emergent/crons.yml: Sundays 18:00 Asia/Kolkata -> POST /api/cron/weekly-digest (WEBHOOK_CRON_SECRET, 202 ack, background).
- No service-role key: SECURITY DEFINER fn public.claim_weekly_digests(token, week_start) returns aggregates only for notify_reports users; token sha256 stored in private.app_tokens; send log private.weekly_digest_log (idempotent), release on failure.
- SQL: supabase/migrations/0001_weekly_digest.sql (served /weekly-digest-setup.sql) — USER MUST RUN IT.
- Email via Emergent managed Resend (backend/digest.py), test send to delivered@resend.dev OK.
- Savings goal nudges added (goals jsonb in claim fn; goal_nudge() in digest.py).
## Login fix + full E2E (Dec 2026)
- Root cause: unconfirmed emails (default Supabase SMTP unreliable). User ran 0002_auto_confirm.sql (auto-confirms sign-ups); sign-up logs straight in.
- iteration_2: all logged-in flows pass (CRUD, 1000-125=875, budgets, goals+confetti+badges, recurring, converter, Penny real data, settings, nav, logout).
- Digest 422 = test addresses undeliverable (expected). Fixed logging, empty/non-dict cron body, goal delete confirm, recurring rpc check, settings card gap.
## Pending / blocked
- Logged-in E2E testing blocked: needs a confirmed Supabase test user (user to create via Dashboard).
- Google OAuth redirect URL must be added in Supabase Dashboard.
## Backlog
- P1: E2E test logged-in pages once test user exists; responsive check of all pages.
- P2: Persist Penny chat history in Supabase (needs new migration – discuss first); transparent PNG assets.
