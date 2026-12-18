import test from 'node:test';
import assert from 'node:assert/strict';
import { drills } from '../server/drills.js';
import { begin, applyStep, present, publicDrill } from '../server/engine.js';
import { drillSchema, stepSchema } from '../server/validation.js';

const [a, b] = drills;
const open = (drill) => begin('id', 'test', drill);
const check = (index) => ({ kind: 'check', index });
const fix = (index, citation = null) => ({ kind: 'fix', index, citation, note: '' });

test('the twin drills have identical symptoms and options but opposite rollback outcomes', () => {
  const strip = ({ id, tag, twin, ...visible }) => visible;
  assert.deepEqual(strip(publicDrill(a)), strip(publicDrill(b)));
  assert.equal(applyStep(open(a), fix(0)).resolved, false);
  assert.equal(applyStep(open(b), fix(0)).resolved, true);
});
test('a public preview cannot disclose answers or unused observations', () => {
  const before = JSON.stringify(present(open(a)));
  for (const hidden of [
    a.cause,
    a.prevention,
    'correctFix',
    'keyCheck',
    ...a.checks.map((c) => c.result),
    ...a.fixes.map((f) => f.result),
  ])
    assert.equal(before.includes(hidden), false);
  const after = present(applyStep(open(a), check(1)));
  assert.equal(after.steps[0].result, a.checks[1].result);
  assert.equal(after.debrief, undefined);
});
test('a failed fix adds time, a cited recovery unlocks the debrief and does not mutate earlier states', () => {
  const before = open(a);
  const wrong = applyStep(before, fix(0));
  const run = applyStep(applyStep(wrong, check(1)), fix(1, 1));
  assert.equal(before.steps.length, 0);
  assert.equal(wrong.elapsed, 60);
  assert.equal(run.elapsed, 150);
  assert.equal(run.revision, 3);
  assert.equal(present(run).debrief.firstTry, false);
  assert.equal(present(run).debrief.citedKey, true);
  assert.throws(() => applyStep(run, check(0)), { status: 409 });
});
test('players cannot repeat an action, cite hidden evidence or use a missing option', () => {
  const once = applyStep(open(a), check(1));
  assert.throws(() => applyStep(once, check(1)), { status: 409 });
  assert.throws(() => applyStep(once, fix(1, 0)), { status: 422 });
  assert.throws(() => applyStep(once, fix(3)), { status: 422 });
  const wrong = applyStep(once, fix(2));
  assert.throws(() => applyStep(wrong, fix(2)), { status: 409 });
});
test('exactly on target counts, over target still resolves, and a guess earns no citation', () => {
  const finish = (target) =>
    present(applyStep(applyStep(open({ ...a, target }), check(1)), fix(1))).debrief;
  assert.equal(finish(90).withinTarget, true);
  assert.equal(finish(89).withinTarget, false);
  assert.equal(finish(90).citedKey, false);
});
test('every built-in drill can be solved on time with the designated clue', () => {
  for (const d of drills) {
    const view = present(
      applyStep(applyStep(open(d), check(d.keyCheck)), fix(d.correctFix, d.keyCheck)),
    );
    assert.ok(
      view.resolved && view.debrief.citedKey && view.debrief.withinTarget && view.debrief.firstTry,
    );
  }
});
test('the product search outage exposes three timed checks and recovery actions without leaking answers', () => {
  const search = drills.find((drill) => drill.id === 'product-search');
  assert.ok(search);
  assert.equal(search.checks.length, 3);
  assert.equal(search.fixes.length, 3);
  assert.equal(search.keyCheck, 2);
  assert.equal(search.correctFix, 2);

  const preview = present(open(search));
  assert.equal(preview.drill.checks.length, 3);
  assert.equal(preview.drill.fixes.length, 3);
  assert.equal(JSON.stringify(preview).includes(search.cause), false);
  assert.equal(JSON.stringify(preview).includes(search.prevention), false);
  assert.equal(JSON.stringify(preview).includes(search.checks[2].result), false);

  const inspected = applyStep(open(search), check(2));
  assert.equal(inspected.steps[0].result, search.checks[2].result);
  assert.equal(inspected.elapsed, search.checks[2].seconds);
});
test('only bypassing recommendations restores search and reveals cause and prevention', () => {
  const search = drills.find((drill) => drill.id === 'product-search');
  for (const index of [0, 1]) {
    const outcome = applyStep(open(search), fix(index));
    assert.equal(outcome.resolved, false);
    assert.match(outcome.steps[0].result, /still|continues/i);
    assert.equal(present(outcome).debrief, undefined);
  }

  const fixed = applyStep(applyStep(open(search), check(2)), fix(2, 2));
  assert.equal(fixed.resolved, true);
  assert.equal(fixed.elapsed, 105);
  assert.match(fixed.steps[1].result, /returns product matches/i);
  assert.deepEqual(present(fixed).debrief, {
    cause: search.cause,
    prevention: search.prevention,
    keyCheck: 2,
    comparison: undefined,
    withinTarget: true,
    firstTry: true,
    citedKey: true,
  });
});
test('schema blocks forged time, extra fields, impossible targets and duplicate check labels', () => {
  const { id, tag, twin, comparison, ...valid } = a;
  assert.equal(drillSchema.safeParse(valid).success, true);
  for (const diff of [
    { rate: -2 },
    { rate: 123 },
    { target: 30 },
    { correctFix: 4 },
    { checks: [valid.checks[0], valid.checks[0]] },
    { workspace: 'x' },
    { comparison },
  ])
    assert.equal(drillSchema.safeParse({ ...valid, ...diff }).success, false);
  for (const step of [
    { ...check(1), seconds: 0 },
    { ...fix(0), resolved: true },
    check(-1),
    { ...fix(1), note: 'a'.repeat(241) },
  ])
    assert.equal(stepSchema.safeParse(step).success, false);
});
test('the split stays hidden until inspected and each equally weighted pair matches the opening chart', () => {
  for (const d of [a, b]) {
    assert.equal('comparison' in publicDrill(d), false);
    const result = present(applyStep(open(d), check(0))).steps[0];
    assert.equal(Number(((result.split.old + result.split.current) / 2).toFixed(1)), d.rate);
    assert.equal(present(applyStep(open(d), check(1))).steps[0].split, undefined);
  }
});
