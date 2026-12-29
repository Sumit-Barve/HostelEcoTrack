import { wallet, pointRoutes } from './points.js';
import { Bin, binRoutes } from './bins.js';
import { Food, foodRoutes } from './food.js';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import { hash, verify } from '@node-rs/argon2';
import { SignJWT, jwtVerify } from 'jose';
import { randomBytes } from 'node:crypto';

import {
  User,
  login,
  registration,
  passwordOptions,
  createAccount,
  type Account,
} from './accounts.js';
import { cleaningRoutes, Cleaning } from './cleaning.js';

const issuer = 'wastesmart-local';
const audience = 'wastesmart-mobile';

export async function createApp(now: () => number = Date.now) {
  await Promise.all([User.init(), Cleaning.init(), Bin.init(), Food.init()]);
  const key = randomBytes(32);
  const dummy = await hash(randomBytes(32), passwordOptions);
  const app = express();
  app.use(helmet(), express.json({ limit: '16kb' }));
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ ready });
  });
  const limit = rateLimit({
    windowMs: 60000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Try again later.' },
  });

  async function profile(u: Account) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      ecoPoints: (await wallet(u)).balance,
      batch: u.batch,
    };
  }
  async function session(u: Account) {
    const token = await new SignJWT({ v: u.version })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(u.id)
      .setIssuedAt()
      .setIssuer(issuer)
      .setAudience(audience)
      .setExpirationTime('1h')
      .sign(key);
    return { user: await profile(u), token };
  }
  app.post('/api/auth/register', limit, async (req, res) => {
    const input = registration.parse(req.body);
    const user = await createAccount(input);
    res.status(201).json(await session(user));
  });
  app.post('/api/auth/login', limit, async (req, res) => {
    const input = login.parse(req.body);
    const user = await User.findOne({ email: input.email }).select('+passwordHash');
    const valid = await verify(user?.passwordHash ?? dummy, input.password);
    if (!user || !valid) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    res.json(await session(user));
  });
  app.use('/api', async (req, res, next) => {
    const token = req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    const result = token
      ? await jwtVerify(token, key, { algorithms: ['HS256'], issuer, audience }).catch(() => null)
      : null;
    const user =
      result?.payload.sub && typeof result.payload.v === 'number'
        ? await User.findOne({ _id: result.payload.sub, version: result.payload.v })
        : null;
    if (!user) {
      res.status(401).json({ error: 'Sign in again.' });
      return;
    }
    res.locals.account = user;
    next();
  });
  app.get('/api/auth/me', async (_req, res) => {
    res.json({ user: await profile(res.locals.account) });
  });
  app.post('/api/auth/logout', async (_req, res) => {
    const user: Account = res.locals.account;
    await User.updateOne({ _id: user._id, version: user.version }, { $inc: { version: 1 } });
    res.sendStatus(204);
  });
  app.use('/api', pointRoutes, binRoutes(now));
  app.use('/api', cleaningRoutes(now));
  app.use('/api', foodRoutes(now));
  app.use((_req, res) => {
    res.status(404).json({ error: 'Route unavailable.' });
  });
  const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof z.ZodError || err?.status === 400)
      res.status(400).json({ error: 'Invalid input.' });
    else if (err?.status === 413) res.status(413).json({ error: 'Request too large.' });
    else if (err?.code === 11000)
      res.status(409).json({ error: 'Record already exists or slot is occupied.' });
    else res.status(500).json({ error: 'Server error.' });
  };
  app.use(errors);
  return app;
}
