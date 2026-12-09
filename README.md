# PlanDon Terral

Execution plan app for Don and Terral. React + Vite + Supabase. Hosted on Cloudflare Workers static assets (free tier).

## Local development

```bash
npx supabase start                 # local stack (needs Docker)
cp .env.example .env.local         # fill from: npx supabase status -o env
npm run import:load -- --reset     # load data/import into the local DB (creates the admin user)
npm run dev                        # http://localhost:5173
```

- `?today=YYYY-MM-DD` overrides "today" on any page (e.g. `/don/hoje?today=2026-11-10`). Dev server only: a production build ignores it (and `VITE_TODAY`) unless built with `VITE_ALLOW_TODAY=1`.
- `npm test` runs the unit and RLS tests (needs the local stack).
- `npm run e2e` runs the Playwright smoke tests (needs the local stack with the import loaded; first time: `npx playwright install chromium`). It ticks and unticks one block on 2026-11-10 and restores the original state in teardown, even after a failed run. It creates and deletes its own `*.plandon.test` users and refuses to run unless `SUPABASE_URL` is localhost.

## Modules

Since 12/2026 the project runs by modules (the 22 of the proposal by modules, M01 to M22). `module` holds the catalog
(status, dates), `module_link` how modules connect (`feeds`, `requires`), and every plan row carries `module_code`.

- **Scope.** The app shows the modules in scope: by default the ones with status `active` (today only M04; several can
  be active at once). The chip in the top bar changes it, per browser; "Plano anterior" is the plan before the modules
  (`module_code` null). `src/domain/modules.ts` has the rules; the cache always holds everything.
- **New rows** get the module of their parent (a task's deliverable, a block's task), else the one module in scope, else
  the database puts them in the single active module (trigger `default_module_code`).
- **Status and dates** are set in Módulos (`/don/modulos`). Terral sees the catalog in `/t/modulos`.
- **Migrations.** 0015 creates the catalog, links the old deliverables to the modules that took them over
  (`assign_legacy_modules`) and adds the columns. 0016 adds M04's plan (`seed_module_m04`). On a database that already
  holds the plan (production) both run in `supabase db push`, with no history rows; on an empty local stack the loader
  calls both functions after the import.

## The Sala updates the PlanDon

A module's work runs in a Sala room as one task (the module) with steps. The room's integration in The Sala
(Ajustes → Integrações, events "Tarefas novas", "Tarefas concluídas" and "Tarefas que mudam") posts each change to the
Edge Function `sala`, signed with the integration's key (`X-Sala-Assinatura`). `apply_sala_event` (0017) turns it into
the plan: a new step is a new task in the module's delivery; title, status, due date and owner follow the Sala; a
cancelled step leaves the plan (unless it has hours done); finishing the module's task finishes the module. Blocks and
hours stay Don's. Every event and what was done with it is in `sala_event`.

- Function secrets: `SALA_WEBHOOK_SECRET` (the integration's key, copied from the Sala) and `SALA_ROOM_ID` (optional).
- Deploy: `npx supabase functions deploy sala` (config.toml has `verify_jwt = false`: the signature is the auth).
- The module is found by the step's parent (`module.sala_task_id`) or by the frente's code ("M04 · ..."); the owner by
  `person.sala_name` (first name in the Sala).

## Deploy (in this order)

1. **Create the Supabase project** (supabase.com, free plan). Note the project ref, URL, anon key and service-role key.
2. **Push the schema.** `npx supabase link --project-ref <ref>`, then `npx supabase db push` (all migrations; 0013 and 0014 add the table and function grants a hosted project lacks).
3. **Auth settings** (Dashboard, Authentication): turn off "Confirm email"; set minimum password length to 8; set Site URL to the Cloudflare URL (add it to Redirect URLs).
4. **Edge Function.** Supabase injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into Edge Functions, so there is no secret to set. Deploy: `npx supabase functions deploy set-temp-password`.
5. **Load the data.** Make a separate prod env file `.env.local` (never commit) with the prod `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_*`, and a REAL `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD`. Then `npm run import:load -- --reset --yes-remote`. Switch `.env.local` back to local values afterwards. First deploy only: `--reset` wipes the domain tables, comments, evidence and history. Never run it on a live project with real edits.
6. **Cloudflare.** `npx wrangler login`, then `npm run build` (with the prod `VITE_SUPABASE_*` in `.env.local`; anon key only) and `npx wrangler deploy`. `wrangler.jsonc` serves `dist` with the SPA fallback.
7. **Keep it alive.** Supabase free projects pause after about 7 days without traffic. Daily use prevents it. If it pauses, restore it from the dashboard.

### Security checklist

- The service-role key lives only in `.env.local` (git-ignored) and the Edge Function secret. Never in Cloudflare env vars, never in the browser.
- The loader creates the admin with a temporary password: the first login asks for a new one. An admin that already exists keeps its password.
- The `evidence` storage bucket stays private.
- Never run the e2e or RLS tests against prod. The e2e refuses non-local URLs; the RLS tests skip unless the URL is local.
- Each deploy or publish waits for the owner's go-ahead.
