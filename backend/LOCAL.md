# WasteSmart local API

For the Windows development laptop. Keep the mobile app in demo mode during API work. The local HTTP listener is for laptop testing only.

## Run

Install the MongoDB executable described below first. Use PowerShell from the repository root.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd start
```

In a second terminal use `Invoke-RestMethod http://127.0.0.1:4185/health`. Expect ready to be true. Stop the server with Ctrl+C.

## Local database

The Windows setup uses MongoDB Community 8.0.40 for x64. The official archive SHA-256 is `24f564e8287ffde78bf7504452ca077f81e3f9f80412fac52b278691da9b2720`. The launcher expects the extracted binary under `%LOCALAPPDATA%\Programs\MongoDB\8.0.40\bin\mongod.exe`. No global MongoDB service is required.

The process manager runs that binary with WiredTiger disk storage and authentication. Development uses port 27185 and tests use 27186. Both bind to loopback. They have distinct private data directories under `%LOCALAPPDATA%\WasteSmartDev\api` and `%LOCALAPPDATA%\WasteSmartDev\api-tests`. The test database retains synthetic accounts across runs. The application's database user has readWrite on its own database. A generated local-auth.json in each directory contains database passwords in plain text under the Windows user profile. Keep these files private, out of Git and with their respective databases. Use synthetic data only. No production database URL is supported.

## Current routes

| Route | Contract |
|---|---|
| GET /health | HTTP 200 when connected, 503 when unavailable |
| POST /api/auth/register | JSON name, email, password of 12 to 128 characters, role Hosteller or NonHosteller. Returns 201 with user and token |
| POST /api/auth/login | JSON email and password. Returns user and token |
| GET /api/auth/me | Bearer token required. Returns user |
| POST /api/auth/logout | Bearer token required. Invalidates all sessions for that account and returns 204 |

Argon2id hashes passwords. Signing keys are regenerated on every server start, so local JWTs expire on restart or after one hour. Accounts survive restart. Public signup cannot provision staff or administrators. See the privileged account and cleaning routes below. The API accepts no public demo credentials by default. The emulator client uses a fixed loopback port through the dedicated AVD bridge. Only synthetic credentials belong in this configuration.

## Local staff and operator accounts

Use synthetic credentials. Stop the development API first because the provisioner opens the same dedicated database. From backend run `npm.cmd run build` and then `.\provision.ps1 -Role Warden` or `.\provision.ps1 -Role MessAdmin`. The script prompts for name, email and a hidden password. NODE_ENV=test selects test storage. Run `npm.cmd start` afterwards. This script cannot grant new roles to an existing account.

A signed-in warden creates a Staff Leader via POST /api/staff-leaders with a unique email, name, password, role StaffLeader and batch containing label, shift (Morning, Afternoon or Evening) and workers (1–99). Public privileged registration stays disabled. For the local prototype the warden sets the starting password. Use an invitation or password setup flow before real deployment.

## Cleaning contracts

All calls require a bearer token. The date is YYYY-MM-DD in India. Use one of the mobile slot strings `Morning (9AM - 12PM)`, `Afternoon (1PM - 4PM)` or `Evening (5PM - 8PM)`.

| Method and path | Actor and input | Result |
|---|---|---|
| POST /api/cleanings | Hosteller sends roomNumber, date, slot. Optional hostellerId must match the session | 201 Pending, future bookings only |
| GET /api/cleanings | Hosteller, Warden, StaffLeader | Own history, all requests with hosteller names, or assigned jobs without hosteller IDs and feedback respectively |
| GET /api/staff-leaders | Warden sends date and slot as URL-encoded query parameters | Array of id, name, batch, available and shiftMatch. A shift match is advisory |
| PATCH /api/cleanings | Warden sends id, status Allotted, leaderId before the slot starts | Dispatches a Pending request |
| PATCH /api/cleanings | Warden sends id and status Rejected | Releases a pending room for another booking |
| PATCH /api/cleanings | Assigned leader sends id and status Review Needed | Allowed from slot start. Submission retains the batch reservation |
| PATCH /api/cleanings | Booking owner sends id, status Feedback Provided, integer rating 1–5 and optional comment up to 500 characters | One review after leader submission |
| PATCH /api/cleanings | Warden sends id and status Completed | Final verification after feedback |

PATCH returns HTTP 200 with `{"success":true}` on success. Reload the list afterwards. Errors include 400 for invalid payloads, 401 for authentication, 403 for forbidden roles and 409 for state, ownership, timing or uniqueness conflicts. One batch handles one room per slot. Room numbers are campus-wide until a building identifier is introduced.

The demo remains offline. The opt-in emulator client uses a scoped Staff Leader response, dispatches by leader ID and handles bin and cleaning refreshes independently. See [emulator setup](../docs/android.md).

