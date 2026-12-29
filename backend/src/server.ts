import { createApp } from './app.js';
import { startDatabase } from './database.js';
import { once } from 'node:events';

const close = await startDatabase();
try {
  const app = await createApp();
  const server = app.listen(4185, '127.0.0.1');
  await once(server, 'listening');
  console.log('WasteSmart local API http://127.0.0.1:4185/health');
  const stop = () => server.close();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await once(server, 'close');
} finally {
  await close();
}
