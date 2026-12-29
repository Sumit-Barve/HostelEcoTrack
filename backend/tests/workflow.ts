import { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createAccount, operator } from '../src/accounts.js';

export async function workflow(t: TestContext) {
  const start = Date.parse('2099-01-20T03:30:00Z');
  let clock = start - 60000;
  const api = request(await createApp(() => clock));
  const signup = (role: string) => ({
    name: 'Synthetic User',
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
    role,
  });
  const login = async ({ email, password }: { email: string; password: string }) => {
    const { body } = await api.post('/api/auth/login').send({ email, password }).expect(200);
    return 'Bearer ' + body.token;
  };
  const w = signup('Warden'),
    m = signup('MessAdmin');
  for (const u of [w, m]) await createAccount(operator.parse(u));
  const warden = await login(w),
    admin = await login(m);
  const student = async (role = 'Hosteller') => {
    const { body } = await api.post('/api/auth/register').send(signup(role)).expect(201);
    return { token: 'Bearer ' + body.token, id: body.user.id };
  };
  const owner = await student(),
    other = await student(),
    visitor = await student('NonHosteller');
  const host = owner.token;
  const slot = { date: '2099-01-20', slot: 'Morning (9AM - 12PM)' };
  const url = '/api/cleanings';
  const staff = '/api/staff-leaders';
  const get = (token: string) => api.get(url).set('Authorization', token);
  const roster = (token: string) => api.get(staff).query(slot).set('Authorization', token);
  const post = (token: string, payload: object, path = url) =>
    api.post(path).set('Authorization', token).send(payload);
  const patch = (token: string, id: string, status: string, extra: object = {}) =>
    api
      .patch(url)
      .set('Authorization', token)
      .send({ id, status, ...extra });
  const team = (label: string) => ({
    ...signup('StaffLeader'),
    batch: { label, shift: 'Morning', workers: 5 },
  });
  const alpha = team('A ' + randomUUID().slice(0, 15)),
    beta = team('B ' + randomUUID().slice(0, 15));
  await t.test('warden-only batch creation, validation and roster', async () => {
    await post(host, alpha, staff).expect(403);
    await post(warden, { ...alpha, batch: { ...alpha.batch, workers: 0 } }, staff).expect(400);
    await post(warden, alpha, staff).expect(201);
    await post(warden, team(alpha.batch.label.toLowerCase()), staff).expect(409);
    await post(warden, beta, staff).expect(201);
    await roster(host).expect(403);
  });
  const lead = await login(alpha),
    wrong = await login(beta);
  const rosterEntry = async () =>
    (await roster(warden).expect(200)).body.find(
      (u: { batch: { label: string } }) => u.batch.label === alpha.batch.label,
    );
  const entry = await rosterEntry();
  assert.equal(entry.available, true);
  assert.equal(entry.shiftMatch, true);
  assert.equal(entry.email, undefined);
  const leaderId = entry.id;
  await t.test('deny other roles and forged ownership', async () => {
    await api.get(url).expect(401);
    for (const token of [visitor.token, admin]) {
      await get(token).expect(403);
      await post(token, slot).expect(403);
      await patch(token, owner.id, 'Completed').expect(403);
    }
    await post(lead, slot).expect(403);
    await post(host, { ...slot, roomNumber: '205', hostellerId: other.id }).expect(403);
    await post(host, { ...slot, date: '2099-02-30', roomNumber: '205' }).expect(400);
    await post(host, { ...slot, date: '2099-01-19', roomNumber: '205' }).expect(400);
  });
  const room = 'R ' + randomUUID().replaceAll('-', '').slice(0, 10) + '1';
  const book = (roomNumber: string) => post(host, { ...slot, roomNumber });
  const attempts = await Promise.all([book(room), book(room.toLowerCase().replace(' ', '  '))]);
  assert.deepEqual(attempts.map((x) => x.status).sort(), [201, 409]);
  const a = attempts.find((x) => x.status === 201)!.body._id;
  const b = (await book(room + '2').expect(201)).body._id;
  const dispatch = (id: string) => patch(warden, id, 'Allotted', { leaderId });
  await patch(host, a, 'Allotted', { leaderId }).expect(403);
  await patch(warden, a, 'Allotted', { leaderId: owner.id }).expect(400);
  const results = await Promise.all([dispatch(a), dispatch(b)]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  const [id, remaining] = results[0].status === 200 ? [a, b] : [b, a];
  await t.test('one batch per slot, scoped views and rejection releases room', async () => {
    assert.equal((await rosterEntry()).available, false);
    assert.equal((await get(wrong)).body.length, 0);
    assert.equal((await get(other.token)).body.length, 0);
    assert.equal((await get(lead)).body[0]._id, id);
    assert.ok((await get(warden)).body.some((r: { _id: string }) => r._id === id));
    await patch(warden, remaining, 'Rejected').expect(200);
    await book(remaining === a ? room : room + '2').expect(201);
    await patch(warden, id, 'Rejected').expect(409);
    await patch(lead, id, 'Review Needed').expect(409);
    await patch(warden, id, 'Completed').expect(409);
  });
  await t.test(
    'start boundary, assigned leader, owner-only review and final verification',
    async (t) => {
      clock = start;
      await patch(wrong, id, 'Review Needed').expect(409);
      await patch(lead, id, 'Review Needed').expect(200);
      await patch(lead, id, 'Review Needed').expect(409);
      await patch(warden, id, 'Completed').expect(409);
      const review = (token: string, rating: number) =>
        patch(token, id, 'Feedback Provided', { rating, comment: '  Clean  ' });
      await review(other.token, 5).expect(409);
      await review(host, 0).expect(400);
      await review(host, 5).expect(200);
      await review(host, 1).expect(409);
      await patch(host, id, 'Completed').expect(403);
      const points = (token: string) => api.get('/api/eco-points').set('Authorization', token);
      assert.equal((await points(host).expect(200)).body.balance, 0);
      await patch(warden, id, 'Completed').expect(200, { success: true });
      await patch(warden, id, 'Completed').expect(409);
      assert.equal((await rosterEntry()).available, false);
      await t.test('only the booking owner earns one point after warden verification', async () => {
        const wallet = (await points(host).expect(200)).body;
        assert.equal(wallet.balance, 1);
        assert.equal(wallet.count, 1);
        assert.equal(wallet.entries[0].reference, id);
        assert.equal((await points(other.token)).body.balance, 0);
        await points(lead).expect(403);
        await points(warden).expect(403);
        await points(admin).expect(403);
        const me = await api.get('/api/auth/me').set('Authorization', host).expect(200);
        assert.equal(me.body.user.ecoPoints, 1);
      });
      assert.equal((await get(lead)).body[0].feedback, undefined);
      const record = (await get(host)).body.find((c: { _id: string }) => c._id === id);
      assert.deepEqual(record.feedback, { rating: 5, comment: 'Clean' });
      assert.equal(record.status, 'Completed');
    },
  );
  return async () => {
    const restarted = request(await createApp());
    const { body } = await restarted
      .post('/api/auth/login')
      .send({ email: w.email, password: w.password })
      .expect(200);
    const records = await restarted
      .get(url)
      .set('Authorization', 'Bearer ' + body.token)
      .expect(200);
    const record = records.body.find((c: { _id: string }) => c._id === id);
    assert.equal(record.status, 'Completed');
    assert.equal(record.leaderId, leaderId);
    assert.equal(record.feedback.rating, 5);
  };
}
