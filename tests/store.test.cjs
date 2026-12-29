const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const Module = require('node:module');
const db = new Map();
const vault = new Map();
let offline = false,
  live = false,
  response;
const storage = {
  getItem: async (k) => db.get(k) ?? null,
  setItem: async (k, v) => {
    if (offline) throw Error('disk full');
    db.set(k, v);
  },
};
const mocks = {
  '@react-native-async-storage/async-storage': storage,
  'expo-crypto': { randomUUID: require('node:crypto').randomUUID },
  'expo-secure-store': {
    isAvailableAsync: async () => true,
    getItemAsync: async (k) => vault.get(k) ?? null,
    setItemAsync: async (k, v) => vault.set(k, v),
    deleteItemAsync: async (k) => vault.delete(k),
  },
};
const load = Module._load;
Module._load = function (name, ...args) {
  return mocks[name] ?? load.call(this, name, ...args);
};
require.extensions['.ts'] = (mod, path) => {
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
};
const api = require('../src/lib/api.ts');
const { createAppStore } = require('../src/store/useStore.ts');
const { parsePrice } = require('../src/lib/models.ts');
let state;
async function restart() {
  state = createAppStore().getState;
  await state().loadStoredAuth();
}
const ok = async (promise) => {
  const result = await promise;
  assert.equal(result.success, true, result.error);
  return result;
};
const fail = async (promise) => assert.equal((await promise).success, false);
const login = (name) => ok(state().login(name + '@demo.com', 'demo123'));
const logout = () => ok(state().logout());
const slot = 'Morning (9AM - 12PM)';
const date = '2099-01-20';
beforeEach(async () => {
  db.clear();
  vault.clear();
  offline = false;
  live = false;
  api.USE_MOCK = true;
  api.API_BASE_URL = '';
  global.fetch = async (...args) => {
    assert.ok(live);
    return response(...args);
  };
  await restart();
});
test('no old session reuse, invalid login and role checks', async () => {
  db.set('token', 'original');
  db.set('user', 'original');
  await restart();
  assert.equal(state().user, null);
  await fail(state().login('', ''));
  await fail(state().login('warden@demo.com', 'wrong'));
  await login('hosteller');
  assert.equal(state().user.ecoPoints, 1450);
  await fail(state().updateCleaningStatus('cl1', 'Rejected'));
  await fail(state().deleteFoodItem('fd1'));
  await fail(state().resetDemo());
  await ok(state().simulateBins());
  assert.ok(state().bins.every((b) => b.capacityLevel <= 100));
  await logout();
  assert.equal(db.get('token'), 'original');
});
test('registration, secure credential isolation, restart and confirmed reset action', async () => {
  const register = () =>
    state().register('Demo Student', 'student@example.org', 'samplepass', 'Hosteller');
  await fail(state().register('123', 'invalid', 'a', 'Warden'));
  await ok(register());
  await restart();
  assert.equal(state().user.name, 'Demo Student');
  assert.ok(!JSON.stringify([...db]).includes('samplepass'));
  await logout();
  await fail(register());
  await restart();
  await ok(state().login('student@example.org', 'samplepass'));
  await logout();
  db.set('foreign', 'keep');
  await ok(state().resetDemo());
  assert.equal(db.get('foreign'), 'keep');
  assert.equal(vault.size, 0);
  await fail(state().login('student@example.org', 'samplepass'));
});
test('room comparisons ignore repeated spaces and case after restart', async () => {
  await login('hosteller');
  await ok(state().bookCleaning(' a  210 ', date, slot));
  await restart();
  assert.equal(state().cleanings[0].roomNumber, 'A 210');
  await fail(state().bookCleaning('A 210', date, slot));
});
test('cleaning booking, duplicate, allocation, rejection and restart', async () => {
  await login('hosteller');
  for (const d of ['', '2020-01-01', '2099-02-30'])
    await fail(state().bookCleaning('204', d, slot));
  await fail(state().bookCleaning('!', date, slot));
  await ok(state().bookCleaning('A-201', date, slot));
  await fail(state().bookCleaning('A-201', date, slot));
  const id = state().cleanings[0]._id;
  await logout();
  await login('warden');
  assert.equal(state().cleanings[0]._id, id);
  await fail(state().updateCleaningStatus(id, 'Allotted', '123'));
  await ok(state().updateCleaningStatus(id, 'Allotted', 'alpha'));
  await fail(state().updateCleaningStatus(id, 'Rejected'));
  await ok(state().updateCleaningStatus('cl1', 'Rejected'));
  await logout();
  await login('hosteller');
  await restart();
  assert.equal(state().cleanings[0].assignedStaff, 'Rajesh (Lead)');
  assert.equal(state().cleanings[1].status, 'Rejected');
});
test('listing validation, deletion, single reservation and account-specific history', async () => {
  await login('messadmin');
  for (const price of ['', '-1', '1e2', 'Infinity', '1.222'])
    assert.ok(Number.isNaN(parsePrice(price)));
  await fail(state().postFoodItem('a', '   ', 0));
  await fail(state().postFoodItem('Rice', 'Long description', Infinity));
  await ok(state().deleteFoodItem('fd1'));
  await fail(state().deleteFoodItem('fd1'));
  response = async () => Response.json({ ok: false, message: 'Deletion refused' });
  await fail(state().deleteFoodItem('fd1'));
  response = async () => new Response(null, { status: 200 });
  await fail(state().deleteFoodItem('fd1'));
  await ok(state().postFoodItem('Rice', 'Fresh cooked rice', 12.5));
  await logout();
  await login('nonhosteller');
  const f = state().foodItems[0];
  assert.equal(f.title, 'Rice');
  const results = await Promise.all([state().reserveFood(f), state().reserveFood(f)]);
  assert.equal(results.filter((r) => r.success).length, 1);
  await fail(state().reserveFood(f));
  await restart();
  assert.match(state().bookings[0].token, /^DEMO-/);
  await logout();
  await login('messadmin');
  assert.equal(state().foodItems[0].status, 'SoldOut');
  assert.equal(state().bookings.length, 0);
  await logout();
  await login('nonhosteller');
  assert.equal(state().bookings.length, 1);
});
test('disk errors do not create false successes or overwrite corrupted data', async () => {
  await login('warden');
  offline = true;
  await fail(state().simulateBins());
  await fail(state().updateCleaningStatus('cl1', 'Rejected'));
  assert.equal(state().cleanings[0].status, 'Pending');
  offline = false;
  db.set([...db.keys()][0], '{');
  await restart();
  assert.ok(state().error);
  await fail(state().login('warden@demo.com', 'demo123'));
  assert.equal([...db.values()][0], '{');
});
async function server(role) {
  live = true;
  api.USE_MOCK = false;
  api.API_BASE_URL = 'https://mock.invalid';
  await restart();
  response = async () =>
    Response.json({
      token: 'test',
      user: { _id: 'u4', name: 'Test', email: 'test@example.org', role },
    });
  await login('messadmin');
}
test('server failure, invalid schema, retry, deletion and 401 expiry without fallback', async () => {
  await server('MessAdmin');
  response = async () => {
    throw new TypeError('offline');
  };
  await state().fetchGlobalData();
  assert.match(state().error, /Network/);
  assert.deepEqual(state().foodItems, []);
  response = async () => Response.json([{}]);
  await state().fetchGlobalData();
  assert.match(state().error, /Unexpected/);
  response = async () => Response.json(require('../src/lib/mockData.ts').MOCK_FOOD);
  await state().fetchGlobalData();
  assert.equal(state().error, null);
  response = async () => new Response(null, { status: 503 });
  await fail(state().deleteFoodItem('fd1'));
  assert.equal(state().foodItems.length, 4);
  response = async () => new Response(null, { status: 204 });
  await ok(state().deleteFoodItem('fd1'));
  response = async () => new Response(null, { status: 401 });
  await state().fetchGlobalData();
  assert.equal(state().user, null);
  assert.equal(vault.size, 0);
  assert.match(state().error, /expired/);
});
test('blocked simulation and failed assignment on server', async () => {
  await server('Warden');
  await fail(state().simulateBins());
  response = async (url) =>
    Response.json(url.endsWith('bins') ? [] : require('../src/lib/mockData.ts').MOCK_CLEANINGS);
  await state().fetchGlobalData();
  response = async () => Response.json({ success: false });
  await fail(state().updateCleaningStatus('cl1', 'Allotted', 'Alex'));
  assert.equal(state().cleanings[0].status, 'Pending');
  response = async () => Response.json({ message: 'Rejected' });
  await fail(state().updateCleaningStatus('cl1', 'Allotted', 'Alex'));
  response = async () => Response.json({ success: true });
  await ok(state().updateCleaningStatus('cl1', 'Allotted', 'Alex'));
});
test('logout discards late server response', async () => {
  await server('MessAdmin');
  let finish;
  response = (url) =>
    url.endsWith('/logout')
      ? new Response(null, { status: 204 })
      : new Promise((resolve) => {
          finish = resolve;
        });
  const pending = state().fetchGlobalData();
  await logout();
  finish(Response.json(require('../src/lib/mockData.ts').MOCK_FOOD));
  await pending;
  assert.equal(state().foodItems.length, 0);
  assert.equal(state().user, null);
});
test('timeout aborts transport and permits retry without replacing data', async () => {
  await server('NonHosteller');
  response = async (url, opts) =>
    new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => reject(Error('aborted')));
    });
  const timer = global.setTimeout;
  try {
    global.setTimeout = (callback, ms) => timer(callback, ms === 12000 ? 1 : ms);
    await state().fetchGlobalData();
  } finally {
    global.setTimeout = timer;
  }
  assert.match(state().error, /timed out/);
  assert.equal(state().loading, false);
  await fail(state().reserveFood({ _id: 'fd1' }));
  response = async (url) =>
    Response.json(url.includes('eco-points') ? { balance: 0, count: 0, entries: [] } : []);
  await state().fetchGlobalData();
  assert.equal(state().error, null);
});
test('private server actions cannot use public sign-up or demo account records', async () => {
  await login('hosteller');
  live = true;
  api.USE_MOCK = false;
  api.API_BASE_URL = 'https://mock.invalid';
  await restart();
  assert.equal(state().user, null);
  let requests = 0;
  response = async () => {
    requests++;
    throw Error('unexpected request');
  };
  await fail(state().register('Demo Warden', 'admin@example.org', 'samplepass', 'Warden'));
  await fail(state().resetDemo());
  assert.equal(requests, 0);
  live = false;
  api.USE_MOCK = true;
  api.API_BASE_URL = '';
  await restart();
  assert.equal(state().user.role, 'Hosteller');
});

