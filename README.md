# HostelEcoTrack · WasteSmart

**Monitor campus bins, coordinate room cleaning and reserve surplus meals.**

[Try the demo](#run-the-demo-in-a-browser) · [Five roles](#demo-accounts) · [Architecture](#architecture) · [API reference](backend/LOCAL.md) · [Test results](docs/verification.md)

WasteSmart is a VESIT team project developed in connection with BMC. Residents can request cleaning and review the result. Wardens can dispatch staff and see which bins need attention. Mess staff can offer leftover meals to students who live off campus.

## Team contributions and restoration

### My contribution · [Sumit Barve](https://github.com/Sumit-Barve)

I developed the mobile app, wrote the Arduino firmware for a physical smart bin and integrated the sensor readings into the app. The bin used an ultrasonic sensor to measure distance. I used Firebase Realtime Database to share readings with the app and inspected them in the Firebase console.

| Original hardware prototype | Restored application in this repository |
|---|---|
| Ultrasonic sensor → Arduino firmware → Firebase Realtime Database → mobile app | Simulated bin readings → offline store or local API → mobile app |

**This repository runs independently of that hardware.** The recovered source does not contain the original Firebase integration or device firmware. Both the offline demo and the local API use simulated readings. The Express and MongoDB API was built during restoration. It is separate from the original sensor system.

## See the workflow

<table>
<tr>
<td width="33%"><img src="docs/android/screenshots/ui-final-hosteller.png" alt="Hosteller dashboard with a masked wallet and a critical simulated bin"/></td>
<td width="33%"><img src="docs/android/screenshots/review-staff.png" alt="Staff Leader assigned to clean Room 654"/></td>
<td width="33%"><img src="docs/android/screenshots/review-history.png" alt="Warden history showing Room 654 completed with student feedback"/></td>
</tr>
<tr><td>Hosteller dashboard</td><td>Staff assignment</td><td>Verified cleaning</td></tr>
</table>

These screenshots come from the Android emulator with synthetic data. The first shows offline demo mode. The other two show the local API. See also [food pickup details](docs/android/screenshots/review-food.png) and [a redeemed reservation](docs/android/screenshots/review-redeemed.png).

## Run the demo in a browser

Use Node.js 22.18 or newer, npm and Git. Leave `EXPO_PUBLIC_WASTESMART_MODE` unset. No Firebase account, MongoDB instance, API keys or APK installation are required.

```sh
git clone https://github.com/Sumit-Barve/HostelEcoTrack.git
cd HostelEcoTrack
npm ci
npm start
```

Open [the local demo](http://127.0.0.1:8094/) in your browser. On Windows, use `npm.cmd` if PowerShell blocks the npm script. The project launcher restricts Metro to loopback. If port 8094 is occupied, close your previous Metro session first. Stop the server with Ctrl+C when done.

### Demo accounts

Choose a role on the login screen and select **Sign In**, or use the email below with the public demo password `demo123`. Use only synthetic data.

| Role | Demo email | What to try |
|---|---|---|
| Hosteller | `hosteller@demo.com` | Check a bin, book a cleaning slot and rate completed work |
| Warden | `warden@demo.com` | Dispatch a batch, reject a request or verify feedback |
| Staff Leader | `staffleader@demo.com` | View Batch Alpha's assignments and submit work for review |
| Mess Admin | `messadmin@demo.com` | Publish a surplus meal and check listing status |
| Non-Hosteller | `nonhosteller@demo.com` | Search meals, reserve one and view a demo QR token |

### Try a complete cleaning request

Use the same browser profile or app installation throughout. Sign out between roles. Demo records persist locally across sign-ins and reloads.

1. As **Hosteller**, open **My Requests → New**. Choose a room and a future morning slot.
2. As **Warden**, find that room and choose **Dispatch Batch → Batch Alpha (Morning)**.
3. As **Staff Leader**, select **Submit for Review** and confirm. Demo mode lets you demonstrate the sequence immediately. The local API enforces the scheduled start time.
4. As **Hosteller**, give the room a star rating and optional comment.
5. As **Warden**, select **Verify → Verify & Resolve**. Check **History** for the completed job.

**Reset demo data** on the login screen restores the sample records after confirmation. This removes local demo changes on that installation.

### Try food redistribution

As **Mess Admin**, use **Add food** to publish a listing with a distinctive title. Switch to **Non-Hosteller**, search for the title and choose **Reserve Now**. The booking appears under **My Bookings**. Switch back to **Mess Admin** to confirm that the demo listing has sold out.

## Architecture

```mermaid
flowchart TD
    UI[Expo Router and five role dashboards] --> Store[Zustand store]
    Store -->|Default demo| Local[AsyncStorage and sample records]
    Store -->|Android development emulator only| Client[TypeScript API client]
    Client -->|Loopback HTTP| API[Express API]
    API --> Auth[Session, role and ownership checks]
    Auth --> DB[(Local MongoDB)]
```

The React Native app uses Expo SDK 54 and TypeScript. The mobile client validates responses with Zod. In local API mode, Expo SecureStore holds the session on Android. The server hashes passwords with Argon2id and checks signed sessions and permissions on protected requests.

| Capability | Offline demo | Local API |
|---|---|---|
| Data | Shared across roles on one installation | Persistent Windows MongoDB test or development database |
| Cleaning | Local dispatch, feedback and verification | Server enforces ownership, assignment, time and status changes |
| Food | One reservation takes a listing | Quantities, pickup windows, expiry and stock checks |
| QR | Illustrative token only | One-time redemption checked by the server |
| Eco Points | Sample balance | Credits and history derived from verified actions |
| Smart bins | Simulated fill levels | Simulated readings, alerts and event history |

The app marks bins as critical at 80% capacity. This threshold is part of the simulation. The demo does not measure real waste diversion.

## Repository guide

| Path | Purpose |
|---|---|
| [app](app) | Expo Router routes and role access |
| [src/screens](src/screens) and [src/components](src/components) | Dashboards, booking forms, wallet and pickup controls |
| [src/store](src/store) and [src/lib](src/lib) | State, persistence, validation, demo fixtures and API calls |
| [backend/src](backend/src) | Express routes, authentication and MongoDB models |
| [android](android) | Native Android project for WasteSmart Dev |
| [tests](tests) and [backend/tests](backend/tests) | Mobile, API and workflow checks |

## Optional local backend and tests

The browser demo works without a backend. For the local API, use the [Windows MongoDB setup and endpoint reference](backend/LOCAL.md) and [Android setup guide](docs/android.md). The emulator mode flag is a public build setting. Never put secrets in it. Administrative accounts require local provisioning.

Run the mobile checks from the repository root after installing dependencies.

```sh
npm run typecheck
npm test
```

After completing the Windows database prerequisites, run the following with the development API stopped. The integration suite starts its own loopback server and uses a separate test database.

```sh
npm --prefix backend ci
npm --prefix backend run build
npm --prefix backend test
node tests/mobile-api.cjs
```

## Verification and limitations

- The five-role cleaning and food workflows were tested in a browser and in Expo Go on an Android API 36 emulator. [Test evidence](docs/verification.md) distinguishes simulated actions from local API checks.
- A signed Android Dev APK passed package inspection. Standalone installation, launch and optical QR scanning remain unverified. [Local build instructions](docs/android.md) describe the isolated Windows setup.
- The local API is intended for development. Public hosting, production authentication deployment and real sensor ingestion are outside this build.
- The mobile dependency tree has outstanding advisories. See [verification and known limitations](docs/verification.md) before considering deployment.

Future work includes reconnecting a test bin through an isolated Firebase project, checking sensor freshness and validating QR pickup with a camera.
