import test from 'node:test';
import assert from 'node:assert/strict';
import { listen } from './helpers.js';

test('the HTTP boundary distinguishes common client errors', async (t) => {
  const server = await listen({ getDrill: async () => null });
  t.after(server.close);
  const api = server.client();
  assert.equal((await api('/missing')).status, 404);
  assert.equal((await api('/runs', {}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await api('/runs', '{oops')).status, 400);
  assert.equal((await api('/drills', { blob: 'x'.repeat(20000) })).status, 413);
  assert.equal(
    (await api('/runs', { drillId: 'checkout-a', step: { index: 0, kind: 'fix', seconds: 0 } }))
      .status,
    422,
  );
  assert.equal(
    (await api('/runs', { drillId: 'missing', step: { kind: 'check', index: 0 } })).status,
    404,
  );
  assert.equal((await api('/runs/invalid-id')).status, 422);
});
test('database health errors return a safe response', async (t) => {
  const server = await listen({
    ping: async () => {
      throw new Error('private database details');
    },
  });
  t.after(server.close);
  assert.deepEqual(await server.client()('/health'), {
    status: 503,
    body: { ok: false, error: 'Database unavailable.' },
  });
});
