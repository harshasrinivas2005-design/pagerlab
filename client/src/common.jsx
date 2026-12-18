import React, { useEffect, useRef } from 'react';
import {
  Activity,
  Library as LibraryIcon,
  History,
  CircleHelp,
  Plus,
  X,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  CircleCheck,
  Clock3,
  Search,
  Zap,
  ClipboardCheck,
  Check,
} from 'lucide-react';
import { clock } from './api';

const pages = [
  ['sim', 'Simulator', Activity],
  ['library', 'Drill library', LibraryIcon],
  ['history', 'Run history', History],
];

export function Header({ page, navigate, disabled, help }) {
  return (
    <header>
      <div className="wrapper head">
        <a
          className="brand"
          href="#sim"
          onClick={(e) => {
            e.preventDefault();
            if (!disabled) navigate('sim');
          }}
        >
          <img src="/mark.svg" width="34" height="34" alt="" />
          PagerLab
        </a>
        <nav aria-label="Main">
          {pages.map(([key, label, Icon]) => (
            <button
              key={key}
              aria-current={page === key ? 'page' : undefined}
              disabled={disabled}
              onClick={() => navigate(key)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <button className="plain" aria-label="How to play" onClick={help}>
            <CircleHelp size={17} />
            <span>How to play</span>
          </button>
          <button className="primary" disabled={disabled} onClick={() => navigate('new')}>
            <Plus size={17} />
            New drill
          </button>
        </div>
      </div>
    </header>
  );
}

export function Modal({ title, onClose, children, locked = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={className}
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
    >
      <div className="row">
        <h2 id="modal-title">{title}</h2>
        <button className="icon" aria-label="Close" disabled={locked} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Help({ close }) {
  return (
    <Modal title="How to play" onClose={close}>
      <p>
        You're on call for a fictional service. Your job is to restore it and explain the evidence
        behind your decision.
      </p>
      {[
        [
          Clock3,
          'Take your time',
          'The clock only advances by the seconds shown on each action. Passing the target does not end the drill.',
        ],
        [
          Search,
          'Run a check',
          'Read the results in the incident timeline. You can run each check once.',
        ],
        [
          Zap,
          'Choose a fix',
          'Review your choice, cite a check and apply the fix. If the incident continues, try another option.',
        ],
        [
          ClipboardCheck,
          'Review your response',
          'Aim to meet the target, choose the right fix first and cite the key check. Export your notes or try the paired case.',
        ],
      ].map(([Icon, title, text]) => (
        <section key={title} className="tip">
          <Icon />
          <div>
            <b>{title}</b>
            <p>{text}</p>
          </div>
        </section>
      ))}
      <button className="primary wide" onClick={close}>
        Got it <Check size={17} />
      </button>
    </Modal>
  );
}

export function Severity({ value }) {
  return (
    <span className={'severity sev' + value.at(-1)}>
      <i />
      {value}
    </span>
  );
}

export function Library({ drills, open, create }) {
  return (
    <section className="page">
      <h1>Drill library</h1>
      <p>Run both checkout cases. The opening alert is identical, but the evidence changes.</p>
      <div className="cards">
        {drills.map((d) => (
          <article key={d.id} className="card drill-card">
            <div className="row">
              <Severity value={d.severity} />
              <span className="tag">{d.tag}</span>
            </div>
            <h2>{d.title}</h2>
            <p>{d.brief}</p>
            <div className="service">
              {d.service} <span>·</span> Target {clock(d.target)}
            </div>
            <button className="secondary" onClick={() => open(d)}>
              Start drill <ArrowRight size={16} />
            </button>
          </article>
        ))}
        <button className="new-card" onClick={create}>
          <Plus size={25} />
          Create a drill<span>Turn a past incident into practice.</span>
        </button>
      </div>
    </section>
  );
}

export function HistoryPage({ recent, resume, open, busy }) {
  return (
    <section className="page">
      <h1>Run history</h1>
      <p>Review your last 50 runs in this browser. The first action saves a run.</p>
      <div className="card history">
        {!recent.length ? (
          <div className="empty">
            <History />
            <h2>No runs yet</h2>
            <p>Try a check to start your first run.</p>
            <button className="primary" onClick={open}>
              Open simulator <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          recent.map((r) => (
            <button
              key={r.id}
              disabled={busy}
              className="history-line"
              onClick={() => resume(r.id)}
            >
              <span className={'state ' + (r.resolved ? 'good' : '')}>
                {r.resolved ? <CircleCheck size={15} /> : <RefreshCw size={15} />}
                {r.resolved ? 'Resolved' : 'In progress'}
              </span>
              <span className="topic">
                <strong>{r.title}</strong> · {r.tag}
                <small>{new Date(r.updatedAt).toLocaleString()}</small>
              </span>
              <span className="mono">{clock(r.elapsed)}</span>
              <span className="dest">
                {r.resolved ? 'Debrief' : 'Resume'} <ChevronRight size={16} />
              </span>
            </button>
          ))
        )}
      </div>
    </section>
  );
}
