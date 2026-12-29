# Android development

For a quick walkthrough, use the [browser demo](../README.md#run-the-demo-in-a-browser). It needs no Android tools. The steps below describe an optional isolated Windows setup.

## Test the local API

1. Install the mobile packages with `npm ci`. Follow the [API setup](../backend/LOCAL.md) to provision synthetic operators and start the server. Check that `http://127.0.0.1:4185/health` reports ready.
2. Start a dedicated Android emulator with SDK 54-compatible Expo Go. Disconnect physical devices. Verify the emulator serial in Android Studio. The example below assumes emulator-5580. Substitute the verified emulator serial in every command. Do not target a physical phone.
3. Check existing forwarding with `adb -s emulator-5580 reverse --list`. If ports 4185 and 8094 are unused, run these in PowerShell from the repository root.

```powershell
adb -s emulator-5580 reverse --no-rebind tcp:4185 tcp:4185
adb -s emulator-5580 reverse --no-rebind tcp:8094 tcp:8094
$env:EXPO_PUBLIC_WASTESMART_MODE = 'emulator'
npm.cmd start
```

4. In Expo Go open `exp://127.0.0.1:8094` and check the Local API label. The API uses loopback HTTP for development. Use synthetic credentials only. The public mode flag works only in Android development on an emulator. The browser and release app use demo mode.
5. Stop Metro and the API after testing. Remove only the mappings you created with `adb -s emulator-5580 reverse --remove tcp:4185` and `adb -s emulator-5580 reverse --remove tcp:8094`. Use a fresh terminal for demo mode.

## Optional offline APK build

The Windows helper expects the following local tools under the repository root. They are deliberately excluded from Git.

| Directory | Contents |
|---|---|
| `.tmp/android-dev/jdk` | JDK 17 with bin/java.exe |
| `.tmp/android-dev/sdk` | Android platform 36, Build Tools 35.0.0 and 36.0.0, NDK 27.1.12297006 and CMake 3.22.1 |

Install the tools using the Android SDK Manager and a JDK distribution. Use a short checkout path and leave drive W: free for the helper's temporary Gradle cache mapping. Initial builds need internet access for Gradle and Maven dependencies. From PowerShell run `npm.cmd ci` and then `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\build-dev.ps1`.

The script builds a local offline demo for arm64-v8a and x86_64, checks its identity and signs it with a separate local test key. The app label is WasteSmart Dev and the ID is `com.wastesmart.vesitdev`. OTA updates and automatic backup are disabled. The build does not install or publish the app.

Keep the generated test identity in `%LOCALAPPDATA%\WasteSmartDev\signing` private. The protected password is bound to the Windows user profile. Do not use it for public distribution. Signed files appear under `.tmp/android-dev`. Use the same script with `-InspectOnly` and the exact APK path to check the release. Verify the signer before installing any artifact.
