# Dhwani Agent for Android

Install Dhwani-Agent.apk on Android 8 or newer. This is a locally signed test build. The packaged WebView runs its own field interface, with Android permissions for camera and precise location.

## First walkthrough

Choose **Try the demo**. Records persist locally between sessions. Use the avatar and **Reset demo data** to restore the initial records.

1. Open Yard, choose Inspect sample, take a photo or use the demo image, choose a grade and submit. Check History.
2. Open Deals and choose Paddy. Check the payment acknowledgement, confirm, enter each actual weight, review the total and record pickup. In the demo, no money changes hands.
3. Open Farmers and select a member. The demo ID suffix is 1234. Help requests include a simulated call and a listing that stays pending farmer confirmation.

## Team deployment

Enter your trusted HTTPS server origin under Team server and sign in with the registered phone and agent PIN. The server needs the original Annadata-Dhwani agent, agent_ui and requirements routes under /api/agent. Sign-in uses a bearer token held in memory. Only the server address is remembered. The separate dashboard demo does not share this database.

The live workflow requires connectivity to sign in, open records and process transactions. After opening a ready cluster, capture a sample with precise location enabled. If data service drops, use Save for later. Saved inspections include location and photo on the device. Sign back into the same account, open History and send within the server's 12-hour window. Delete obsolete entries there. Demo records are isolated and never uploaded.

## Build

Run ./build.sh with Java 17, Android SDK platform 35, build tools 35.0.0 and zip installed. Set ANDROID_HOME to the SDK path. The build creates a local test key in ~/.android and signs the APK. Use a separately managed release key for distribution. No backend changes required.

## Interface tests

With playwright-core and Chrome available, run `node tests/fieldtest.cjs` for the demo flows and `node tests/mockagent.cjs` for the mocked agent API and saved-inspection submission.
