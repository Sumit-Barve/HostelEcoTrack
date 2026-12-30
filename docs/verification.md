# Verification and scope

Tested on Windows with Node.js 26.15.1, Expo SDK 54, Edge and an Android API 36 emulator. All test accounts and figures are synthetic.

| Check | Result |
|---|---|
| Fresh mobile installation | npm ci, TypeScript and web export passed |
| Mobile suite | 20 tests passed |
| Backend | TypeScript build passed. All 25 tests passed in five consecutive runs after enabling journaled writes. |
| Mobile store to API | 4 test results passed, including the parent suite |
| Browser | Five roles restored sessions after page reload. Cleaning, meal reservation and reset ran at 320 px width. |
| Android Expo Go | Five roles used the loopback API. A premature submission failed, then the assigned leader submitted after the test API clock advanced. A student rated the work and the warden resolved it. |
| Food pickup | A booking reduced three servings to two. The API accepted the pickup token once and rejected a duplicate with HTTP 409. |
| Standalone Android | A local Dev build passed package, permission and signature checks. Standalone launch and camera scanning remain untested. |

[Staff assignment](android/screenshots/review-staff.png) · [Student review](android/screenshots/review-verify.png) · [Completed job](android/screenshots/review-history.png) · [Redeemed meal](android/screenshots/review-redeemed.png)

### Cleaning status after a restart

During repeated Windows tests, a resolved cleaning record occasionally returned an earlier status after an immediate database restart. The local connection now requests journal acknowledgement for each write. A regression check verifies this setting, and the workflow test restarts MongoDB and checks the status, assigned leader and rating. All five reruns on 30 December 2026 retained the completed record.

## Repeat the browser checks

Start the demo as described in the [README](../README.md). From a second terminal with Microsoft Edge installed, run the commands below. The scripts use disposable browser contexts and allow only loopback requests. The second script resets its own demo records.

```sh
npm install --prefix .tmp --no-save playwright-core@1.66.1
node tests/web-check.cjs
node tests/web-flow.cjs
```

The server and integration tests use their own local database. See [API setup](../backend/LOCAL.md) before running them.

## Before distribution

The last npm audit on 29 December 2026 reported 8 high and 11 moderate mobile dependency findings and zero backend findings. These counts include parent dependencies. Review the URL parsing path in Expo Router, the SVG dependency tree and the Expo CLI and Metro tools before deployment. Rerun npm audit in both package directories. Use trusted assets and keep development servers on loopback.

Expo Doctor passed 17 of 18 checks. This repository maintains the native Android project alongside app.json, so changes to permissions, app identity and icons need to be verified in both places.

Bin tests use simulated readings. They do not verify physical sensors or Firebase connectivity.
