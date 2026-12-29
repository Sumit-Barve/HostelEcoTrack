// SDK 54 advertises localhost but leaves the HTTP listen host unspecified.
// Restrict TCP listeners in this CLI process only. Recheck on Expo upgrades.
const { Server } = require('node:net');
const listen = Server.prototype.listen;
Server.prototype.listen = function (...args) {
  const target = args[0];
  if (target && typeof target === 'object' && 'port' in target) {
    args[0] = { ...target, host: '127.0.0.1' };
  } else if (typeof target === 'number' || (typeof target === 'string' && /^\d+$/.test(target))) {
    if (typeof args[1] === 'string' || args[1] == null) args[1] = '127.0.0.1';
    else args.splice(1, 0, '127.0.0.1');
  }
  return listen.apply(this, args);
};
