// HTTP transport. Point LLM_URL at a real provider proxy, or leave it unset for the offline mock.
export function httpTransport(url, apiKey) {
  return async (kind, texts) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
      body: JSON.stringify({ kind, input: texts }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Provider returned ${res.status}`);
    return res.json();
  };
}

// Offline mock: records what would have been sent and echoes it back.
export function mockTransport(sent) {
  return async (kind, texts) => {
    const body = JSON.stringify({ kind, input: texts });
    sent.push({ at: new Date().toISOString(), body });
    if (sent.length > 20) sent.shift();
    return { output: texts.at(-1) };
  };
}
