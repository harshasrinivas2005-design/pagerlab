import React, { useState } from 'react';
import {
  ArrowRight,
  AlarmClock,
  Braces,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  ClipboardCheck,
  Database,
  Download,
  GitCompareArrows,
  GitPullRequest,
  ListTree,
  Radio,
  RotateCcw,
  Search,
  Server,
  Timer,
  Waypoints,
  Zap,
} from 'lucide-react';
import Chart from './Chart';
import { CompareCases, VersionBars } from './CompareCases';
import { clock, downloadNotes } from './api';
import { Modal, Severity } from './common';

function Time({ elapsed, target }) {
  return (
    <div className="time">
      <div>
        <span>
          <Timer size={14} />
          Drill time
        </span>
        <b className={elapsed > target ? 'late' : ''}>{clock(elapsed)}</b>
      </div>
      <div>
        <span>
          <AlarmClock size={14} />
          Target
        </span>
        <b>{clock(target)}</b>
      </div>
    </div>
  );
}

function Timeline({ drill, steps }) {
  const items = [
    { icon: GitPullRequest, label: drill.change, time: '−05:00', style: 'change' },
    {
      icon: Radio,
      label: 'High error rate detected',
      time: '00:00',
      detail: drill.rate + '% of requests to ' + drill.service + ' returned a 5xx response.',
      style: 'alert',
    },
    ...steps.map((s) => ({
      label: s.label,
      time: clock(s.elapsed),
      detail: s.result,
      style: s.kind === 'check' ? 'check' : s.resolved ? 'success' : 'alert',
      icon: s.kind === 'check' ? Search : s.resolved ? CheckCircle2 : CircleAlert,
      split: s.split,
      evidence: s.citation != null ? drill.checks[s.citation].label : '',
      note: s.note,
    })),
  ];
  return (
    <section className="card timeline">
      <div className="row">
        <h2>
          <ListTree />
          Incident timeline
        </h2>
        <span className="muted">{items.length} events</span>
      </div>
      <ol aria-live="polite">
        {items.reverse().map(({ icon: Icon, ...e }) => (
          <li key={e.time}>
            <div className={'event-icon ' + e.style}>
              <Icon size={15} />
            </div>
            <div>
              <div className="row">
                <strong>{e.label}</strong>
                <time>{e.time}</time>
              </div>
              {e.detail && <p>{e.detail}</p>}
              {e.split && <VersionBars split={e.split} />}
              {e.evidence && <small>Cited · {e.evidence}</small>}
              {e.note && <small>Reason · {e.note}</small>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Review({ drill, elapsed, checks, choice, submit, busy, close, error }) {
  const fix = drill.fixes[choice];
  const [citation, setCitation] = useState('');
  const [note, setNote] = useState('');
  return (
    <Modal title="Review fix" onClose={close} locked={busy}>
      <div className="selection">
        <Zap size={20} />
        <b>{fix.label}</b>
        <span className="cost">+{fix.seconds}s</span>
      </div>
      <p>
        This advances the simulated clock to <strong>{clock(elapsed + fix.seconds)}</strong>. No
        live service will change.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({
            kind: 'fix',
            index: choice,
            citation: citation === '' ? null : Number(citation),
            note: note.trim(),
          });
        }}
      >
        <label>
          Cite a check <span>Optional</span>
          <select
            value={citation}
            onChange={(e) => setCitation(e.target.value)}
            disabled={!checks.length}
          >
            <option value="">
              {checks.length ? 'Continue without a citation' : 'No checks run yet'}
            </option>
            {checks.map((c) => (
              <option key={c.index} value={c.index}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        {citation !== '' && (
          <p className="quote">{checks.find((c) => c.index === Number(citation)).result}</p>
        )}
        <label>
          Why this fix? <span>Optional</span>
          <input
            maxLength={240}
            placeholder="What led you to this decision?"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="buttons">
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            Back
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Apply fix'}
            <ArrowRight size={17} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Actions({ drill, steps, elapsed, submit, busy, error, clearError }) {
  const [choice, setChoice] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const checks = steps.filter((s) => s.kind === 'check');
  const last = steps.at(-1);
  const close = () => {
    setReviewing(false);
    clearError();
  };
  const icons = drill.twin
    ? [GitCompareArrows, Database, Waypoints]
    : [Server, Braces, Database, Waypoints];
  async function apply(step) {
    const saved = await submit(step);
    if (saved) {
      setChoice(null);
      setReviewing(false);
    }
  }
  return (
    <section className="card actions">
      <div className="row">
        <h2>
          <Search />
          Investigate
        </h2>
        <span className="counter">
          {checks.length} of {drill.checks.length} checks
        </span>
      </div>
      <p>Check the alert snapshot. Results appear in the timeline.</p>
      <div className="choices">
        {drill.checks.map((c, i) => {
          const found = checks.find((s) => s.index === i);
          const Icon = found ? Check : icons[i] || Search;
          return (
            <button
              key={c.label}
              className={'option inspect ' + (found ? 'done' : '')}
              disabled={busy || !!found}
              onClick={() => submit({ kind: 'check', index: i })}
            >
              <span className="option-icon">
                <Icon size={18} />
              </span>
              <span>{c.label}</span>
              {found ? (
                <span className="checked">Checked</span>
              ) : (
                <>
                  <span className="cost">+{c.seconds}s</span>
                  <ChevronRight className="chevron" size={16} />
                </>
              )}
            </button>
          );
        })}
      </div>
      {last && (
        <div className={'last-result ' + last.kind} role="status">
          <strong>{last.kind === 'fix' ? 'Still unresolved' : last.label}</strong>
          <p>{last.result}</p>
        </div>
      )}
      <div className="divider" />
      <h2>
        <Zap />
        Choose a fix
      </h2>
      <p>Select a response based on the evidence.</p>
      <div className="choices" role="radiogroup" aria-label="Available fixes">
        {drill.fixes.map((f, i) => {
          const tried = steps.some((s) => s.kind === 'fix' && s.index === i);
          return (
            <label
              className={'option fix ' + (choice === i ? 'selected' : '') + (tried ? ' tried' : '')}
              key={f.label}
            >
              <input
                type="radio"
                name="fix"
                value={i}
                checked={choice === i}
                disabled={busy || tried}
                onChange={() => setChoice(i)}
              />
              <span>{f.label}</span>
              <span className="cost">{tried ? 'Tried' : '+' + f.seconds + 's'}</span>
            </label>
          );
        })}
      </div>
      <button
        className="primary wide"
        disabled={choice === null || busy}
        onClick={() => {
          clearError();
          setReviewing(true);
        }}
      >
        Review fix <ArrowRight size={18} />
      </button>
      {reviewing && (
        <Review {...{ drill, elapsed, checks, choice, busy, error, close }} submit={apply} />
      )}
    </section>
  );
}

function Debrief({ run, open, recent }) {
  const { drill, debrief: d } = run;
  const paired = recent.find((r) => r.drillId === drill.twin && r.resolved);
  const previous = recent.find(
    (r) => r.drillId === drill.id && r.resolved && r.id !== run.id && r.updatedAt < run.updatedAt,
  );
  const diff = previous ? run.elapsed - previous.elapsed : null;
  const goals = [
    [d.withinTarget, 'Restored within ' + clock(drill.target)],
    [d.firstTry, 'Correct fix on first try'],
    [d.citedKey, 'Cited the key check'],
  ];
  return (
    <section className="card debrief">
      <div className="status">
        <CheckCircle2 />
        Service restored
      </div>
      <h2>Run debrief</h2>
      <p>
        Restored in <strong>{clock(run.elapsed)}</strong> · {run.attempts} fix{' '}
        {run.attempts === 1 ? 'attempt' : 'attempts'}
      </p>
      {previous && (
        <p>
          {!diff
            ? 'Same time as'
            : Math.abs(diff) + 's ' + (diff < 0 ? 'faster than' : 'slower than')}{' '}
          your previous completed run.
        </p>
      )}
      <ul>
        {goals.map(([met, label]) => (
          <li key={label} className={met ? 'met' : ''}>
            {met ? <CheckCircle2 /> : <CircleDashed />}
            {label}
          </li>
        ))}
      </ul>
      <h3>Root cause</h3>
      <p>{d.cause}</p>
      <h3>Key check</h3>
      <p>{drill.checks[d.keyCheck].label}</p>
      <h3>Prevent a repeat</h3>
      <p>{d.prevention}</p>
      {paired && <CompareCases run={run} otherId={paired.id} />}
      <button
        className={paired ? 'secondary wide' : 'primary wide'}
        onClick={() => open(drill.twin || drill.id)}
      >
        {drill.twin ? 'Try the paired case' : 'Run again'} <ArrowRight size={17} />
      </button>
      <button className="secondary wide" onClick={() => downloadNotes(run)}>
        <Download size={16} />
        Export debrief (.md)
      </button>
    </section>
  );
}

export default function Simulator({ drill, run, open, busy, submit, recent, error, clearError }) {
  const steps = run?.steps ?? [];
  const elapsed = run?.elapsed ?? 0;
  return (
    <div className="simulator">
      <div className="overview">
        <div>
          <div className="meta">
            <Severity value={drill.severity} />
            <span className="service">{drill.service}</span>
            <i />
            <span>{drill.tag}</span>
          </div>
          <h1>{drill.title}</h1>
          <p>{drill.brief}</p>
        </div>
        <div className="run-tools">
          <Time elapsed={elapsed} target={drill.target} />
          {run && (
            <button
              className="icon restart"
              aria-label="Restart drill"
              title="Restart drill"
              disabled={busy}
              onClick={() => open(drill.id)}
            >
              <RotateCcw size={17} />
            </button>
          )}
        </div>
      </div>
      <main className={'layout ' + (run?.resolved ? 'resolved' : '')}>
        <div className="feed">
          <Chart drill={drill} />
          <Timeline drill={drill} steps={steps} />
          {!steps.length && drill.twin && (
            <div className="paired-note">
              <GitCompareArrows size={20} />
              <div>
                <b>Two cases, one alert</b>
                <p>Solve both checkout cases to compare the evidence and your fixes.</p>
              </div>
            </div>
          )}
        </div>
        {run?.resolved ? (
          <Debrief {...{ run, open, recent }} />
        ) : (
          <Actions {...{ drill, steps, elapsed, submit, busy, error, clearError }} />
        )}
      </main>
      <div className="under">
        <span>
          <ClipboardCheck size={15} />
          Simulated incident · No live infrastructure
        </span>
        <span>
          {run ? 'Saved in this browser workspace' : 'The clock advances only when you act.'}
        </span>
      </div>
    </div>
  );
}
