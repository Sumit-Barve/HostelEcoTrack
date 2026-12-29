import { json } from 'node:stream/consumers';
import { operator, createAccount, User } from './accounts.js';
import { startDatabase } from './database.js';

// Operator creation is intentionally unavailable over HTTP.
try {
  const input = operator.parse(await json(process.stdin));
  const close = await startDatabase(process.env.NODE_ENV === 'test');
  try {
    await User.init();
    await createAccount(input);
    console.log('Local operator provisioned.');
  } finally {
    await close();
  }
} catch {
  console.error(
    'Provisioning failed. Check account fields, unique email and local database availability.',
  );
  process.exitCode = 1;
}
