const test = require('node:test');
const assert = require('node:assert/strict');
const read = (file) => require('node:fs').readFileSync(file, 'utf8');
const { expo } = require('../app.json');
const gradle = read('android/app/build.gradle');
const manifest = read('android/app/src/main/AndroidManifest.xml');
test('dev package, display name, icon and deep link agree across native and Expo', () => {
  assert.equal(expo.android.package, 'com.wastesmart.vesitdev');
  assert.equal(expo.name, 'WasteSmart Dev');
  assert.equal(expo.scheme, 'wastesmartvesitdev');
  assert.equal(expo.icon, './assets/dev.png');
  assert.match(gradle, /applicationId 'com\.wastesmart\.vesitdev'/);
  assert.match(manifest, /android:scheme="wastesmartvesitdev"/);
  assert.doesNotMatch(manifest, /android:scheme="wastesmart"/);
  assert.match(manifest, /android:icon="@drawable\/dev_launcher"/);
  assert.match(read('android/app/src/main/res/values/strings.xml'), />WasteSmart Dev</);
});
test('no linked project, OTA, installer or remote URL', () => {
  assert.equal(expo.extra.eas, undefined);
  assert.equal(expo.updates.enabled, false);
  assert.equal(expo.updates.url, undefined);
  assert.deepEqual(require('../eas.json').build, {});
  assert.doesNotMatch(JSON.stringify(require('../package.json').scripts), /run:android|eas |adb /);
  assert.match(manifest, /updates.ENABLED" android:value="false"/);
  assert.match(manifest, /EXPO_UPDATES_CHECK_ON_LAUNCH" android:value="NEVER"/);
  const api = read('src/lib/api.ts');
  assert.deepEqual([...new Set(api.match(/https?:\/\/[\w.:]+/g))], ['http://127.0.0.1:4185']);
});

test('only the development Android emulator may select the local API', () => {
  const ts = require('typescript');
  const code = ts.transpileModule(read('src/lib/api.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [dev, mode, platform, device, enabled] of [
    [true, undefined, 'android', false, false],
    [true, 'emulator', 'android', true, false],
    [true, 'emulator', 'web', false, false],
    [false, 'emulator', 'android', false, false],
    [true, 'emulator', 'android', false, true],
  ]) {
    const result = {};
    const imports = (name) => {
      if (name === 'react-native') return { Platform: { OS: platform } };
      if (name === 'expo-device') return { isDevice: device };
      if (name === './models') return { session: require('zod').z.unknown() };
      return require(name);
    };
    require('node:vm').runInNewContext(code, {
      exports: result,
      require: imports,
      __DEV__: dev,
      process: { env: { EXPO_PUBLIC_WASTESMART_MODE: mode } },
    });
    assert.equal(result.USE_MOCK, !enabled);
    assert.equal(result.API_BASE_URL, enabled ? 'http://127.0.0.1:4185' : '');
  }
});

test('main Android manifest only requests camera for QR, with no overlay or legacy storage grants', () => {
  assert.equal(expo.android.allowBackup, false);
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android.permission.CAMERA"/);
  assert.doesNotMatch(manifest, /SYSTEM_ALERT_WINDOW/);
  for (const permission of [
    'RECORD_AUDIO',
    'USE_BIOMETRIC',
    'USE_FINGERPRINT',
    'READ_EXTERNAL_STORAGE',
    'WRITE_EXTERNAL_STORAGE',
  ]) {
    const name = 'android.permission.' + permission;
    assert.ok(expo.android.blockedPermissions.includes(name));
    assert.ok(manifest.includes('android:name="' + name + '" tools:node="remove"'));
  }
});

test('development launcher binds TCP listeners to loopback only', () => {
  const { execFileSync } = require('node:child_process');
  assert.match(require('../package.json').scripts.start, /--require .\/local-metro\.cjs /);
  const program = `
    const net = require('node:net');
    for (const args of [[0, undefined], [{port:0}], [0]]) {
      const server = net.createServer();
      server.listen(...args, () => {
        console.log(server.address().address);
        server.close();
      });
    }
  `;
  const result = execFileSync(process.execPath, ['--require', './local-metro.cjs', '-e', program], {
    encoding: 'utf8', timeout: 10000,
  });
  assert.deepEqual(result.trim().split(/\s+/), Array(3).fill('127.0.0.1'));
});
