# Annadata Dhwani (Tech4Bharat, Problem Statement 6.1)

A marketplace for farmers who have only a 2G button phone. Missed call, automated callback, keypad (DTMF) listing,
small lots pooled at an FPO collection point, verified by an FPO agent, auctioned to wholesale buyers, and accepted
or rejected by each farmer on a phone call. The platform never holds money.

## Live system (19 Dec 2026): read this first

`origin` is github.com/irudayajason/Annadata-Dhwani, branch `main`. Everything is hosted; nothing runs on a laptop.

| Part | Where | How it updates |
|---|---|---|
| Web dashboard (v2) | https://annadata-dhwani-nine.vercel.app/ (redirects to `/v2/`) | **Automatically** on every push to `main` (Vercel builds `frontend/`) |
| Backend API | https://api-production-56541bca.up.railway.app (`/health`) | **Only** with `railway up --service api --detach` from the repo root. A git push does NOT redeploy it |
| Database / cache | Railway services `db` (Postgres 16 + PostGIS) and `Redis`, project `annadata-dhwani` | Migrations in `db/migrations/` run at API start-up |
| Exotel webhook tunnel | Railway service `exotel-tunnel` (ngrok container → `api.railway.internal:8000`) | Leave alone: the Exotel flow points at its ngrok address |
| Phone line | Exotel account `cmrit4`, ExoPhone 080-472-90957 | Exotel dashboard (see "Phone line" below) |
| Android apps | GitHub release `v1.0.0` (Buyer, Agent, Farmer APKs); sources in `android/` | Built by `android/*/build.sh`, uploaded to a release by hand |

- **Secrets live only in Railway variables** (`railway variables --service api`). Never commit them, never print
  them. There is no `.env` needed to deploy. `.env.example` lists every variable for local runs.
- To deploy the backend you need to be a member of the Railway project and logged in (`railway login`, then
  `railway link` to project `annadata-dhwani`, environment `production`, service `api`).
- Evaluator logins (all password `Annadata@2026`): `admin@demo.test`, `manager@demo.test`, `warehouse@demo.test`,
  `buyer1@demo.test`, `buyer2@demo.test`; Agent app `+919800000101` / PIN `2468`. They are listed on the site
  (footer → Sign-in credentials) and in README.md. Do not change them: the submission video and README use them.
- `TESTING.md` is the step-by-step live test (phone line, every dashboard page, apps). Use it after each deploy.
- Running a seed script against the cloud database (`dev_min_seed.py`, `dev_demo_clusters.py`) resets the
  evaluator passwords and agent PINs. Do not, or set them back afterwards.

### Phone line (Exotel), as configured now

- ExoPhone → App Bazaar flow **"Annadata"** (missed call → `POST /tel/exotel/<secret>/missed`). The server queues a
  callback; the job worker calls the farmer through flow **"annadata-ivr"**: 12 Gather (`/gather`) → Passthru
  (`/digits`) pairs, every Passthru failure → Hangup. The applet URLs have no `?step=`: `exotel.py` treats a key press
  as new when a Gather was served since the last one (fixed 19 Dec; before that every call moved one menu only).
- Each Gather's "No input" branch is not connected yet, so a caller who presses nothing within the timeout is cut off.
- Trial account, no KYC: callbacks go only to the 4 numbers in `TEAM_PHONES` (Exotel-verified co-workers), all
  registered as Keregodu FPO farmers. `REAL_CALLS=on`, 20 real calls a day, 3 callbacks per number per 10 min,
  6 a day. Credits are limited: test with the simulator (`/sim`) first, real calls last.
- The caller picks Kannada / Hindi / English at the start of every call (`ASK_LANG_EVERY_CALL=1`). Voice prompts are
  pre-recorded clips (Edge TTS); Bhashini is not wired in.
- Diagnose a real call with the admin token: `GET /api/admin/calls`, `/api/ops/dtmf`, `/api/ops/exotel-trace`.
- A finished listing is read out as a number ("your number is 27"); it shows on the dashboard under
  Trading › Listings (admin and FPO manager).

