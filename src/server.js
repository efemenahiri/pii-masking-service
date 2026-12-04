import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createStore } from './store.js';
import { createMaskedLlmClient } from './maskedLlmClient.js';
import { mockTransport, httpTransport } from './transport.js';

const sent = []; // dev-only record of masked outbound payloads (mock mode)
const store = createStore();
const transport = process.env.LLM_URL
  ? httpTransport(process.env.LLM_URL, process.env.LLM_API_KEY)
  : mockTransport(sent);
const client = createMaskedLlmClient({ store, transport });
const isDev = process.env.NODE_ENV !== 'production';

const FILES = {
  '/': ['public/index.html', 'text/html'],
  '/rehydrate.js': ['public/rehydrate.js', 'text/javascript'],
  '/sample.txt': ['fixtures/Investment_Agreement_Jane_Smith.txt', 'text/plain'],
};

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

export const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && FILES[req.url]) {
      const [file, type] = FILES[req.url];
      res.writeHead(200, { 'content-type': `${type}; charset=utf-8` });
      return res.end(await readFile(new URL(`../${file}`, import.meta.url)));
    }
    if (req.method === 'GET' && req.url === '/dev/payloads' && isDev) return json(res, 200, sent);
    if (req.method === 'POST' && req.url === '/api/analyze') {
      // Requiring JSON stops other websites from posting here with a plain form.
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { error: 'Send JSON' });
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 200_000) return json(res, 413, { error: 'Document too large' });
        chunks.push(chunk);
      }
      const { text } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (typeof text !== 'string' || !text.trim()) return json(res, 400, { error: 'Provide some text' });

      const documentId = randomUUID();
      const result = await client.complete(documentId, { prompt: text });
      // The officer's browser receives masked text plus the mapping and unmasks at render time.
      // A real deployment must require officer login before returning the mapping.
      return json(res, 200, { documentId, masked: result.output, mapping: store.load(documentId) });
    }
    json(res, 404, { error: 'Not found' });
  } catch (err) {
    // Never echo request content: parser errors can quote the document.
    console.error(`[error] ${err.name}`);
    json(res, 500, { error: 'Request failed' });
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
