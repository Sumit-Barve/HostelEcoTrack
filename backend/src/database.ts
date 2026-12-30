import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import { z } from 'zod';

// A separate local key lets the owner redisplay an unredeemed QR after restart.
let pickupKey: Buffer | undefined;
export function getPickupKey() {
  if (!pickupKey) throw Error('Database not started');
  return pickupKey;
}

export async function startDatabase(test = false) {
  const local = process.env.LOCALAPPDATA;
  if (!local) throw Error('Windows LOCALAPPDATA required.');
  const root = join(local, 'WasteSmartDev', test ? 'api-tests' : 'api');
  const dbPath = join(root, 'mongo');
  await mkdir(dbPath, { recursive: true });
  const keyFile = join(root, 'local-auth.json');
  const secret = () => randomBytes(32).toString('hex');
  try {
    await writeFile(keyFile, JSON.stringify({ admin: secret(), app: secret() }), {
      flag: 'wx',
      mode: 0o600,
    });
  } catch (err) {
    if (!(err instanceof Error && 'code' in err && err.code === 'EEXIST')) throw err;
  }
  const keys = z
    .object({ admin: z.string().length(64), app: z.string().length(64) })
    .parse(JSON.parse(await readFile(keyFile, 'utf8')));
  const pickupFile = join(root, 'pickup.key');
  try {
    await writeFile(pickupFile, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (!(err instanceof Error && 'code' in err && err.code === 'EEXIST')) throw err;
  }
  const key = await readFile(pickupFile);
  if (key.length !== 32) throw Error('Invalid pickup key');
  const dbName = test ? 'wastesmart_test' : 'wastesmart_dev';
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  const server = new MongoMemoryServer({
    binary: {
      systemBinary: join(local, 'Programs', 'MongoDB', '8.0.40', 'bin', 'mongod.exe'),
      version: '8.0.40',
    },
    instance: {
      dbPath,
      dbName,
      ip: '127.0.0.1',
      port: test ? 27186 : 27185,
      storageEngine: 'wiredTiger',
      args: ['--wiredTigerCacheSizeGB', '0.25'],
    },
    auth: {
      enable: true,
      customRootName: 'localManager',
      customRootPwd: keys.admin,
      extraUsers: [
        { database: dbName, createUser: 'mobileApi', pwd: keys.app, roles: ['readWrite'] },
      ],
    },
  });
  await server.start(true);
  async function close() {
    pickupKey = undefined;
    try {
      await mongoose.disconnect();
    } finally {
      await server.stop({ doCleanup: false, force: false });
    }
  }
  try {
    await mongoose.connect(server.getUri(dbName), {
      user: 'mobileApi',
      pass: keys.app,
      authSource: dbName,
      // The local Windows process can stop immediately after an API response.
      // Wait for WiredTiger's journal before acknowledging each write.
      writeConcern: { w: 1, journal: true },
      serverSelectionTimeoutMS: 5000,
    });
    pickupKey = key;
    return close;
  } catch (e) {
    await close();
    throw e;
  }
}
