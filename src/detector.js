// Finds PII in text using regular expressions and simple heuristics.
// Each finding is a "span": { start, end, type, value }.

// Terms that look like names but are not people.
const NOT_NAME_WORDS = new Set(`Investment Agreement Client Account Advisor Adviser Company Capital Management
Wealth Financial Securities Exchange Commission Bank Fund Trust Group Partners Holdings Newsletter Brochure
Contract Dear Sir Madam The This That Our Your Past Performance Annual Return Risk Street Road Avenue Lane
Drive Boulevard Court New York United States Dow Jones Wall Federal Reserve Compliance Officer Department
Services Agreement Disclosure Statement January February March April May June July August September October
November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday Investor Investors Team Valued
Member Policy Rule Section Schedule Appendix Name Email Phone Address Number Social Security`.split(/\s+/));

const FIRST_NAMES = `James John Robert Michael William David Richard Joseph Thomas Charles Daniel Matthew
Anthony Mark Steven Paul Andrew Joshua Kevin Brian George Peter Samuel Emmanuel Chinedu Emeka Tunde Mary
Patricia Jennifer Linda Elizabeth Barbara Susan Jessica Sarah Karen Nancy Lisa Margaret Sandra Ashley Emily
Michelle Amanda Melissa Rebecca Laura Jane Grace Alice Ngozi Chioma Amaka Blessing Priya Rahul Wei Maria
Carlos Ahmed Fatima Bob Officer`.split(/\s+/).filter((n) => n !== 'Officer');

const WORD = "[A-Z][a-z]+(?:['’-][A-Z]?[a-z]+)*";
const NAME = `${WORD}(?:[ \\t]+[A-Z]\\.)?(?:[ \\t]+${WORD}){0,2}`;

// If a pattern has a capture group, only group 1 is treated as PII.
const PATTERNS = [
  ['EMAIL', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ['SSN', /(?<![\d-])\d{3}-\d{2}-\d{4}(?![\d-])/g],
  ['SSN', /\b(?:SSN|Social Security(?: Number| No\.?)?)\s*[:#]?\s*(\d{3}[ .]?\d{2}[ .]?\d{4})\b/gi],
  ['ACCOUNT', /#?\bAC(?:CT)?-\d{4,}\b/g],
  ['ACCOUNT', /\b(?:Account|Acct\.?)\s*(?:Number|No\.?|#)?\s*[:#]?\s*((?=[A-Z0-9-]*\d{4})[A-Z0-9][A-Z0-9-]{4,})/gi],
  ['PHONE', /(?<![\w-])(?:\+?1[ .-]?)?(?:\(\d{3}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}(?![\w-])/g],
  ['PHONE', /(?<![\w+])\+\d{1,3}(?:[ .-]?\d{2,4}){2,4}(?!\w)/g],
  ['ADDRESS', new RegExp(`\\b\\d{1,5}[ \\t]+(?:${WORD}[ \\t]+){1,4}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Close|Crescent|Way)\\b\\.?(?:,[ \\t]*(?:Apt|Suite|Unit)\\.?[ \\t]*\\w+)?(?:,[ \\t]*${WORD}(?:[ \\t]+${WORD})*)?(?:,[ \\t]*[A-Z]{2}\\b(?:[ \\t]+\\d{5}(?:-\\d{4})?)?)?`, 'g')],
];

const NAME_PATTERNS = [
  new RegExp(`\\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\\.?[ \\t]+(${NAME})`, 'g'),
  new RegExp(`\\b(?:Client|Client Name|Name|Investor|Account Holder|Beneficiary|Advisor)[ \\t]*:[ \\t]*(${NAME})`, 'g'),
  new RegExp(`\\bDear[ \\t]+(${NAME})`, 'g'),
  new RegExp(`\\b(?:${FIRST_NAMES.join('|')})(?:[ \\t]+[A-Z]\\.)?[ \\t]+${WORD}`, 'g'),
];

function findAll(text, regex, type) {
  const spans = [];
  for (const m of text.matchAll(regex)) {
    const value = m[1] ?? m[0];
    const start = m.index + m[0].indexOf(value);
    spans.push({ start, end: start + value.length, type, value });
  }
  return spans;
}

// Drop leading or trailing words that are clearly not part of a name.
function trimName(span) {
  const words = [...span.value.matchAll(/\S+/g)];
  const clean = (w) => w[0].replace(/['’]s$/, '');
  let first = 0;
  let last = words.length - 1;
  while (first <= last && NOT_NAME_WORDS.has(clean(words[first]))) first++;
  while (last >= first && NOT_NAME_WORDS.has(clean(words[last]))) last--;
  if (first > last) return null;
  const from = words[first].index;
  const value = span.value.slice(from, words[last].index + words[last][0].length).replace(/['’]s$/, '');
  return { ...span, start: span.start + from, end: span.start + from + value.length, value };
}

// A dollar amount is PII only when its sentence is about a person.
function findPersonAmounts(text, names) {
  const amounts = findAll(text, /\$[ \t]?\d[\d,]*(?:\.\d+)?(?:[ \t]?(?:million|billion|thousand|[MBK]\b))?/g, 'AMOUNT');
  return amounts.filter((a) => {
    const before = text.slice(0, a.start).split(/[.!?]\s+|\n/).pop();
    const after = text.slice(a.end).split(/[.!?](?:\s|$)|\n/)[0];
    const sentence = before + a.value + after;
    return names.some((n) => sentence.includes(n.value)) ||
      /\b(?:his|her|my|your|client(?:'s)?|balance|salary|net worth|portfolio of)\b|\[CLIENT_/i.test(sentence);
  });
}

// Overlapping findings: keep one span covering both, labelled with the longer one's type.
// This way a name inside an address is hidden together with the address.
export function resolveOverlaps(spans, text) {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  const result = [];
  for (const span of sorted) {
    const prev = result.at(-1);
    if (!prev || span.start >= prev.end) {
      result.push({ ...span });
      continue;
    }
    if (span.end - span.start > prev.end - prev.start) prev.type = span.type;
    prev.end = Math.max(prev.end, span.end);
    prev.value = text.slice(prev.start, prev.end);
  }
  return result;
}

export function detect(text) {
  const spans = PATTERNS.flatMap(([type, regex]) => findAll(text, regex, type));
  const names = NAME_PATTERNS.flatMap((r) => findAll(text, r, 'CLIENT')).map(trimName).filter(Boolean);
  spans.push(...names, ...findPersonAmounts(text, names));
  return resolveOverlaps(spans, text);
}
