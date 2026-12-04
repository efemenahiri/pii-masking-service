// Replaces PII with stable tokens. One mapping object per document: { token: originalValue }.
import { detect, resolveOverlaps } from './detector.js';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const TOKEN_REGEX = /\[(?:CLIENT|EMAIL|PHONE|ADDRESS|SSN|ACCOUNT|AMOUNT)_\d+(?:_FIRST|_LAST)?\]/g;

function tokenFor(mapping, type, value) {
  const existing = Object.keys(mapping).find((t) => mapping[t] === value);
  if (existing) return existing;
  const numbers = Object.keys(mapping)
    .map((t) => t.match(new RegExp(`^\\[${type}_(\\d+)\\]$`)))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  const token = `[${type}_${Math.max(0, ...numbers) + 1}]`;
  mapping[token] = value;
  // "Jane Smith" also registers "Jane" and "Smith", with their own tokens so
  // that unmasking restores exactly what was written.
  if (type === 'CLIENT') {
    const parts = value.split(/\s+/);
    if (parts.length > 1) {
      for (const [part, suffix] of [[parts[0], 'FIRST'], [parts.at(-1), 'LAST']]) {
        if (part.length > 2 && !Object.values(mapping).includes(part)) {
          mapping[token.replace(']', `_${suffix}]`)] = part;
        }
      }
    }
  }
  return token;
}

// Every later occurrence of a value we already know is PII, even without context clues.
function findKnown(text, mapping) {
  const spans = [];
  for (const [token, value] of Object.entries(mapping)) {
    const type = token.slice(1).split('_')[0];
    const regex = new RegExp(`(?<![A-Za-z0-9])${escape(value)}(?![A-Za-z0-9])`, 'g');
    for (const m of text.matchAll(regex)) {
      spans.push({ start: m.index, end: m.index + value.length, type, value });
    }
  }
  return spans;
}

export function mask(input, mapping = {}) {
  const text = input.normalize('NFKC').replace(/[​-‍⁠﻿]/g, '')
    .replace(/[\u2010-\u2012\u2212]/g, '-'); // look-alike hyphens
  const detected = detect(text);
  // Register detected values first so their name parts are searched too.
  for (const s of detected) tokenFor(mapping, s.type, s.value);
  const spans = resolveOverlaps([...detected, ...findKnown(text, mapping)], text);

  let masked = '';
  let last = 0;
  for (const span of spans) {
    masked += text.slice(last, span.start) + tokenFor(mapping, span.type, span.value);
    last = span.end;
  }
  return { masked: masked + text.slice(last), mapping };
}

export function unmask(text, mapping) {
  return text.replace(TOKEN_REGEX, (token) => mapping[token] ?? token);
}

// Last line of defence: which known or detectable PII is still present?
export function findLeaks(text, mapping) {
  return [...findKnown(text, mapping), ...detect(text)]
    .filter((s) => s.value.replace(TOKEN_REGEX, '').trim() !== '');
}
