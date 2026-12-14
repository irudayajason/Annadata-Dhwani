# Annadata Dhwani (Tech4Bharat, Problem Statement 6.1)

A marketplace for farmers who have only a 2G button phone. Missed call, automated callback, keypad (DTMF) listing,
small lots pooled at an FPO collection point, verified by an FPO agent, auctioned to wholesale buyers, and accepted
or rejected by each farmer on a phone call. The platform never holds money.

## Repo status and who owns what (14 Dec 2026)

`origin` is github.com/irudayajason/Annadata-Dwani (spelled "Dwani"). The code was split from the previous repo
(DarshanKumarM8/Annadata-Dhwani, `main` @ `ecddbf9`, plus the later `47e9e07`), without history, into four disjoint sets. This repo starts
with Darshan's set only, so **the app does not run until the other three are merged in at the same paths**.
The others are in `../_team_bundles/`; `MANIFEST.csv` there lists the owner of every file.

| Member | Owns |
|---|---|
| Darshan (this repo) | root configs, `db/`, `deploy/`, `contracts/`, `.github/`, `backend/` core: `main, config, db, cache, migrate`, `engine/`, `telephony/`, `lua/`, `static/`, requirements, Dockerfile |
| Anirudh (`mithun`) | `services/` except `audio.py`; `api/` agent, agent_ui, fpo, partner; Agent, AgentApp, Fpo, Partner screens and `components/agent` |
| Nahyan (`3_nahyan`) | other `api/` routes (including advice); frontend root, `lib/`, `public/`; Admin, Buyer, Legal, Login, Ops, Register screens; `docs/`, `mock/`, planning docs |
| Hitesh (`jason`) | `audio/`, `services/audio.py`, `prompts.yaml`, `backend/scripts/`, `backend/tests/`, test config, `fetch_samples.py`, simulator screen |

## What the product does

- **Calls:** Exotel or a browser phone simulator. Kannada, Hindi, English; all prompts are pre-recorded clips.
- **Listing:** crop, quantity, price; warns when the price is under the fair floor (AFPP). Status, withdraw, helper queue.
- **Trade:** cluster turns READY at 20 quintals, agent verifies with live photo + GPS, buyers bid, farmers confirm by
  keypad, pickup with weighing, ledger, strikes for no-shows, disputes. Platform fee 1.5 % of gross.
- **PS 6.1:** sell-or-hold advisor (market timing), shelf-life urgency that shortens bidding (perishability),
  Store & Borrow warehouse-receipt loans (storage-pledge credit), buyer requirements board with standing bids (demand).
- **Roles / screens:** `/sim`, `/buyer`, `/register`, `/agent` (PWA), `/fpo`, `/admin`, `/ops`, `/warehouse`, `/lender`.

## Stack

Python 3.12, FastAPI (**exactly one worker**), asyncpg. PostgreSQL 16 + PostGIS. Valkey 8. React 18, TypeScript,
Vite 5, Tailwind 4, Leaflet. Node 22. Docker Compose + Caddy. Voice clips today come from Edge TTS.

## Layout

```
backend/app/
  main.py config.py db.py cache.py migrate.py
  engine/      call state machine (engine.py, flows.py), sessions, guard, debounce
  telephony/   base.py, exotel.py, sim.py
  lua/         session_cas.lua, allow_callback.lua, release_lock.lua
  services/    pricing, advisor, clustering, urgency, bidding, deals, storage, requirements,
               jobs (outbound call queue), scheduler, sweeper, realcalls, audio, events (outbox)
  api/         admin, advice, agent, agent_ui, auth, buyer, clusters, fpo, ops, partner,
               requirements, watches, ws
backend/scripts/   migrate, seed_demo, ingest_prices, prewarm_audio, e2e, load_test, ...
backend/tests/     pytest suite (there is no top-level tests/)
backend/prompts.yaml   text of every voice prompt
db/migrations/     001..017 SQL, applied in order at start-up; db/002_reference.sql seeds reference data
frontend/src/      routes/ (one per screen), components/, lib/
audio/{kn,hi,en}/  <clip>.wav + .sha; audio/mix/ is generated
contracts/         clip ids, JSON fixtures (offline mandi price samples), states.md
deploy/  docs/  mock/  docker-compose.yml  docker-compose.prod.yml
```

## Run (PowerShell, from the repo root)

```powershell
Copy-Item .env.example .env          # first time only: never overwrite a filled .env
docker compose up -d db cache
python -m venv .venv
.\.venv\Scripts\pip install -r backend\requirements.txt
.\.venv\Scripts\python backend\scripts\migrate.py
docker compose cp db/002_reference.sql db:/tmp/ref.sql
docker compose exec db psql -U postgres -d annadata -v ON_ERROR_STOP=1 -v venue_lat=12.97 -v venue_lon=77.59 -v seed_pw=demo-password -v agent_pin=1234 -f /tmp/ref.sql
.\.venv\Scripts\python backend\scripts\seed_demo.py
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000
```

