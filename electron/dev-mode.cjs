'use strict';
const { scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);

// This is a local UI lock, not server authorization. No passwords in preferences.
const salt = Buffer.from('bf9998903ac040f39ddc3de50dfaebf11bd774337d95e387', 'hex');
const verifier = Buffer.from('01429ef91999e214016fa835aac1bf4047f74c634f70944306d774a2b721164b', 'hex');
async function verifyPassword(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 256) return false;
  const key = await derive(value, salt, 32, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 });
  try { return timingSafeEqual(key, verifier); }
  finally { key.fill(0); }
}

function createDevMode(verify = verifyPassword, now = Date.now) {
  let unlocked = false, pending = false, failures = 0, cooldown = 0;
  let generation = 0;
  return {
    active: () => unlocked,
    lock() { unlocked = false; generation++; },
    async login(value) {
      if (pending || now() < cooldown) throw Error('Wait a moment before trying again.');
      const attempt = generation;
      pending = true;
      try {
        const ok = await verify(value);
        if (attempt !== generation) return false;
        if (!ok) {
          if (++failures >= 5) { cooldown = now() + 30000; failures = 0; }
          return false;
        }
        failures = 0;
        unlocked = true;
        return true;
      } finally { pending = false; }
    },
  };
}

module.exports = { createDevMode };
