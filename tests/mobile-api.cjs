// Run with node tests/mobile-api.cjs after building backend. Uses only the isolated test DB.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const ts = require('typescript'),
  fs = require('node:fs'),
  Module = require('node:module');
const vault = new Map();
const native = {
  'react-native': { Platform: { OS: 'android' } },
  'expo-device': { isDevice: false },
  'expo-secure-store': {
    getItemAsync: async (k) => vault.get(k),
    setItemAsync: async (k, v) => vault.set(k, v),
    deleteItemAsync: async (k) => vault.delete(k),
  },
  'expo-crypto': { randomUUID },
  '@react-native-async-storage/async-storage': {
    getItem: () => assert.fail('Unexpected demo read'),
    setItem: () => assert.fail('Unexpected demo write'),
  },
};
const load = Module._load;
Module._load = function (name, ...args) {
  return native[name] ?? load.call(this, name, ...args);
};
require.extensions['.ts'] = (mod, path) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(path, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    path,
  );
global.__DEV__ = true;
process.env.EXPO_PUBLIC_WASTESMART_MODE = 'emulator';
const { createAppStore } = require('../src/store/useStore.ts');
const { client, API_BASE_URL } = require('../src/lib/api.ts');
test('mobile store to Express and MongoDB on loopback', async (t) => {
  assert.equal(API_BASE_URL, 'http://127.0.0.1:4185');
  const { startDatabase } = await import('../backend/dist/database.js');
  const { createApp } = await import('../backend/dist/app.js');
  const { operator, createAccount } = await import('../backend/dist/accounts.js');
  const close = await startDatabase(true);
  let server;
  try {
    const key = randomUUID().slice(0, 8),
      password = randomUUID();
    const email = (role) => role.toLowerCase() + key + '@example.invalid';
    for (const role of ['Warden', 'MessAdmin'])
      await createAccount(
        operator.parse({ name: 'Campus Operator', email: email(role), password, role }),
      );
    let time = Date.parse('2099-04-12T08:00:00+05:30');
    server = (await createApp(() => time)).listen(4185, '127.0.0.1');
    await once(server, 'listening');
    const make = async () => {
      const s = createAppStore().getState;
      await s().loadStoredAuth();
      return s;
    };
    let state = await make();
    const ok = async (promise) => {
      const r = await promise;
      assert.equal(r.success, true, r.error);
      return r;
    };
    const read = async () => {
      await state().fetchGlobalData();
      assert.equal(state().error, null);
    };
    const login = async (role) => {
      if (state().user) await ok(state().logout());
      await ok(state().login(email(role), password));
      await read();
    };
    const register = async (role) => {
      if (state().user) await ok(state().logout());
      await ok(state().register('Test Student', email(role), password, role));
      await read();
    };
    await t.test('student registration, restore, revocation', async () => {
      await register('Hosteller');
      const api = client(state().token);
      state = await make();
      assert.equal(state().user.role, 'Hosteller');
      await ok(state().logout());
      await assert.rejects(api.me(), /expired/);
    });
    await t.test('dispatch, submission, review, points and simulated bins', async () => {
      await login('Hosteller');
      await ok(state().bookCleaning('A' + key + '1', '2099-04-12', 'Morning (9AM - 12PM)'));
      const job = state().cleanings[0];
      await login('Warden');
      const label = 'Team ' + key;
      await ok(
        state().serverTask(async (api) => {
          await api.registerLeader('Demo Leader', email('StaffLeader'), password, {
            label,
            shift: 'Morning',
            workers: 4,
          });
          const bin = await api.addBin(label);
          await api.readBin(bin._id, bin.revision, 85);
          assert.equal((await api.history(bin._id)).events[0].alertChange, 'opened');
        }),
      );
      await ok(state().loadRoster(job));
      const leader = state().leaders.find((u) => u.batch.label === label);
      await ok(state().updateCleaningStatus(job._id, 'Allotted', leader.id));
      await login('StaffLeader');
      assert.equal(state().cleanings[0]._id, job._id);
      time += 3600000;
      await ok(state().submitCleaning(job._id));
      await login('Hosteller');
      assert.equal(state().bins.find((b) => b.location === label).source, 'simulated');
      await ok(state().giveFeedback(job._id, 5, 'Good'));
      await login('Warden');
      await ok(state().resolveCleaning(job._id));
      await login('Hosteller');
      assert.equal(state().cleanings[0].status, 'Completed');
      assert.equal(state().wallet.balance, 1);
    });
    await t.test('publish, edit, reserve, redeem, refresh and archive', async () => {
      await login('MessAdmin');
      const pickup = {
        quantity: 3,
        pickupLocation: 'Main hall',
        pickupStart: new Date(time).toISOString(),
        pickupEnd: new Date(time + 3600000).toISOString(),
        expiresAt: new Date(time + 1800000).toISOString(),
      };
      const publish = (item) =>
        state().postFoodItem('Dal Rice', 'Pickup from main hall', 12.5, pickup, item);
      await ok(publish());
      await ok(publish(state().foodItems[0]));
      const id = state().foodItems[0]._id;
      await register('NonHosteller');
      const item = state().foodItems.find((f) => f._id === id);
      const { token } = await ok(state().reserveFood(item, 2));
      assert.equal(state().receipts[0].totalPaise, 2500);
      await login('MessAdmin');
      assert.equal(state().foodItems[0].remaining, 1);
      const redeem = () =>
        state().serverTask(async (api) => {
          await api.redeem(token);
        });
      await ok(redeem());
      assert.equal((await redeem()).success, false);
      await ok(state().deleteFoodItem(id));
      await login('NonHosteller');
      assert.equal(state().receipts[0].status, 'Redeemed');
      assert.equal(state().wallet.balance, 1);
      await ok(state().logout());
    });
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await close();
  }
});
