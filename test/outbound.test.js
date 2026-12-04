import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import { createMaskedLlmClient } from '../src/maskedLlmClient.js';
import { httpTransport } from '../src/transport.js';

const RAW = ['Jane', 'Smith', '987-65-4321', 'AC-99120', 'jane.smith@example.com', '555-0147', 'Maple', '250,000'];

test('serialized outbound bytes, logs and stored mapping contain zero raw PII', async () => {
  const received = [];
  const logs = [];
  const provider = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push(Buffer.concat(chunks).toString('utf8'));
      res.setHeader('content-type', 'application/json');
      res.end('{"output":"ok"}');
    });
  });
  await new Promise((r) => provider.listen(0, '127.0.0.1', r));

  const dir = mkdtempSync(join(tmpdir(), 'pii-'));
  const store = createStore({ dir, secret: 'test' });
  const client = createMaskedLlmClient({
    store,
    transport: httpTransport(`http://127.0.0.1:${provider.address().port}`),
    log: (line) => logs.push(line),
  });
  const text = readFileSync(new URL('../fixtures/Investment_Agreement_Jane_Smith.txt', import.meta.url), 'utf8');

  try {
    await client.complete('doc1', { system: 'Review this for Jane.', prompt: text });
    await client.embed('doc1', text);
  } finally {
    provider.close();
  }

  assert.equal(received.length, 2);
  const everything = [...received, ...logs, readFileSync(join(dir, 'doc1.map')).toString('latin1')].join('\n');
  for (const value of RAW) assert.ok(!everything.includes(value), `leaked: ${value}`);
  assert.ok(received[0].includes('S&P 500'));
  assert.ok(received[0].includes('$5,000'));
  assert.equal(store.load('doc1')['[CLIENT_1]'], 'Jane Smith');
});

test('rejects a documentId that tries to escape the data folder', () => {
  const store = createStore({ dir: mkdtempSync(join(tmpdir(), 'pii-')) });
  assert.throws(() => store.load('../etc/passwd'), /Invalid documentId/);
});
