import { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAccount, operator } from '../src/accounts.js';

export async function binChecks(t: TestContext) {
  let clock = Date.parse('2027-01-01T00:00:00Z');
  const api = request(await createApp(() => clock));
  const creds = () => ({
    name: 'Test Account',
    password: randomUUID(),
    email: randomUUID() + '@example.invalid',
  });
  const { name, email, password } = creds();
  await createAccount(operator.parse({ name, email, password, role: 'Warden' }));
  const login = async (server: typeof api) => {
    const result = await server.post('/api/auth/login').send({ email, password }).expect(200);
    return 'Bearer ' + result.body.token;
  };
  const student = async (role: string) => {
    const result = await api
      .post('/api/auth/register')
      .send({ ...creds(), role })
      .expect(201);
    return 'Bearer ' + result.body.token;
  };
  const w = await login(api),
    h = await student('Hosteller'),
    visitor = await student('NonHosteller');
  const location = 'Test Hall ' + randomUUID();
  const path = '/api/bins';
  const create = (token: string, data: object) =>
    api.post(path).set('Authorization', token).send(data);
  const read = (token: string, suffix = '') => api.get(path + suffix).set('Authorization', token);
  const bin = (await create(w, { location }).expect(201)).body;
  const url = path + '/' + bin._id;
  const patch = (body: object, token = w) => api.patch(url).set('Authorization', token).send(body);
  const simulate = (revision: number, capacityLevel: number) =>
    patch({ action: 'simulate', revision, capacityLevel });
  const history = () => read(w, '/' + bin._id + '/history').expect(200);
  const alerts = async () =>
    (await read(w, '/alerts').expect(200)).body.filter((v: { _id: string }) => v._id === bin._id);
  await t.test('simulated bin creation, ownership restrictions and validation', async () => {
    assert.equal(bin.source, 'simulated');
    assert.equal(bin.capacityLevel, 0);
    await api.get(path).expect(401);
    await create(h, { location }).expect(403);
    await create(w, { location: location.toLowerCase().replace(' ', '   ') }).expect(409);
    await create(w, { location, source: 'hardware' }).expect(400);
    await read(visitor).expect(403);
    await read(h, '/alerts').expect(403);
    await read(h, '/' + bin._id + '/history').expect(403);
    await patch({ action: 'empty', revision: 0 }, h).expect(403);
    for (const n of [-1, 101, 1.5]) await simulate(0, n).expect(400);
    await patch({ revision: 0, action: 'simulate', capacityLevel: 5, status: 'Critical' }).expect(
      400,
    );
  });
  await t.test('thresholds, one sustained alert, emptying and reopening', async () => {
    let revision = 0;
    for (const [n, status] of [
      [49, 'Normal'],
      [50, 'Warning'],
      [79, 'Warning'],
      [80, 'Critical'],
      [100, 'Critical'],
    ] as const) {
      clock += 1000;
      const { body } = await simulate(revision++, n).expect(200);
      assert.equal(body.status, status);
      assert.equal(body.lastEmptied, bin.lastEmptied);
      const active = await alerts();
      assert.equal(active.length, n >= 80 ? 1 : 0);
      if (n === 100) assert.equal(active[0].criticalSince, new Date(clock - 1000).toISOString());
    }
    clock += 1000;
    const empty = (await patch({ action: 'empty', revision }).expect(200)).body;
    assert.equal(empty.lastEmptied, new Date(clock).toISOString());
    assert.equal(empty.capacityLevel, 0);
    assert.deepEqual(await alerts(), []);
    await simulate(revision, 89).expect(409);
    clock += 1000;
    const concurrent = await Promise.all([simulate(6, 88), simulate(6, 95)]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
    const records = (await history()).body.events;
    assert.deepEqual(records.map((e: { alertChange?: string }) => e.alertChange).filter(Boolean), [
      'opened',
      'cleared',
      'opened',
    ]);
    assert.equal(records.length, 8);
    const current = (await read(h).expect(200)).body.find(
      (v: { _id: string }) => v._id === bin._id,
    );
    assert.equal(current.source, 'simulated');
    assert.equal(current.events, undefined);
    assert.equal(current.criticalSince, new Date(clock).toISOString());
    const wallet = await api.get('/api/eco-points').set('Authorization', h).expect(200);
    assert.equal(wallet.body.balance, 0);
  });
  await t.test(
    'bin history retains the latest 100 events and a lower reading clears an alert',
    async () => {
      const item = (await create(w, { location: location + ' Annex' }).expect(201)).body;
      for (let rev = 0; rev < 101; rev++) {
        await api
          .patch(path + '/' + item._id)
          .set('Authorization', w)
          .send({ action: 'simulate', revision: rev, capacityLevel: rev === 99 ? 80 : 45 })
          .expect(200);
      }
      const rows = (await read(w, '/' + item._id + '/history').expect(200)).body.events;
      assert.equal(rows.length, 100);
      assert.equal(rows[0].revision, 101);
      assert.equal(rows[99].revision, 2);
      assert.equal(rows[0].alertChange, 'cleared');
      assert.equal(rows[1].alertChange, 'opened');
      const active = (await read(w, '/alerts')).body;
      assert.equal(
        active.some((v: { _id: string }) => v._id === item._id),
        false,
      );
    },
  );
  return async () => {
    const server = request(await createApp());
    const auth = await login(server);
    const active = await server
      .get(path + '/alerts')
      .set('Authorization', auth)
      .expect(200);
    assert.ok(active.body.some((v: { _id: string }) => v._id === bin._id));
    const { body } = await server
      .get(url + '/history')
      .set('Authorization', auth)
      .expect(200);
    assert.equal(body.events[0].revision, 7);
    assert.equal(body.events[0].alertChange, 'opened');
  };
}
