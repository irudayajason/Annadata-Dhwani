# Annadata Dhwani

**Tech4Bharat hackathon, Problem Statement 6.1.**

A marketplace for farmers who have only a button phone. A missed call gets a callback; the farmer lists produce with
keypad digits in Kannada, Hindi or English. Small lots are pooled at a collection point, checked by an FPO agent,
auctioned to wholesale buyers, and each farmer accepts or rejects the winning price on a phone call.

| Need | What the product does |
|---|---|
| Market timing | Sell-or-hold advice: price here, at nearby mandis, and after holding, with a range and confidence |
| Perishability | Shelf-life urgency shortens the bidding window |
| Storage-pledge credit | Warehouse booking, receipt and loan offer, accepted by keypad |
| Buyer demand | Buyers post requirements that farmers hear on the phone |

The platform never holds money.

| Part | Technology |
|---|---|
| Calls | Exotel (missed call, outbound, keypad), or the built-in phone simulator |
| Backend | Python 3.12, FastAPI, one worker |
| Data | PostgreSQL 16 with PostGIS; Valkey for live call state |
| Web | React, Vite, Tailwind; the agent screens install as an app (PWA) |
| Server | Docker Compose and Caddy (automatic HTTPS) |

## Run it on a laptop

Needs Docker, Python 3.12 and Node 22. The commands are for PowerShell, from the repository root.
The whole tree must be present (see "Who owns what" in `CLAUDE.md`).

```powershell
git clone https://github.com/irudayajason/Annadata-Dwani.git
cd Annadata-Dwani
Copy-Item .env.example .env          # first time only; the defaults use simulator phones and demo mode
docker compose up -d db cache
python -m venv .venv
.\.venv\Scripts\pip install -r backend\requirements.txt
.\.venv\Scripts\python backend\scripts\migrate.py
docker compose cp db/002_reference.sql db:/tmp/ref.sql
docker compose exec db psql -U postgres -d annadata -v ON_ERROR_STOP=1 -v venue_lat=12.97 -v venue_lon=77.59 -v seed_pw=demo-password -v agent_pin=1234 -f /tmp/ref.sql
.\.venv\Scripts\python backend\scripts\seed_demo.py
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000
```

In a second terminal:

```powershell
cd frontend
Set-Content .env.local "VITE_API_BASE=http://localhost:8000","VITE_WS_BASE=ws://localhost:8000" -Encoding ascii
npm ci
npm run dev                          # http://localhost:5173
```

| Page | Who | Sign in |
|---|---|---|
| `/sim` | the farmer's phone (simulator) | none |
| `/buyer`, `/register` | buyers | `buyer1@demo.test` at `/login` |
| `/agent` | FPO field agent | `+919800000101`, the PIN you chose |
| `/admin`, `/ops` | platform team | `admin@demo.test` |
| `/fpo` | FPO manager | created by an admin |
| `/warehouse`, `/lender` | storage and loan partners | created on the admin page |

## Test

```powershell
docker compose exec db createdb -U postgres annadata_test      # once
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/annadata_test"
$env:REDIS_URL="redis://localhost:6379/1"
$env:REQUIRE_STACK="1"
cd backend
..\.venv\Scripts\python -m pytest -q
```

Open a new terminal before running the server again, so these variables are not carried over.

## Documents

- [Runbook](docs/RUNBOOK.md): deploy, restore, rotate keys, what to do when Exotel fails
- [API reference](docs/API.md)
- [Demo script](docs/DEMO_SCRIPT.md)
- [Current plan](docs/PLAN_V2.md)
