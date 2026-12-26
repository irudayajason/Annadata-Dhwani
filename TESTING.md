# Testing Annadata Dhwani end to end

Everything below runs against the live system. Nothing is a static mock-up:

| Part | Address |
|---|---|
| Web dashboard | https://annadata-dhwani-nine.vercel.app/ (opens `/v2/`) |
| Phone simulator | https://annadata-dhwani-nine.vercel.app/sim |
| Backend (Railway) | https://api-production-56541bca.up.railway.app/health |
| Phone line (Exotel) | 080-472-90957 |
| Android apps | GitHub release `v1.0.0` (Dhwani-Buyer.apk, Dhwani-Agent.apk, Dhwani-Farmer.apk) |

Every web login uses the password **`Annadata@2026`**. The footer link **Sign-in credentials** on the dashboard lists them.

| Role | Login |
|---|---|
| Administrator | `admin@demo.test` |
| FPO manager | `manager@demo.test` |
| Warehouse | `warehouse@demo.test` |
| Buyer | `buyer1@demo.test` (second buyer: `buyer2@demo.test`) |
| Agent app | phone `+919800000101`, PIN `2468` |

The dashboard reloads its data from the server every 20 seconds. To see a change at once, switch to another
page in the side bar and back.

---

## 0. Is the backend up? (30 seconds)

Open https://api-production-56541bca.up.railway.app/health. You should see `"db":"ok","redis":"ok"`.
`PRICES_STALE` under alarms only means the mandi prices are a few days old; it does not stop anything.

## 1. A farmer call reaches the dashboard (simulator, free, works for anyone)

1. In one browser window, open the dashboard, click **Team sign in → FPO**, and sign in as `manager@demo.test`.
   Note the quantity shown for Keregodu FPO yard (for example Paddy 29 qtl, 4 lots).
2. In a second window, open `/sim`. Pick a demo farmer and press the missed-call button. The phone rings: answer it.
3. You hear **Kannada, Hindi and English** options. Press **1** (Kannada), **2** (Hindi) or **3** (English).
   This menu now plays on every call.
4. Press **1** to agree, if the farmer is asked for consent. Then press **1** to list a crop, and choose a crop.
   If you hear the main menu again, that farmer already has a live lot of that crop: choose another crop.
5. Type a quantity, for example **5#**, press **1** to confirm it, type a price such as **2400#**, and press **1**
   at the final question. You hear that the listing is saved.
6. At the end of the call you hear a **listing number** (for example 27). On the dashboard open **Trading › Listings**
   (FPO manager or admin): your listing is at the top with that number, the crop, quantity, asking price and
   "Farmer · Exotel phone line" (or "phone simulator"). The FPO's stock for that crop has also gone up. Also check:
   - Admin (`admin@demo.test`) → **Operations › Calls**: your call is at the top with state `DONE`.
   - Buyer (`buyer1@demo.test`) → **Market**: the cluster for that crop shows the new total.

## 2. The real phone line (team phones only)

Exotel's trial account calls back only the team's verified numbers until KYC is done. Only a number that is
registered as a farmer can list crops; other team numbers hear "not registered".

1. From a registered team phone, call **080-472-90957**. Let it ring once and hang up (a missed call).
2. Within a few seconds you get a call back. Answer it.
3. Choose a language (1, 2 or 3), then follow the same steps as in section 1 (4 and 5).
   **Type the quantity, then press #.** Keep the keypad open: the call waits up to 8–10 seconds for each answer.
4. On the dashboard, check the same three places as in section 1, step 6.

Limits that protect the account: at most 3 callbacks per number in 10 minutes and 6 a day, 20 real calls a day
in total. If a callback does not come, wait 5 minutes and try again.

## 3. Buyer bids, farmer is asked by phone (simulator)

1. Sign in as `buyer1@demo.test`. In **Market**, open a cluster that is open for bids (status READY or BIDDING),
   enter a price per quintal and place a bid. It shows as **Leading**.
