# PII Masking and Security Service (AI-1)

Service 1 of the Compliance Document Review App. It replaces client PII with tokens before text goes to an AI provider, and restores it only in the officer's browser.

## Run

Needs Node 18 or newer. No packages to install.

    npm test
    npm start      # then open http://localhost:3000

## How it works

    text -> detector -> token mapper -> leak guard -> provider (masked only)
                             |
                   encrypted mapping per documentId

| File | Job |
|---|---|
| `src/detector.js` | Finds names, emails, phones, addresses, SSNs, account numbers, person-linked amounts; resolves overlaps |
| `src/masker.js` | Stable per-document tokens, unmasking, leak check |
| `src/store.js` | AES-256-GCM encrypted mappings keyed by `documentId` |
| `src/maskedLlmClient.js` | `complete()` and `embed()`, the single route to the provider |
| `public/rehydrate.js` | Restores real values at render time |

## Settings (optional)

- `MAPPING_SECRET`: keeps mappings readable after a restart.
- `LLM_URL`, `LLM_API_KEY`: send to your own HTTP endpoint (body: `{kind, input}`). Without them an offline mock is used, and no AI model is called.
- `NODE_ENV=production`: turns off the dev payload viewer.

## Acceptance criteria

- Zero raw PII in serialized request bytes: `test/outbound.test.js` (for the sample document).
- Logs contain masked text only: same test.
- UI restores `[CLIENT_1]` to the real name: the "What the officer sees" panel.

See `MASKER_LIMITATIONS.md` for what it misses.
