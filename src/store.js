// Server-side storage for token mappings, keyed by documentId, encrypted at rest.
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function createStore({ dir = 'data', secret = process.env.MAPPING_SECRET } = {}) {
  // Without MAPPING_SECRET a random key is used, so mappings last only until restart.
  const key = secret ? createHash('sha256').update(secret).digest() : randomBytes(32);
  mkdirSync(dir, { recursive: true, mode: 0o700 });

  const path = (id) => {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('Invalid documentId');
    return join(dir, `${id}.map`);
  };

  return {
    save(id, mapping) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([cipher.update(JSON.stringify(mapping), 'utf8'), cipher.final()]);
      writeFileSync(path(id), Buffer.concat([iv, cipher.getAuthTag(), data]), { mode: 0o600 });
    },
    load(id) {
      if (!existsSync(path(id))) return {};
      const file = readFileSync(path(id));
      const decipher = createDecipheriv('aes-256-gcm', key, file.subarray(0, 12));
      decipher.setAuthTag(file.subarray(12, 28));
      return JSON.parse(Buffer.concat([decipher.update(file.subarray(28)), decipher.final()]).toString('utf8'));
    },
  };
}
