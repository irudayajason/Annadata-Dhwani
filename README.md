# Annadata Dhwani

**Tech4Bharat hackathon · Problem Statement 6.1 · a marketplace for farmers who own only a button phone.**

A farmer gives a missed call and gets a callback. On that call the farmer lists produce with keypad digits, in
Kannada, Hindi or English. Small lots are pooled at an FPO collection point and checked by an FPO agent (live photo
and GPS). They are then auctioned to wholesale buyers. Each farmer accepts or rejects the winning price on a phone
call. **The platform never holds money**: buyers pay the FPO directly.

---

## 1. Evaluate it in five minutes

Everything below is live and needs nothing installed.

| What | Where |
|---|---|
| **Web dashboard** (all roles) | **https://annadata-dhwani-nine.vercel.app** |
| Backend API (always on, Railway) | https://api-production-56541bca.up.railway.app |
| API health | https://api-production-56541bca.up.railway.app/health |
| Interactive API docs | https://api-production-56541bca.up.railway.app/docs |
| Farmer phone simulator (browser) | https://annadata-dhwani-nine.vercel.app/sim |
| Farmer phone line (Exotel IVR) | **080-472-90957** (see section 4 before calling) |
| Android apps (APK) | [Release v1.0.0](https://github.com/irudayajason/Annadata-Dhwani/releases/tag/v1.0.0) |

### Sign-in credentials

The password for every web account is **`Annadata@2026`**.

| Role | Sign in with | What you can do |
|---|---|---|
| Administrator | `admin@demo.test` | Overview, approve or suspend buyers, farmers, agents, prices, deals, disputes, phone call log, audit trail |
| FPO manager | `manager@demo.test` | Members, collection points, stock, buyer demand, settlements, record farmer payouts |
| Warehouse operator | `warehouse@demo.test` | Stored lots: deposit and release (Store & Borrow) |
| Wholesale buyer | `buyer1@demo.test` (Mysuru Grain Traders) | Crop market, map, live auction bids, requirements, crop watches, deals, statements |
| Second buyer | `buyer2@demo.test` | Use it to outbid buyer 1 |
| Lender | `lender@demo.test` | API only: `POST /api/auth/partner/login` with `"role":"lender"` |
| FPO field agent (Agent app) | phone `+919800000101`, PIN **`2468`** | Verify clusters with photo and GPS, record pickups |
| Second agent | phone `+919800000102`, PIN **`2468`** | |

### Signing in

Every screen needs a sign-in. The dashboard never opens without the server accepting an email and password.

* **Choose your role** on the sign-in card (*Administrator*, *FPO manager*, *Warehouse operator* or
  *Wholesale buyer*), then enter that role's email and password from the table above. An account only opens
  its own role: an admin email entered on the buyer form is refused.
* **Team sign in**: one form with a role picker, for any account.
* **Admin · Review buyer requests**: the administrator sign-in, which then opens *Network › Buyers*.
* **Sign-in credentials** (last link in the footer of the sign-in page) lists every evaluation account. Its
  *Sign in* button fills that role's form for you; press *Sign in* to enter.
* The footer also links to the **Android apps and phone line**, buyer registration, privacy and terms.

Five wrong passwords lock the account for 15 minutes. Use **profile (top right) › Sign out or switch role** to
leave; signing out removes the session from the browser.

All records come from the server, and every action is saved there and written to the audit trail. The dashboard
refreshes itself every 20 seconds, so a bid placed in one browser shows up in another.

---

## 2. A guided walk-through

1. **Buyer: bid in a live auction.**
   1. Sign in as *Wholesale buyer*. The *Crop market* lists the real clusters (Ragi *Ready*, Maize *Collecting*,
      Paddy *Bidding* with a countdown).
   2. Open **Paddy**. You see the FPO grade, the agent's verification photo, the lots behind the cluster, and the
      local market price with the fair farm-gate price (AFPP).
   3. Enter a price at or above the minimum. Choose **Review bid › Place bid**. The bid goes to the server and
      appears as *Leading* under *My bids*.
   4. Try **Map view**, **Filters**, **Post requirement** (it reaches farmers on their calls) and **Watch crop**.
2. **Second buyer: compete for the same cluster.** In a private window, sign in as `buyer2@demo.test` and outbid
   buyer 1. When the timer ends, the server closes the auction. It then calls each farmer in the cluster to
   accept or reject the price. Accepted lots become a **deal**.
3. **Administrator: run the platform.**
   1. Under *Network › Buyers*, approve or suspend a buyer.
   2. Under *Network › Farmers*, add a farmer. The number must be within 5 km of a collection point.
   3. Use *Trading › Deals / Prices* to view deals and edit a modal price.
   4. *Operations › Calls* shows every real phone call (numbers are masked) and every simulator call.
   5. *Operations › Activity* is the audit trail.
4. **FPO manager: settle with farmers.** *Trading › Settlements* lists each farmer's share of a deal. After the
   buyer pays the FPO and pickup is weighed, choose **Record payout** with the payment reference.
5. **Warehouse operator: Store & Borrow.** Lots a farmer chose to store appear here. Choose **Deposit** to issue a
   receipt (the lender's loan offer then reaches the farmer on a call), and **Release** to sell the lot later.
6. **The farmer's side: the phone.** Open **/sim** and dial. You will hear the same voice prompts as the real
   line. Use the keypad to list a crop, hear sell-or-hold advice, check status or answer a bid. You will see the
   listing land in the buyer's market and the admin's call log.

---

## 3. Android apps

Download the APKs from the [latest release](https://github.com/irudayajason/Annadata-Dhwani/releases/latest), or
from **Android apps and phone line** in the footer of the sign-in page. Android 8 or later. When asked, allow *Install unknown
apps* for your browser.

| App | File | For | Sign in |
|---|---|---|---|
| Dhwani Buyer | `Dhwani-Buyer.apk` | Wholesale buyers | `buyer1@demo.test` / `Annadata@2026` |
| Dhwani Agent | `Dhwani-Agent.apk` | FPO field agents (camera + GPS verification) | `+919800000101` / PIN `2468` |
| Dhwani Farmer | `Dhwani-Farmer.apk` | Farmers | none (opens the dialer on 080-472-90957) |

The Buyer and Agent apps are already set to the live server. Their sources are in `android/`. Each folder has
a `build.sh` (plain `aapt2`/`d8`, no Gradle).

---

## 4. The phone line (Exotel IVR)

* **Number:** 080-472-90957. **Call it and stay on the line**: the IVR answers the call itself, so it works from
  any phone. (The free missed-call-and-callback mode needs the team's Exotel account to finish business KYC; until
  then Exotel only calls back numbers verified on that account.)
* **Hear the full farmer menu from your own phone (2 minutes):**
  1. Sign in as *Administrator* and open *Network › Farmers › Add farmer*.
  2. Enter your name, your mobile number and a village, and pick a collection point.
  3. Call 080-472-90957. You hear the language choice, consent and the full menu: list a crop, status, advice,
     store and borrow, buyer demand.
* **Calling from an unregistered number:** the IVR answers and says the number is not registered with an FPO. It
  also opens a helper ticket (*Operations*) so the FPO can enrol the farmer. Each unregistered number is
  answered up to 5 times a day.
* **Cost guards:** callers pay for their own call. Real outgoing calls are capped at 20 a day, and seeded demo
  farmers (`+91 98000 000xx`) are simulator numbers that never reach the real line.
* **No phone handy?** The browser phone simulator at `/sim` runs the same call engine, prompts and keypad flow.
* **Languages:** Kannada, Hindi, English (pre-recorded clips).
* **Keypad menu:** 1 list a new crop · 2 status of my crops · 3 withdraw a crop · 4 market (sell-or-hold) advice ·
  5 store and borrow · 6 what buyers near you want · 0 a helper. Only an explicit **1** ever commits a listing. A dropped call resumes where it stopped.

---

## 5. How it is built

```
 Farmer (2G phone) ──missed call──► Exotel ──webhook──► ngrok static domain ─┐
                                                                             │  (exotel-tunnel service)
 Browser / Android apps ─────────── HTTPS / WebSocket ──────────────────────►├─► FastAPI api  (Railway, 1 worker)
                                                                             │     ├─ PostgreSQL 16 + PostGIS (Railway)
 Vercel (static dashboard: frontend/public/v2 + /sim) ───────────────────────┘     └─ Valkey/Redis (Railway)
```

| Part | Technology |
|---|---|
| Calls | Exotel (missed call, outbound callback, keypad), or the browser phone simulator |
| Backend | Python 3.12, FastAPI with **exactly one worker** (job queue, auction closer, sweeper, scheduler and WebSocket hub run in-process) |
| Data | PostgreSQL 16 with PostGIS (500 m geofence for agents, 5 km catchment for farmers); Valkey for live call state, Lua compare-and-set |
| Web dashboard | Plain HTML/CSS/JS (`frontend/public/v2`): Figtree and Fraunces, Leaflet map, `live.js` connects it to the API |
| Phone simulator | React + Vite (`frontend/src`, route `/sim`) |
| Hosting | Railway (api, db, Redis, exotel-tunnel), Vercel (frontend) |
| AI | Only *words* an already-computed advice result (Lyzr, with a template fallback); never on the live call path and never changes a number |

### Problem Statement 6.1

| Need | What the product does |
|---|---|
| Market timing | Sell-or-hold advice: the price here, at nearby mandis, and after holding, with a range and confidence |
| Perishability | Shelf-life urgency shortens the bidding window for perishable crops |
| Storage-pledge credit | Warehouse booking, deposit receipt and loan offer, accepted by keypad |
| Buyer demand | Buyers post requirements; farmers hear them on the phone |

Platform fee: 1.5 % of the gross deal value.

### Rules the code keeps

* No LLM on the call path. Pricing, the auction, clustering, timers and money are deterministic Python/SQL.
* Speech recognition may only *suggest* to a human; keypad digits decide.
* Farmer phone numbers are masked on every screen and never sent to third parties.
* Real calls are capped per day and limited to approved numbers.

---

## 6. Repository layout

```
backend/app/         FastAPI app: engine/ (call state machine), telephony/ (exotel, sim), services/, api/
backend/scripts/     migrate, seed, price ingest, audio prewarm, e2e and load tests
db/migrations/       SQL migrations, applied in order at start-up
frontend/public/v2/  the web dashboard (index.html, style.css, app.js, market.js, live.js)
frontend/src/        React app: the phone simulator (/sim)
android/             Buyer, Agent and Farmer Android app sources
audio/{kn,hi,en}/    voice prompt clips
railway.json         Railway build and health check (Dockerfile at backend/Dockerfile)
docs/                runbook, API reference, demo script, plans
```

---

## 7. Run it on your own machine

Needs Docker, Python 3.12 and Node 22.

```bash
git clone https://github.com/irudayajason/Annadata-Dhwani.git
cd Annadata-Dhwani
cp .env.example .env                 # first time only; defaults use simulator phones and demo mode
docker compose up -d db cache
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
.venv/bin/python backend/scripts/migrate.py
docker compose cp db/002_reference.sql db:/tmp/ref.sql
docker compose exec db psql -U postgres -d annadata -v ON_ERROR_STOP=1 -v venue_lat=12.97 -v venue_lon=77.59 \
  -v seed_pw=demo-password -v agent_pin=1234 -f /tmp/ref.sql
.venv/bin/python backend/scripts/seed_demo.py
.venv/bin/python -m uvicorn app.main:app --app-dir backend --port 8000
```

In a second terminal:

```bash
cd frontend
printf 'VITE_API_BASE=http://localhost:8000\nVITE_WS_BASE=ws://localhost:8000\n' > .env.local
npm ci && npm run dev                # dashboard: http://localhost:5173/v2/index.html · simulator: /sim
```

To point the dashboard at your local server, run this in the browser console:
`localStorage.annaApi='http://localhost:8000'`. On a local server the demo password is the `seed_pw` you chose.

### Tests

```bash
docker compose exec db createdb -U postgres annadata_test      # once
cd backend
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/annadata_test REDIS_URL=redis://localhost:6379/1 \
  REQUIRE_STACK=1 ../.venv/bin/python -m pytest -q
```

### Deploying

* **Backend:** `railway up` from the repository root. It builds `backend/Dockerfile`, checks `/health`, and always
  restarts. Secrets live only in Railway variables, never in git.
* **Frontend:** Vercel builds `frontend/` on every push to `main`. `frontend/vercel.json` sends `/` to the
  dashboard.

---

## 8. Known limits

* This is an evaluation server with `DEMO_MODE=1`. Trades have no financial effect. Seeded farmers
  (`+91 98000 000xx`) are simulator numbers and are never dialled.
* Price floors may come from saved mandi samples. Storage, transport and interest rates and the warehouse and
  lender partners are samples.
* Kannada and Hindi prompt wording still needs native-speaker review.
* The phone line answers calls directly. Free callbacks after a missed call need the Exotel account's business KYC
  (section 4).

## Documents

* [Runbook](docs/RUNBOOK.md): deploy, restore, rotate keys, Exotel failures
* [API reference](docs/API.md) (also live at `/docs`)
* [Demo script](docs/DEMO_SCRIPT.md)
* [Plan](docs/PLAN_V2.md)
