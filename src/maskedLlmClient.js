// The ONLY module allowed to send document text to an AI provider.
import { mask, findLeaks } from './masker.js';

export function createMaskedLlmClient({ store, transport, log = console.log }) {
  async function send(kind, documentId, parts) {
    const mapping = store.load(documentId);
    // Mask all parts first so a name found in one part is also hidden in the others.
    for (const part of parts) mask(part, mapping);
    const masked = parts.map((part) => mask(part, mapping).masked);
    store.save(documentId, mapping);

    const leaks = masked.flatMap((text) => findLeaks(text, mapping));
    if (leaks.length) {
      // Report types only, never the values.
      throw new Error(`Blocked: possible PII in outbound ${kind} (${[...new Set(leaks.map((l) => l.type))]})`);
    }
    log(`[outbound ${kind}] doc=${documentId} text=${JSON.stringify(masked)}`);
    return transport(kind, masked);
  }

  return {
    // Resolves to the provider's response, which stays masked.
    complete: (documentId, { system = '', prompt }) => send('complete', documentId, [system, prompt]),
    embed: (documentId, text) => send('embed', documentId, [text]),
  };
}
