import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAccount, operator } from '../src/accounts.js';

export async function marketplace(t: TestContext) {
  const start = Date.parse('2099-03-22T12:00:00+05:30');
  let clock = start - 60000;
  const api = request(await createApp(() => clock));
  const account = (role: string) => ({
    role,
    name: 'Test Campus',
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
  });
  const owner = account('MessAdmin'),
    student = account('NonHosteller');
  async function login(server: typeof api, credentials: typeof owner) {
    const { email, password } = credentials;
    const { body } = await server.post('/api/auth/login').send({ email, password }).expect(200);
    return 'Bearer ' + body.token;
  }
  async function admin(input: typeof owner) {
    await createAccount(operator.parse(input));
    return login(api, input);
  }
  async function register(input: typeof student) {
    const { body } = await api.post('/api/auth/register').send(input).expect(201);
    return 'Bearer ' + body.token;
  }
  const chef = await admin(owner),
    stranger = await admin(account('MessAdmin'));
  const a = await register(student),
    b = await register(account('NonHosteller')),
    host = await register(account('Hosteller'));
  const food = '/api/food',
    bookings = '/api/reservations';
  const post = (token: string, path: string, input: object) =>
    api.post(path).set('Authorization', token).send(input);
  const get = (token: string, path: string) => api.get(path).set('Authorization', token);
  const patch = (token: string, id: string, input: object) =>
    api
      .patch(food + '/' + id)
      .set('Authorization', token)
      .send(input);
  const remove = (token: string, id: string) =>
    api.delete(food).query({ id }).set('Authorization', token);
  const reserve = (token: string, listingId: string, quantity = 1, revision = 0) =>
    post(token, bookings, { listingId, quantity, revision });
  const scan = (auth: string, token: string) => post(auth, bookings + '/redeem', { token });
  const listing = {
    title: 'Rice bowl',
    description: 'Vegetable rice and dal',
    price: 12.35,
    quantity: 3,
    pickupLocation: 'Main mess',
    pickupStart: new Date(start).toISOString(),
    expiresAt: new Date(start + 60000).toISOString(),
    pickupEnd: new Date(start + 120000).toISOString(),
  };
  const create = async (input: object = {}) =>
    (await post(chef, food, { ...listing, ...input }).expect(201)).body._id as string;
  const find = async (id: string) =>
    (await get(chef, food).expect(200)).body.find((v: { _id: string }) => v._id === id);
  await t.test('marketplace roles and input validation', async () => {
    await api.get(food).expect(401);
    await get(host, food).expect(403);
    await post(a, food, listing).expect(403);
    await get(chef, bookings).expect(403);
    for (const change of [
      { quantity: 0 },
      { quantity: 1001 },
      { quantity: 1.5 },
      { price: -1 },
      { price: 0.001 },
      { expiresAt: listing.pickupEnd, pickupEnd: listing.pickupStart },
      { pickupEnd: listing.pickupStart },
      { expiresAt: '2098-01-01T00:00:00Z' },
      { remaining: 99 },
    ]) {
      await post(chef, food, { ...listing, ...change }).expect(400);
    }
  });
  const id = await create();
  await t.test('owner-only edits, stale revisions, free meals and deletion', async () => {
    const temp = await create({ price: 0 });
    await patch(stranger, temp, { revision: 0, price: 100 }).expect(409);
    await remove(stranger, temp).expect(409);
    assert.equal((await get(stranger, food)).body.length, 0);
    await remove(chef, temp).expect(204);
    await reserve(a, temp).expect(409);
    await patch(chef, id, { revision: 0, quantity: 4 }).expect(200);
    assert.equal((await find(id)).remaining, 4);
    await patch(chef, id, { revision: 0, price: 10 }).expect(409);
    await reserve(a, id, 1, 0).expect(409);
    await reserve(chef, id).expect(403);
    await reserve(a, id, 0, 1).expect(400);
    await reserve(a, id, 5, 1).expect(409);
  });
  const reserved = (await reserve(a, id, 2, 1).expect(201)).body;
  await t.test('correct stock, fixed terms, private receipts and no duplicates', async () => {
    assert.equal(reserved.totalPaise, 2470);
    assert.match(reserved.token, /^WS1\./);
    assert.equal((await find(id)).remaining, 2);
    await reserve(a, id, 1, 1).expect(409);
    await patch(chef, id, { revision: 1, price: 100 }).expect(409);
    await remove(chef, id).expect(409);
    assert.deepEqual((await get(b, bookings)).body, []);
    for (const role of [chef, b]) {
      const list = await get(role, food).expect(200);
      assert.ok(!list.text.includes(reserved.token));
      assert.ok(!list.text.includes('bookings'));
    }
  });
  await t.test(
    'two competing buyers cannot oversell, concurrent duplicates cannot deduct twice',
    async () => {
      const one = await create({ quantity: 1 });
      const results = await Promise.all([reserve(a, one), reserve(b, one)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
      assert.equal((await find(one)).status, 'SoldOut');
      assert.ok(!(await get(a, food)).body.some((r: { _id: string }) => r._id === one));
      const two = await create({ quantity: 2 });
      const attempts = await Promise.all([reserve(b, two), reserve(b, two)]);
      assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409]);
      assert.equal((await find(two)).remaining, 1);
    },
  );
  await t.test('a concurrent price edit cannot silently change a reservation', async () => {
    const race = await create();
    const [change, buy] = await Promise.all([
      patch(chef, race, { revision: 0, price: 25 }),
      reserve(a, race),
    ]);
    if (buy.status === 201) {
      assert.equal(change.status, 409);
      assert.equal(buy.body.totalPaise, 1235);
    } else {
      assert.equal(change.status, 200);
      assert.equal(buy.status, 409);
      assert.equal((await find(race)).remaining, 3);
    }
  });
  const pending = await create({ price: 0, pickupEnd: new Date(start + 180000).toISOString() });
  const code = (await reserve(a, pending).expect(201)).body.token;
  await t.test('pickup restrictions and exactly one successful scan', async () => {
    await scan(chef, reserved.token).expect(409);
    clock = start;
    await scan(stranger, reserved.token).expect(409);
    await scan(a, reserved.token).expect(403);
    await scan(chef, 'DEMO-12345678').expect(400);
    await scan(chef, 'WS1.' + 'A'.repeat(43)).expect(409);
    const scans = await Promise.all([scan(chef, reserved.token), scan(chef, reserved.token)]);
    assert.deepEqual(scans.map((s) => s.status).sort(), [200, 409]);
    assert.equal(scans.find((s) => s.status === 200)?.body.quantity, 2);
    await remove(chef, id).expect(204);
    assert.equal(await find(id), undefined);
  });
  await t.test(
    'only one point for a redeemed booking despite retries, quantity and archival',
    async () => {
      const points = '/api/eco-points';
      const first = (await get(a, points).expect(200)).body;
      assert.equal(first.balance, 1);
      assert.equal(first.count, 1);
      assert.equal(first.entries[0].reference, reserved._id);
      assert.equal(first.entries[0].points, 1);
      assert.equal((await get(b, points)).body.balance, 0);
      assert.deepEqual((await get(a, points + '?page=2')).body.entries, []);
      await get(a, points + '?page=0').expect(400);
      await post(a, points, { points: 200 }).expect(404);
    },
  );
  const late = await create();
  const lateCode = (await reserve(b, late).expect(201)).body.token;
  await t.test('expiry hides listings, stops orders and ends pickup', async () => {
    clock = start + 60000;
    await reserve(b, pending).expect(409);
    assert.ok(!(await get(a, food)).body.some((r: { _id: string }) => r._id === pending));
    assert.equal((await find(pending)).status, 'Expired');
    await remove(chef, pending).expect(409);
    clock = start + 120000;
    await scan(chef, lateCode).expect(409);
    const expired = (await get(b, bookings)).body.find(
      (r: { listingId: string }) => r.listingId === late,
    );
    assert.equal(expired.status, 'Expired');
    assert.equal(expired.token, undefined);
  });
  return async () => {
    const server = request(await createApp(() => start + 150000));
    const adminToken = await login(server, owner),
      customerToken = await login(server, student);
    const wallet = () =>
      server.get('/api/eco-points').set('Authorization', customerToken).expect(200);
    assert.equal((await wallet()).body.balance, 1);
    const history = (await server.get(bookings).set('Authorization', customerToken).expect(200))
      .body;
    const receipt = (listingId: string) =>
      history.find((r: { listingId: string }) => r.listingId === listingId);
    assert.equal(receipt(id).status, 'Redeemed');
    assert.equal(receipt(id).token, undefined);
    assert.equal(receipt(pending).token, code);
    await server
      .post(bookings + '/redeem')
      .set('Authorization', adminToken)
      .send({ token: code })
      .expect(200);
    await server
      .post(bookings + '/redeem')
      .set('Authorization', adminToken)
      .send({ token: code })
      .expect(409);
    const result = (await wallet()).body;
    assert.equal(result.balance, 2);
    assert.equal(result.entries.length, 2);
    assert.equal(result.entries[0].reference, receipt(pending)._id);
  };
}