test('registered leader, exclusive dispatch, student review and warden sign-off', async () => {
  const team = { label: 'Batch Delta', shift: 'Morning', workers: 5 };
  const register = (batch) =>
    state().register('Abhay', 'delta@example.org', 'samplepass', 'StaffLeader', batch);
  await fail(register({ ...team, workers: 0 }));
  await fail(register({ ...team, label: 'Batch Alpha' }));
  await ok(register(team));
  const leader = state().user.id;
  await logout();
  await login('hosteller');
  await ok(state().bookCleaning('205', date, slot));
  const id = state().cleanings[0]._id;
  await ok(state().bookCleaning('206', date, slot));
  const other = state().cleanings[0]._id;
  await logout();
  await restart();
  await login('warden');
  assert.deepEqual(state().leaders.find((u) => u.id === leader).batch, team);
  await ok(state().updateCleaningStatus(id, 'Allotted', leader));
  await fail(state().updateCleaningStatus(other, 'Allotted', leader));
  await fail(state().updateCleaningStatus(id, 'Allotted', 'alpha'));
  await fail(state().resolveCleaning(id));
  await logout();
  await login('staffleader');
  assert.equal(state().cleanings.length, 0);
  await fail(state().submitCleaning(id));
  await logout();
  await ok(state().login('delta@example.org', 'samplepass'));
  assert.deepEqual(
    state().cleanings.map((c) => c._id),
    [id],
  );
  await ok(state().submitCleaning(id));
  await fail(state().submitCleaning(id));
  await fail(state().giveFeedback(id, 5, ''));
  await logout();
  await ok(state().register('Other User', 'other@example.org', 'samplepass', 'Hosteller'));
  await fail(state().giveFeedback(id, 5, ''));
  await logout();
  await login('hosteller');
  for (const rating of [0, 2.5, 6]) await fail(state().giveFeedback(id, rating, ''));
  await fail(state().giveFeedback(id, 4, 'x'.repeat(501)));
  await ok(state().giveFeedback(id, 4, ' Good '));
  await fail(state().giveFeedback(id, 5, ''));
  await fail(state().resolveCleaning(id));
  await logout();
  await login('warden');
  await restart();
  const request = () => state().cleanings.find((c) => c._id === id);
  assert.deepEqual(request().feedback, { rating: 4, comment: 'Good' });
  await ok(state().resolveCleaning(id));
  await fail(state().resolveCleaning(id));
  await logout();
  await login('hosteller');
  await restart();
  assert.equal(request().status, 'Completed');
  assert.ok(request().submittedAt);
});

