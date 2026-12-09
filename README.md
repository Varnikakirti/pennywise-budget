# Pennywise — Personal Finance Dashboard

Originally built in Lovable (TanStack Start + Supabase), repaired and continued on Emergent.

## Stack
- **Frontend**: TanStack Start (React 19, Vite 8, SSR), Tailwind v4, shadcn/Radix, Recharts — `/app/frontend`
- **Database & Auth**: Supabase (Postgres + Supabase Auth + Storage), project `hcoslymsdupsrpfasjan`
- **Backend**: FastAPI `/app/backend/server.py` — only used for Penny AI (`POST /api/penny/chat`)

## How transactions are stored
- Table `public.transactions`: `id, user_id, type (income|expense), amount_paise (bigint > 0), category_id, payment_method, occurred_on (date), description, note, recurring_id`.
- Money is stored as integer **paise** (₹1 = 100 paise) — no floating-point maths.
- Categories (`public.categories`) are per-user; 19 defaults are created on sign-up by the `handle_new_user` trigger.
- Budgets, savings goals (+ contributions, totals kept in sync by trigger), recurring items and notifications live in their own tables.
- Schema: `supabase/migrations/0000_pennywise_schema.sql` (also mirrored in `drizzle/migrations/`).

## Permissions (Row Level Security)
- RLS is **enabled on every table**. Policies restrict every select/insert/update/delete to `user_id = auth.uid()`.
- Insert/update policies also verify that referenced categories/goals belong to the same user.
- Avatars live in a private `avatars` bucket; each user can only access the folder named after their user id.
- The browser only holds the **publishable key**. No service-role key is used anywhere.
- Penny AI's backend forwards the user's own JWT to Supabase, so it can only read that user's rows (RLS still applies).

## Penny AI (assistive feature) — real API, not a mock
- `POST /api/penny/chat` verifies the Supabase session, reads the user's records for the selected month from Supabase with the user's own token, builds a factual snapshot and streams a reply from **Gemini 3 Flash** (Emergent LLM key).
- The model is instructed to use only the snapshot numbers and never invent transactions.
- The "Penny's monthly summary" on Reports and the "Smart Savings Tip" are **rule-based** (computed in `src/lib/finance.ts`), labelled as such.

## Setup
1. `cd frontend && yarn install` · `.env` needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_BACKEND_URL`.
2. `backend/.env` needs `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `EMERGENT_LLM_KEY`.
3. Apply `supabase/migrations/0000_pennywise_schema.sql` to a fresh Supabase project (already applied on `hcoslymsdupsrpfasjan`), and create a private Storage bucket named `avatars`.
4. Frontend: `yarn start` (port 3000). Backend: `uvicorn server:app --port 8001`.
5. Unit tests: `cd frontend && npx vitest run`.

## Seed / demo
1. Supabase Dashboard → Authentication → Users → **Add user** → tick **Auto Confirm User**.
2. Sign in, then Add Transaction: **income ₹1000** (Allowance), **expense ₹125** (Food and Dining).
3. Overview and Reports show **balance ₹875**.

## Configuration still required (in Supabase Dashboard)
- **Email confirmation** is on — new sign-ups must click the email link (or be created with Auto Confirm).
- **Google login**: add the site URL `https://<your-domain>/**` to Authentication → URL Configuration → Redirect URLs.
