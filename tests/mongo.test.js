import test from 'node:test';
import assert from 'node:assert/strict';
import { temporaryDatabase } from '../scripts/temp-db.js';
import { connectStore } from '../server/store.js';
import { drills } from '../server/drills.js';
import { listen } from './helpers.js';

test('Express routes with an isolated MongoDB process', async (t) => {
  const db = await temporaryDatabase();
  t.after(() => db.stop());
  const store = await connectStore(db.getUri('pagerlab_integration'));
  const server = await listen(store);
  t.after(async () => {
    await server.close();
    await store.close();
  });
  const one = server.client();
  const two = server.client();
  const step = { kind: 'check', index: 0 };
  let customId;
  await t.test('custom drill round-trip, duplicate rejection and cookie isolation', async () => {
    assert.equal((await one('/health')).status, 200);
    const { id, tag, twin, comparison, ...spec } = drills[0];
    const created = await one('/drills', { ...spec, title: 'Demo outage' });
    assert.equal(created.status, 201);
    assert.equal(created.body.correctFix, undefined);
    customId = created.body.id;
    assert.equal((await one('/drills', { ...spec, title: 'Demo outage' })).status, 409);
    assert.equal((await one('/workspace')).body.drills.length, drills.length + 1);
    assert.equal((await two('/workspace')).body.drills.length, drills.length);
    assert.equal((await two('/runs', { drillId: customId, step })).status, 404);
  });
  const first = await one('/runs', { drillId: customId, step });
  assert.equal(first.status, 201);
  const path = '/runs/' + first.body.id;
  await t.test('refresh restores the committed state only in the same workspace', async () => {
    assert.deepEqual((await one(path)).body, first.body);
    assert.equal((await two(path)).status, 404);
    assert.equal((await two(path + '/steps', { revision: 1, step })).status, 404);
    assert.equal((await one(path + '/steps', { revision: 1, step })).status, 409);
    assert.equal(
      (await one(path + '/steps', { revision: 1, step: { kind: 'fix', index: 1, citation: 1 } }))
        .status,
      422,
    );
  });
  await t.test(
    'two writes at revision 1 yield one winner, no lost updates and no double charge',
    async () => {
      const advance = () =>
        one(path + '/steps', { revision: 1, step: { kind: 'check', index: 1 } });
      const replies = await Promise.all([advance(), advance()]);
      assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
      const saved = (await one(path)).body;
      assert.equal(saved.elapsed, 75);
      assert.equal(saved.revision, 2);
      assert.equal(
        (await one(path + '/steps', { revision: 1, step: { kind: 'check', index: 2 } })).status,
        409,
      );
    },
  );
  await t.test(
    'completed runs are locked and only summaries appear in workspace history',
    async () => {
      const finish = await one(path + '/steps', {
        revision: 2,
        step: { kind: 'fix', index: 1, citation: 1, note: 'Pool exhausted' },
      });
      assert.equal(finish.body.debrief.citedKey, true);
      assert.equal(finish.body.elapsed, 120);
      assert.deepEqual((await one(path)).body, finish.body);
      assert.equal((await one(path + '/steps', { revision: 3, step })).status, 409);
      const recent = (await one('/workspace')).body.recent;
      assert.equal(recent.length, 1);
      assert.equal(recent[0].resolved, true);
      assert.equal(recent[0].steps, undefined);
      assert.equal((await two('/workspace')).body.recent.length, 0);
    },
  );
});
