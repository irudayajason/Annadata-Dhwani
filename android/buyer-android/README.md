# Dhwani Buyer for Android

Install **Dhwani-Buyer.apk** on Android 8 or later with a current Android System WebView. This is a test-signed build. Its brown plant icon and package name `in.annadata.dhwani.buyer` distinguish it from Dhwani Agent. Only the Internet permission is declared.

## Quick demo

1. Select **Try the demo**. The demo operates locally and never submits real bids or payment references.
2. In Market, open Ragi at Keregodu. Inspect the farmer lots, agent grade, sample image and reference prices. The default ₹3,600 per quintal covers 18 of 24 quintals.
3. Review the minimum order of 18 quintals and full cluster value, then choose **Place bid**. Under My bids, choose **Simulate farmer replies**. This simulation assumes each farmer accepts if the bid meets their asking price. Live decisions belong to the farmers.
4. Open the new Ragi deal for ₹64,800. Enter a fictitious payment reference, then check the timeline. The buyer can only report a reference. Receipt verification and weighing belong to the agent.
5. Under Demand, post and cancel a requirement or look at anonymous demand. Demo requirements stay local and do not auto-bid.
6. Use the bell for crop watches. Tap the profile initial for optional warehouse coordinates and business preferences. The profile also offers **Reset demo data**. This replaces this app's sample records and preferences only.

The demo stores data on this device, independently from the agent APK and web dashboard. The map includes regional vector data for the sample yards. Other regions and finer zoom levels can request OpenFreeMap vector data. The list remains usable without a network.

## Team deployment

Use a trusted HTTPS server origin with the original Annadata-Dhwani buyer APIs. Register using the organisation details and wait for approval, or sign in with an approved business email and password. Credentials and session tokens are not persisted by the app. Server address and device preferences are remembered. Profile settings are local.

Live bidding uses an Idempotency-Key for retries of the same reviewed bid. Live requirements can authorize the backend to bid automatically. Check server records after a connection failure before repeating a submission. My bids and Deals refresh every 30 seconds while their list is visible. Use Refresh for the market and demand lists. A deal statement shows agreed and weighed quantities. Payment is external to the app.

## Build and test

Run ./build.sh with JDK 17, Android SDK platform 35, build tools 35.0.0 and zip. Set ANDROID_HOME to the SDK root. The script uses a local test signing key under ~/.android. Use a separately managed production key for release.

Run node tests/buyer.cjs with playwright-core and Chrome installed. The UI tests cover local operation, both simulated bid outcomes, payment reporting, watch filters, requirements, persistence and mocked registration, sign-in and bid retry. They do not certify a live deployment.