Frontend (second terminal; `frontend\.env.local` needs `VITE_API_BASE=http://localhost:8000` and
`VITE_WS_BASE=ws://localhost:8000`):

```powershell
cd frontend; npm ci; npm run dev      # http://localhost:5173
npm run build                         # tsc -b && vite build
```

Production: `docker compose -f docker-compose.prod.yml --env-file .env up -d --build` (see `docs/RUNBOOK.md`).

## Test

Use a separate database and Valkey index. `REQUIRE_STACK=1` makes a missing stack fail instead of skip.

```powershell
docker compose exec db createdb -U postgres annadata_test   # once
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/annadata_test"; $env:REDIS_URL="redis://localhost:6379/1"; $env:REQUIRE_STACK="1"
cd backend; ..\.venv\Scripts\python -m pytest -q
```

Those variables stay set in that shell; open a new one before running the server. CI also runs `pip-audit`,
migrations twice, `npm audit` and the frontend build. `scripts\e2e.py` (browser run) is manual.
`load_test.py --chaos` restarts containers: development machines only.

## Hard boundaries (do not break)

1. **No LLM or external AI agent on the live call path** (`engine/`, `telephony/`, `lua/`, anything a call waits on).
2. These stay deterministic Python/Postgres: call state machine, Valkey Lua CAS and locks, pricing/AFPP, advisor
   numbers, clustering, auction, urgency timers, money/ledger, and the 500 m geofence (`api/agent.py`).
3. AI may only **word** an already computed result. It never produces, rounds or changes a number or a decision.
4. Speech recognition (Bhashini) may only suggest to a human; keypad digits and farmer confirmation decide.
5. Only an explicit `1` commits a listing. Events are idempotent; a call resumes after a drop.
6. `clustering.recompute_cluster` is the only writer of cluster totals. Lock order: advisory lock for
   (collection point, crop) first, then rows. Events are written in the same transaction, published after commit.
7. One API worker: job worker, auction closer, sweeper, scheduler and WebSocket hub are in-process loops.
8. Real calls cost money and are off by default (`REAL_CALLS`, daily cap). Do not turn them on or place one unasked.
9. No secrets or farmer PII in git, logs or third-party requests. `.env` is never committed.
10. Schema changes are new numbered migrations; never edit an applied one.

## Priorities before 15 Dec

### (a) Lyzr explanation provider, in `backend/app/api/advice.py`
- Today: `POST /api/advice/explain` calls Anthropic on demand when `ANTHROPIC_API_KEY` is set (no explicit
  timeout), else `advisor.template_explanation`. No Lyzr code and no PII check exist yet.
- Build: explanations **pre-computed** outside the request and call paths, 3 s hard timeout, fail-safe to the template
  on any error, timeout or missing key.
- Keep the existing `check_text` number check; add PII and hallucination checks. `check_text` only tests that each
  number occurs in the result, so it does not catch swapped numbers or wrong words.
- Send only the advice result: no names, phones, farmer IDs or free text.
- `advice_log.source` has a CHECK constraint (`TEMPLATE`, `MODEL`, `MODEL_REJECTED`, `MODEL_FAILED`);
  new values need a migration.
- Open: does Lyzr replace the Anthropic path or sit in front of it? Get the Lyzr API shape from its docs, do not guess.

### (b) Metrics export (SQL) for Orange Caterpillar / pitch validation
- Baseline vs deal: `deals.price_per_qtl` against `listings.afpp_at_listing`, `price_floors.modal_price` and
  `mandi_prices`, joined through `deal_lots`. State which baseline is used and its date.
- Unit economics: `deals.platform_fee`, `ledger` (fees, storage, loan repayment), `farmer_payouts`,
  `advice_log.cost_usd`, call counts. No per-call cost column: use the provider's written price.
- Label demo/seed/simulator data as such. Never present it as real traction.

### (c) Bhashini credentials integration
- Only `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID` exist in `.env.example`; **no code uses them**.
- Plan (`docs/PLAN_V2.md` section 3): pre-generate clips in `scripts/prewarm_audio.py`, 8 kHz mono WAV, Edge TTS as
  fallback, native-speaker review. Request shapes: `FINAL_IMPLEMENTATION_PLAN.md` near line 1215.
- Credentials go in `.env` only. The API terms are "proof of concept only"; confirm before commercial use.

## Known limits (say so if asked)

- Price floors may come from saved fixtures when `DATA_GOV_KEY` is absent; rates for storage, transport, interest and
  shrinkage are placeholders; warehouse and lender partners are samples.
- A stored lot is still sold from its original pickup point. "Sell at another mandi" needs `import_mandis.py` data.
- Kannada and Hindi wording still needs native review. A real Exotel end-to-end run depends on the account being funded.

## Documents, newest intent first

`docs/PLAN_V2.md` (12 Dec), `docs/phase5_market.md`, `docs/RUNBOOK.md`, `docs/API.md`, `docs/TEAM_PLAN.md`.
`FINAL_IMPLEMENTATION_PLAN.md`, `TASK_DIVISION.md` and `docs/remaining_features.md` are older: check the code first.
