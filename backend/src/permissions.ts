import type { RequestHandler } from 'express';
import type { Account, Role } from './accounts.js';
export function allow(...roles: Role[]): RequestHandler {
  return (_req, res, next) => {
    const account: Account = res.locals.account;
    if (!roles.includes(account.role)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    next();
  };
}