2. Sign in as `buyer2@demo.test` in another browser (or a private window), bid higher on the same cluster:
   buyer1 is now outbid.
3. Wait: bidding closes by itself 3 minutes after it opens (the cluster card shows the time left).
4. The farmers in that cluster get an offer call. In `/sim`, keep that farmer's phone open and it rings; a real
   team phone that is registered as a farmer gets a real call. Press **1** to accept. The deal appears in **Trading › Deals** (admin), **My deals** (buyer) and
   **Reports › Settlements** (FPO).

## 3b. Buyer transport: road distance and local drivers

1. Sign in as `buyer1@demo.test` in the Buyer app (or on the web). Tap the warehouse button at the top, choose
   **Yeshwanthpur, Bengaluru**, keep ₹28/km, **Save Warehouse & Rate**.
2. Open the web as the same buyer: the warehouse button shows the same place and rate, and each lot shows its road km.
3. On a Mandya lot press **Check Distance & Transport**: road km and time, the route on the map, your own cost, and
   drivers with what each one saves. Switch **Round trip**: kilometres double.
4. **Select This Driver**: the lot card shows the driver, the locked price and the total landed cost, in both places.
   The seeded drivers are samples: do not call their numbers.
5. "Estimated road distance" means the free route service did not answer; the real distance returns within a minute.

## 4. Every dashboard page, by role

Open each page and check that it shows rows from the server (not an empty table), and try one action.

| Role | Pages | One action to try |
|---|---|---|
| Admin | Overview; Marketplace › Market, My bids, My deals, Requirements; Trading › Listings, Deals, Clusters, Demand, Prices; Network › Farmers, Buyers, Agents, Collection points, Partners; Operations › Requests, Calls, Disputes, Activity; Reports › Trade report, Ledger, Settlements | Network › Buyers: suspend and reinstate a buyer; Operations › Activity shows it |
| FPO manager | Overview; Listings, Deals, Clusters, Demand; Farmers, Agents, Collection points; Trade report, Settlements | Settlements: mark a farmer as paid |
| Warehouse | Overview; Warehouse | Open a stored lot |
| Buyer | Market, My bids, My deals, Requirements | Requirements: post a requirement, then see it under admin › Trading › Demand |

Security checks: a wrong password says "Wrong email or password"; five wrong tries lock the account for 15 minutes;
**Sign out** returns to the sign-in screen and the pages no longer open.

## 5. Android apps

Install the APKs from the GitHub release page (Android may ask to allow installs from your browser).

- **Dhwani Buyer**: the live server is already filled in (under "Team server", which stays closed). Sign in with
  `buyer1@demo.test` / `Annadata@2026`. The market, bids and deals are the same as on the web: a bid placed in
  the app shows on the web dashboard, and the other way round.
- **Dhwani Agent**: the server is filled in. Sign in with phone `+919800000101` and PIN `2468` (the PIN is the
  agent's password: it is always needed). Open a READY cluster, take the live photo and allow location. The agent
  must be within 500 m of the collection point, so verification works only at the yard; the tasks list and
  pickups can be checked from anywhere.
- **Dhwani Farmer**: a demonstration of the farmer's screens with sample data that stays on the phone. Its call button
  dials the real phone line (080-472-90957). Real farmers use the phone line, not this app.

## 6. If something does not work

| Symptom | Check |
|---|---|
| Dashboard shows "cannot reach server" | `/health` (section 0). Railway restarts the service by itself within a minute. |
| No callback | You called more than 3 times in 10 minutes, or 20 real calls were used today, or the number is not a team phone. Admin › Operations › Calls shows whether the call arrived. |
| Callback but "not registered" | That number is not a farmer. Add it in admin › Network › Farmers (import). |
| Call stops after a question | No key was pressed in time. Multi-digit answers (quantity, price) end with **#**. |
