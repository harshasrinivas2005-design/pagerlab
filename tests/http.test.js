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
test('a run cannot cite database evidence before inspecting it', async (t) => {
  const savedRuns = [];
  const server = await listen({ create: async (run) => savedRuns.push(run) });
  t.after(server.close);
  const response = await server.client()('/runs', {
    drillId: 'checkout-a',
    step: { kind: 'fix', index: 1, citation: 1 },
  });
  assert.equal(response.status, 422);
  assert.deepEqual(response.body, { error: 'You can only cite a check you have run.' });
  assert.equal(savedRuns.length, 0);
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
