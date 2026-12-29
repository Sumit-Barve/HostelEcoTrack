# Run from the development workspace on Windows. Never installs or publishes.
[CmdletBinding()]
param([string]$InspectOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Test-Path Env:WS_DEV_PASS) { throw 'Signing environment variable already in use' }
if ((Get-Content app.json -Raw | ConvertFrom-Json).expo.android.package -ne 'com.wastesmart.vesitdev') {
    throw 'Unexpected application ID'
}
$base = Join-Path $PSScriptRoot '.tmp\android-dev'
$env:JAVA_HOME = "$base\jdk"
$env:ANDROID_HOME = "$base\sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = "$base\user"
$env:GRADLE_USER_HOME = "$base\gradle-cache"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:EXPO_PUBLIC_WASTESMART_MODE = 'demo'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:NODE_ENV = 'production'
$tools = "$env:ANDROID_HOME\build-tools\36.0.0"
function Invoke-DevBuild {
    foreach ($path in @("$env:JAVA_HOME\bin\keytool.exe", "$tools\aapt2.exe", "$tools\apksigner.bat",
        "$env:ANDROID_HOME\build-tools\35.0.0\aapt2.exe",
        "$env:ANDROID_HOME\platforms\android-36\android.jar", "$env:ANDROID_HOME\ndk\27.1.12297006\source.properties",
        "$env:ANDROID_HOME\cmake\3.22.1\bin\cmake.exe")) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing build prerequisite $path" }
    }
    # Ninja 1.10 cannot stat some React Native headers through the full cache path.
    # Use a short, temporary drive alias for this same cache, without moving any files.
    $cache = $env:GRADLE_USER_HOME
    if (!(Test-Path $cache)) { New-Item -ItemType Directory -Path $cache | Out-Null }
    $drive = 'W:'
    if ([IO.DriveInfo]::GetDrives().Name -contains "$drive\") { throw 'W: is already in use' }
    & subst.exe $drive $cache
    if ($LASTEXITCODE) { throw 'Could not map temporary Gradle cache drive' }
    try {
        $env:GRADLE_USER_HOME = "$drive\"
        Push-Location android
        try {
            & .\gradlew.bat --no-daemon --max-workers=3 "-Pandroid.builder.sdkDownload=false" "-PreactNativeArchitectures=x86_64,arm64-v8a" :app:assembleRelease
            if ($LASTEXITCODE) { throw 'Gradle build failed' }
        } finally {
            Pop-Location
        }
    } finally {
        $env:GRADLE_USER_HOME = $cache
        if ((& subst.exe) -contains "$drive\: => $cache") {
            & subst.exe $drive /D
            if ($LASTEXITCODE) { throw 'Could not detach Gradle cache drive' }
        }
    }
}

$unsigned = "$PSScriptRoot\android\app\build\outputs\apk\release\app-release-unsigned.apk"
function Assert-DevArtifact([string]$file) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw 'APK missing' }
    $info = & "$tools\aapt2.exe" dump badging $file
    if ($LASTEXITCODE -or !($info -match "^package: name='com\.wastesmart\.vesitdev' ") -or
        !($info -match "^application-label:'WasteSmart Dev'$")) { throw 'Unexpected Dev identity' }
    if ($info -match 'android.permission.(RECORD_AUDIO|USE_BIOMETRIC|USE_FINGERPRINT|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|SYSTEM_ALERT_WINDOW)' -or
        $info -match '^application-debuggable') { throw 'Unexpected permissions or debuggable release' }
    if (!($info -match "name='android.permission.CAMERA'")) { throw 'Camera permission missing' }
    $abis = $info -match '^native-code:'
    if (!($abis -match 'arm64-v8a') -or !($abis -match 'x86_64')) { throw 'Missing ABI' }
    $info | Select-String '^package:|^application-label:|^native-code:|^uses-permission:'
    $xml = & "$tools\aapt2.exe" dump xmltree --file AndroidManifest.xml $file
    if ($LASTEXITCODE -or !($xml -match 'android:scheme.*="wastesmartvesitdev"') -or
        $xml -match '"wastesmart"|expo.modules.updates.EXPO_UPDATE_URL' -or
        !($xml -match 'android:allowBackup.*=false$')) { throw 'Check merged manifest' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $package = [IO.Compression.ZipFile]::OpenRead($file)
    try {
        $bundle = $package.GetEntry('assets/index.android.bundle')
        if (!$bundle -or !$bundle.Length) { throw 'Missing embedded JavaScript' }
    } finally {
        $package.Dispose()
    }
    $updates = $xml | Select-String 'expo\.modules\.updates\.ENABLED"' -Context 0,1
    if (!$updates -or !($updates.Context.PostContext -match 'android:value.*=false$')) {
        throw 'Cannot confirm OTA is disabled'
    }
    & "$tools\zipalign.exe" -c -P 16 4 $file
    if ($LASTEXITCODE) { throw 'APK alignment failed' }
}
if ($PSBoundParameters.ContainsKey('InspectOnly')) {
    Assert-DevArtifact $InspectOnly
    & "$tools\apksigner.bat" verify --verbose --print-certs $InspectOnly
    if ($LASTEXITCODE) { throw 'Signature verification failed' }
    Get-FileHash -LiteralPath $InspectOnly -Algorithm SHA256 | Format-List
    return
}
Invoke-DevBuild
Assert-DevArtifact $unsigned
# Keep the Dev-only signing identity outside Git. DPAPI binds the password to this Windows user.
$private = Join-Path $env:LOCALAPPDATA 'WasteSmartDev\signing'
$store = "$private\vesitdev.p12"
$secret = "$private\vesitdev.dpapi"
if (!(Test-Path $private)) { New-Item -ItemType Directory -Path $private | Out-Null }
if ((Test-Path $store) -ne (Test-Path $secret)) { throw 'Incomplete signing identity. Restore the original pair.' }
try {
    if (!(Test-Path $store)) {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $env:WS_DEV_PASS = [Convert]::ToBase64String($bytes)
        $secure = ConvertTo-SecureString $env:WS_DEV_PASS -AsPlainText -Force
        ConvertFrom-SecureString $secure | Out-File -LiteralPath $secret -NoClobber -Encoding ascii
        & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -alias vesitdev -keyalg RSA -keysize 3072 -validity 3650 -storetype PKCS12 -keystore $store -storepass:env WS_DEV_PASS -dname 'CN=WasteSmart Dev'
        if ($LASTEXITCODE) { throw 'Dev key generation failed' }
    } else {
        $secure = ConvertTo-SecureString (Get-Content -LiteralPath $secret)
        $env:WS_DEV_PASS = [Net.NetworkCredential]::new('', $secure).Password
    }
    $out = Join-Path $base ("WasteSmart-Dev-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".apk")
    if (Test-Path $out) { throw 'Output already exists' }
    & "$tools\apksigner.bat" sign --ks $store --ks-key-alias vesitdev --ks-pass env:WS_DEV_PASS --out $out $unsigned
    if ($LASTEXITCODE) { throw 'APK signing failed' }
} finally {
    $env:WS_DEV_PASS = $null
}
& "$tools\apksigner.bat" verify --verbose --print-certs $out
if ($LASTEXITCODE) { throw 'Invalid APK signature' }
Assert-DevArtifact $out
Get-FileHash -LiteralPath $out -Algorithm SHA256 | Format-List