test('old local snapshot keeps assignments and can link a legacy staff name', async () => {
  await login('warden');
  const [key, value] = [...db][0];
  const old = JSON.parse(value);
  old.users = old.users.filter((u) => u.role !== 'StaffLeader');
  db.set(key, JSON.stringify(old));
  await restart();
  assert.equal(state().leaders.length, 3);
  assert.equal(state().cleanings.find((c) => c._id === 'cl2').assignedStaff, 'Ramesh');
  await ok(state().updateCleaningStatus('cl2', 'Allotted', 'beta'));
  await logout();
  await login('suman');
  assert.equal(state().cleanings[0]._id, 'cl2');
});

test('a bin outage leaves authorized cleaning data visible and reports the failure', async () => {
  await server('Warden');
  response = async (url) =>
    url.endsWith('/bins')
      ? new Response(null, { status: 503 })
      : Response.json(require('../src/lib/mockData.ts').MOCK_CLEANINGS);
  await state().fetchGlobalData();
  assert.ok(state().cleanings.length > 0);
  assert.equal(state().bins.length, 0);
  assert.match(state().error, /503/);
});
test('live logout clears local token even when revocation is offline', async () => {
  await server('Hosteller');
  let revoked = false;
  response = async (url) => {
    revoked = url.endsWith('/api/auth/logout');
    throw new TypeError('offline');
  };
  await logout();
  assert.equal(revoked, true);
  assert.equal(state().user, null);
  assert.equal(vault.size, 0);
  assert.match(state().error, /could not be revoked/);
});