## Who owned what in the original split (15 Dec 2026)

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
- **Buyer freight:** warehouse set on a map, real road distance (`services/geo_service.py`: Photon, Nominatim, OSRM, all
  free and keyless, cached 24 h), own cost against FPO-verified local drivers (`services/transport.py`, `api/logistics.py`).
  `transport.js` and `transport.css` exist twice (`frontend/public/v2/`, `android/buyer-android/assets/`) and must stay
  identical: `tests/test_frontend_mirror.py`. Seeded drivers are samples (`is_sample`): never call their numbers.
- **Screens:** the v2 dashboard (`/v2/`, all roles) and the phone simulator (`/sim`, React, styled by `/v2/style.css` +
  `frontend/src/sim.css`). Every other address redirects to `/v2/`; the old React screens in `frontend/src/routes/` are retired.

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
db/migrations/     001..019 SQL, applied in order at start-up; db/002_reference.sql seeds reference data
frontend/src/      routes/ (one per screen), components/, lib/
audio/{kn,hi,en}/  <clip>.wav + .sha; audio/mix/ is generated
contracts/         clip ids, JSON fixtures (offline mandi price samples), states.md
deploy/  docs/  mock/  docker-compose.yml  docker-compose.prod.yml
```

## Run locally (optional: only to develop offline; PowerShell shown, use `source .venv/bin/activate` etc. on macOS)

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

## Open work (as of 19 Dec 2026)

- **Exotel "No input" branches:** connect each Gather's "No input" to the Passthru next to it in flow
  `annadata-ivr`, so silence replays the question instead of ending the call (`/digits` with no digits is a timeout).
- **Real-call test after every telephony change** (`TESTING.md` section 2), one call at a time: credits are limited.
- **Bhashini:** `BHASHINI_*` variables exist but no code uses them. Plan in `docs/PLAN_V2.md` section 3: pre-generate
  clips in `scripts/prewarm_audio.py` (8 kHz mono WAV), Edge TTS fallback, native-speaker review. Never on the live
  call path. Terms are "proof of concept only".
- **Metrics export (SQL)** for pitch validation: deal price vs `listings.afpp_at_listing` / `price_floors.modal_price`
  through `deal_lots`; unit economics from `deals.platform_fee`, `ledger`, `farmer_payouts`, `advice_log.cost_usd`.
  Label demo/seed/simulator data as such.
- Lyzr advice wording is live: admin sign-in, Marketplace › Market, "Sell or hold" card (`showAdvice` in `v2/market.js`,
  `services/lyzr.py`, `api/advice.py`, `tests/test_lyzr.py`). Lyzr takes about 10 s and the server waits 8 s, so the card asks again: keep its fail-safe to the
  template and the number check.
- Railway warns that `railway.json` (Config as Code) is deprecated; it keeps working until 2027-01-01.
- Known flaky test: `tests/test_late_offer.py` can fail inside the full suite and passes on its own. Flush the test
  Valkey index (`redis-cli -n 1 FLUSHDB`) before a full run, or stale rate-limit keys fail the Exotel tests.

## Known limits (say so if asked)

- Price floors may come from saved fixtures when `DATA_GOV_KEY` is absent; rates for storage, transport, interest and
  shrinkage are placeholders; warehouse and lender partners are samples.
- A stored lot is still sold from its original pickup point. "Sell at another mandi" needs `import_mandis.py` data.
- Kannada and Hindi wording still needs native review. Exotel is a trial account: callbacks reach only `TEAM_PHONES`
  until KYC (needs a business certificate the team does not have).

## Documents, newest intent first

`docs/PLAN_V2.md` (12 Dec), `docs/phase5_market.md`, `docs/RUNBOOK.md`, `docs/API.md`, `docs/TEAM_PLAN.md`.
`FINAL_IMPLEMENTATION_PLAN.md`, `TASK_DIVISION.md` and `docs/remaining_features.md` are older: check the code first.
