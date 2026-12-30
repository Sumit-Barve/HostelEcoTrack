import { binChecks } from './bins.js';
import { marketplace } from './marketplace.js';
import { workflow } from './workflow.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { startDatabase } from '../src/database.js';

test('local MongoDB and authenticated API', async (t) => {
  const user = {
    name: 'Test Student',
    role: 'Hosteller',
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
  };
  let close = await startDatabase(true);
  try {
    await t.test('the local database requires journaled writes before acknowledgement', () => {
      const concern = mongoose.connection.getClient().options.writeConcern;
      assert.equal(concern?.w, 1);
      assert.equal(concern?.journal, true);
    });
    const api = request(await createApp());
    await api.get('/health').expect(200, { ready: true });
    await t.test('privileged registration and point injection denied', async () => {
      for (const role of ['Warden', 'StaffLeader', 'MessAdmin']) {
        await api
          .post('/api/auth/register')
          .send({ ...user, role })
          .expect(400);
      }
      await api
        .post('/api/auth/register')
        .send({ ...user, ecoPoints: 500 })
        .expect(400);
      await api
        .post('/api/auth/register')
        .send({ ...user, password: 'short' })
        .expect(400);
    });
    const created = await api.post('/api/auth/register').send(user).expect(201);
    assert.deepEqual(Object.keys(created.body.user).sort(), [
      'ecoPoints',
      'email',
      'id',
      'name',
      'role',
    ]);
    const auth = 'Bearer ' + created.body.token;
    await t.test('duplicate email, invalid credentials and missing token', async () => {
      await api
        .post('/api/auth/register')
        .send({ ...user, email: user.email.toUpperCase() })
        .expect(409);
      await api.post('/api/auth/login').send({ email: user.email, password: 'wrong' }).expect(401);
      await api.get('/api/auth/me').expect(401);
      await api.get('/api/auth/me').set('Authorization', 'Bearer invalid').expect(401);
    });
    await t.test('session revocation', async () => {
      await api
        .get('/api/auth/me')
        .set('Authorization', auth)
        .expect(200, { user: created.body.user });
      await api.post('/api/auth/logout').set('Authorization', auth).expect(204);
      await api.get('/api/auth/me').set('Authorization', auth).expect(401);
    });
    const verifyBins = await binChecks(t);
    const verifyFood = await marketplace(t);
    const verifyWorkflow = await workflow(t);
    await close();
    close = await startDatabase(true);
    await t.test('critical alert and bin history survive database restart', verifyBins);
    await t.test('archived history and pickup code survive API and database restart', verifyFood);
    await t.test('resolved cleaning and feedback survive MongoDB restart', verifyWorkflow);
    await t.test('login after restarting both database and API', async () => {
      const restarted = request(await createApp());
      const login = await restarted
        .post('/api/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);
      assert.deepEqual(login.body.user, created.body.user);
      await restarted
        .get('/api/auth/me')
        .set('Authorization', 'Bearer ' + login.body.token)
        .expect(200);
      await restarted
        .post('/api/auth/register')
        .send({ ...user, email: randomUUID() + '@example.invalid', role: 'NonHosteller' })
        .expect(201);
    });
  } finally {
    await close();
  }
});
