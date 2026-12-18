import { Problem } from './validation.js';

// Use a whitelist. Never serialize a solution or an unrevealed result to the simulator.
export function publicDrill(drill) {
  const { id, tag, twin, title, service, severity, brief, change, rate, target } = drill;
  const publicOption = ({ label, seconds }) => ({ label, seconds });
  return {
    id,
    tag,
    twin,
    title,
    service,
    severity,
    brief,
    change,
    rate,
    target,
    checks: drill.checks.map(publicOption),
    fixes: drill.fixes.map(publicOption),
  };
}

export function begin(id, workspace, drill) {
  return { _id: id, workspace, drill, steps: [], elapsed: 0, revision: 0, resolved: false };
}

// This pure transition is the only place where a responder can spend time or restore service.
export function applyStep(run, step, now = new Date()) {
  const { drill, steps } = run;
  const isFix = step.kind === 'fix';
  const option = (isFix ? drill.fixes : drill.checks)[step.index];
  const used = (kind, index) => steps.some((s) => s.kind === kind && s.index === index);
  if (run.resolved) throw new Problem(409, 'This drill is already complete.');
  if (!option) throw new Problem(422, 'This action does not exist in this drill.');
  if (used(step.kind, step.index)) throw new Problem(409, 'You have already tried that action.');
  if (step.citation != null && !used('check', step.citation))
    throw new Problem(422, 'You can only cite a check you have run.');

  const elapsed = run.elapsed + option.seconds;
  const resolved = isFix && step.index === drill.correctFix;
  const event = { ...step, ...option, elapsed, resolved };
  if (drill.comparison && !isFix && step.index === 0) {
    const { old, current } = drill.comparison;
    event.split = { old, current };
  }
  return {
    ...run,
    elapsed,
    resolved,
    steps: [...steps, event],
    revision: run.revision + 1,
    updatedAt: now,
  };
}

export function summary(run) {
  const { drill, steps } = run;
  return {
    id: run._id,
    drillId: drill.id,
    title: drill.title,
    tag: drill.tag,
    updatedAt: run.updatedAt,
    elapsed: run.elapsed,
    resolved: run.resolved,
    revision: run.revision,
    attempts: steps.filter((s) => s.kind === 'fix').length,
  };
}

export function present(run) {
  const { drill } = run;
  const view = { ...summary(run), drill: publicDrill(drill), steps: run.steps };
  if (run.resolved) {
    const last = run.steps.at(-1);
    view.debrief = {
      cause: drill.cause,
      prevention: drill.prevention,
      keyCheck: drill.keyCheck,
      comparison: drill.comparison,
      withinTarget: run.elapsed <= drill.target,
      firstTry: view.attempts === 1,
      citedKey: last.citation === drill.keyCheck,
    };
  }
  return view;
}
