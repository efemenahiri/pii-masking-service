import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detect } from '../src/detector.js';
import { mask, unmask } from '../src/masker.js';

const types = (text) => detect(text).map((s) => s.type);

test('detects each PII type', () => {
  assert.deepEqual(types('Dear Jane Smith'), ['CLIENT']);
  assert.deepEqual(types('write to a.b@example.com'), ['EMAIL']);
  assert.deepEqual(types('call (212) 555-0147'), ['PHONE']);
  assert.deepEqual(types('call +234 803 123 4567'), ['PHONE']);
  assert.deepEqual(types('lives at 45 Maple Street, Springfield, IL 62704'), ['ADDRESS']);
  assert.deepEqual(types('SSN: 987-65-4321'), ['SSN']);
  assert.deepEqual(types('Account #AC-99120'), ['ACCOUNT']);
  assert.deepEqual(types('her balance is $12,500.00'), ['AMOUNT']);
});

test('leaves non-PII alone', () => {
  for (const text of [
    'The S&P 500 and Dow Jones rose in March 2026.',
    'The minimum for this fund is $5,000.',
    'This Investment Agreement follows FINRA-2210 and Rule 206(4).',
    'Past performance does not guarantee future results.',
    'We guarantee an 18% annual return.',
  ]) assert.deepEqual(types(text), [], text);
});

test('overlap: a name inside an address is masked as one address', () => {
  const spans = detect('Send to 12 John Adams Road, Boston, MA 02108');
  assert.equal(spans.length, 1);
  assert.equal(spans[0].type, 'ADDRESS');
});

test('tokens are stable and unmasking restores the original', () => {
  const text = 'Client: Jane Smith. Jane Smith agreed. Jane signed, and John Doe witnessed.';
  const { masked, mapping } = mask(text);
  assert.equal(masked, 'Client: [CLIENT_1]. [CLIENT_1] agreed. [CLIENT_1_FIRST] signed, and [CLIENT_2] witnessed.');
  assert.equal(unmask(masked, mapping), text);
});

test('zero-width characters cannot hide an SSN', () => {
  assert.match(mask('SSN 987-​65-4321').masked, /\[SSN_1\]/);
});

test('look-alike hyphens cannot hide an SSN', () => {
  assert.equal(mask('SSN 987‑65‑4321').masked, 'SSN [SSN_1]');
});