## Marketplace and pickup contracts

Use bearer authentication. Each listing belongs to the issuing MessAdmin. Each NonHosteller can place one reservation per listing for one or more servings. The prototype caps each listing at 1,000 servings to bound the embedded booking array. Stock and reservations change together in a single conditional MongoDB write.

| Route | Input and caller | Result |
|---|---|---|
| POST /api/food | MessAdmin sends title, description, price per serving in rupees, quantity, pickupLocation, pickupStart, pickupEnd and expiresAt | 201 with listing, remaining stock and revision 0 |
| GET /api/food | MessAdmin or NonHosteller | Own unarchived listings including SoldOut and Expired, or currently bookable listings for students |
| PATCH /api/food/:id | Owner sends current revision and changed fields | Updated listing and incremented revision. Editable before first booking and before expiry |
| DELETE /api/food?id=… | Owner | 204 archives listing. Outstanding pickups block archival until the pickup deadline. Booking history remains accessible |
| POST /api/reservations | NonHosteller sends listingId, quantity and current revision | 201 with booking ID, totalPaise, pickup details and opaque token |
| GET /api/reservations | NonHosteller | Own history, newest first. Only Reserved rows include a token |
| POST /api/reservations/redeem | Listing owner sends token | 200 with title, quantity and redeemedAt. A second attempt returns 409 |

Times must be ISO timestamps with Z or an explicit offset. The booking deadline expiresAt can precede pickupStart but cannot exceed pickupEnd. Pickup starts inclusively and ends exclusively. A booking deadline concerns reservations only. No food safety measurement or payment processing is implied. A 409 means the requested operation could not proceed. Refresh the listing or booking history before retrying.

The mobile app encodes the reservation token in the QR code. The Mess Admin can submit the token to the redemption route. Treat it as a bearer credential. Anyone with a screenshot can present it first. No student details or reusable demo codes are encoded. The local API reconstructs an unredeemed code from the booking ID using a private key and stores only the code digest in MongoDB. Keep pickup.key private alongside local-auth.json in the corresponding Windows profile data directory. Losing or replacing this key prevents existing outstanding codes from redeeming. Development and test databases use separate keys.

Run `npm.cmd test` in backend for the API tests. The test suite submits token strings directly. The Android emulator verified marketplace booking and manual pickup-code redemption. Optical scanning remains unverified.

## Eco Points

The local prototype uses participation points. A Hosteller receives one point when the warden resolves a cleaning request after student feedback, regardless of the rating. A NonHosteller receives one point when the issuing mess redeems a reservation, regardless of serving count. Merely reserving food, submitting feedback or simulating bins earns nothing. These credits do not represent measured environmental impact.

Each final transition saves its credit in the same MongoDB write as the verification or redemption. A repeated transition cannot post another credit. Listings retain their booking records after archival. Existing profile points form the opening balance. Earlier events without recorded credits are excluded. There is no endpoint for clients to grant or spend points.

Authenticated students can request `GET /api/eco-points?page=1` for their own wallet. The result includes openingBalance, balance, count, page, pageSize and entries. Each entry has an activity name, timestamp (at), reference ID and points. Pages contain up to 25 entries, newest first. Login and `GET /api/auth/me` return the computed balance as ecoPoints.

## Simulated bins

The dedicated simulated collection starts empty. Each record and history response carries `source: simulated`. A warden controls a synthetic fill level. There is no hardware connection, device telemetry or push notification service.

| Method and route | Access and input | Result |
|---|---|---|
| GET /api/bins | Hosteller or Warden | Latest readings, fullest first. Includes revision, observedAt, lastEmptied and criticalSince |
| POST /api/bins | Warden sends location | 201 with an empty simulated bin at revision 0. Locations are unique after case and space normalization |
| PATCH /api/bins/:id | Warden sends action simulate, current revision and integer capacityLevel from 0 through 100 | Saves a reading and increments revision. A stale update returns 409. Refresh before retrying |
| PATCH /api/bins/:id | Warden sends action empty and current revision | Sets level to zero, records emptying time and clears any active alert |
| GET /api/bins/alerts | Warden | Current critical bins, oldest open alert first |
| GET /api/bins/:id/history | Warden | Latest 100 events, newest first, including actor ID, action, level, revision, timestamp and alert transitions |

Normal is below 50%, Warning is 50–79%, and Critical starts at 80%. Repeated critical readings preserve the initial alert time. A lower reading below 80% clears the alert. Only an explicit empty action updates lastEmptied after initialization. These are last-known values, so check observedAt when assessing freshness.

The emulator client retains the simulated label and refreshes wallet data on login and pull-to-refresh. The independent mobile demo continues to use its own fixtures.
