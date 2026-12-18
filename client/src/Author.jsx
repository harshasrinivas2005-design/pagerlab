import React, { useState } from 'react';
import { ArrowRight, FileText } from 'lucide-react';

const sample = {
  title: 'Profile requests are timing out',
  service: 'profile-api',
  severity: 'SEV 2',
  brief: 'The profile page is failing for some users. Find the bottleneck and restore access.',
  change: 'Profile image update released',
  rate: 8.7,
  target: 180,
  checks: [
    {
      label: 'Compare versions',
      seconds: 30,
      result: 'Both releases time out. No single version accounts for the errors.',
    },
    {
      label: 'Inspect cache metrics',
      seconds: 45,
      result:
        'Cache hits fell from 98% to 12% when a refresh job paused. Database reads grew tenfold.',
    },
  ],
  fixes: [
    {
      label: 'Resume cache refresh',
      seconds: 60,
      result: 'The cache is warm again. The read load falls and errors return to baseline.',
    },
    {
      label: 'Roll back the image update',
      seconds: 45,
      result: 'Requests to the old version are still timing out.',
    },
  ],
  keyCheck: 1,
  correctFix: 0,
  cause:
    'The paused refresh job left the cache empty, forcing requests to compete for database reads.',
  prevention: 'Alert on missed refreshes and stagger key expiration.',
};

const empty = {
  ...sample,
  title: '',
  service: '',
  brief: '',
  change: '',
  cause: '',
  prevention: '',
  rate: 10,
  checks: sample.checks.map((c) => ({ ...c, label: '', result: '' })),
  fixes: sample.fixes.map((c) => ({ ...c, label: '', result: '' })),
  keyCheck: 0,
};

function Field({ label, change, value, limit = 64, min = 2, placeholder, pattern }) {
  return (
    <label>
      {label}
      <input
        required
        minLength={min}
        maxLength={limit}
        value={value}
        pattern={pattern}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

export default function Author({ save, busy, cancel, error, clearError }) {
  const [data, setData] = useState(empty);
  const update = (key, value) => {
    setData({ ...data, [key]: value });
    clearError();
  };
  function field(key, label, limit, min, placeholder, pattern) {
    return (
      <Field
        {...{ label, limit, min, placeholder, pattern }}
        value={data[key]}
        change={(v) => update(key, v)}
      />
    );
  }
  function options(group, key) {
    const check = group === 'checks';
    return (
      <section className="card">
        <h2>{check ? '2. Evidence' : '3. Response options'}</h2>
        <p>
          {check
            ? 'Enter two checks. Mark the one that best explains the incident.'
            : 'Enter two fixes. Mark the one that restores service.'}
        </p>
        {data[group].map((item, i) => {
          function edit(k, v) {
            update(
              group,
              data[group].map((row, j) => (j === i ? { ...row, [k]: v } : row)),
            );
          }
          return (
            <div key={i} className="entry">
              <div className="row">
                <b>
                  {check ? 'Check' : 'Fix'} {i + 1} · +{item.seconds}s
                </b>
                <label className="radio">
                  <input
                    type="radio"
                    name={key}
                    checked={data[key] === i}
                    onChange={() => update(key, i)}
                  />
                  {check ? 'Key check' : 'Restores service'}
                </label>
              </div>
              <Field
                label="Action"
                value={item.label}
                change={(v) => edit('label', v)}
                placeholder={check ? 'Inspect a metric' : 'Apply a fix'}
              />
              <Field
                label={check ? 'What the engineer sees' : 'Outcome after this fix'}
                value={item.result}
                change={(v) => edit('result', v)}
                limit={320}
                min={5}
              />
            </div>
          );
        })}
      </section>
    );
  }
  return (
    <form
      className="page author"
      onSubmit={(e) => {
        e.preventDefault();
        save({ ...data, rate: Number(data.rate) });
      }}
    >
      <h1>Create a drill</h1>
      <p>
        Use fictional or anonymised details. Keep credentials, customer information and raw logs out
        of your drill.
      </p>
      <section className="card">
        <div className="row">
          <h2>1. Opening alert</h2>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setData(sample);
              clearError();
            }}
          >
            <FileText size={16} />
            Load example
          </button>
        </div>
        {field('title', 'Drill title', 70, 4, 'Profile requests are timing out')}
        <div className="form-grid">
          {field('service', 'Service ID', 32, 2, 'profile-api', '[a-z0-9][a-z0-9.\\-]*')}
          <label>
            Severity
            <select value={data.severity} onChange={(e) => update('severity', e.target.value)}>
              {['SEV 1', 'SEV 2', 'SEV 3'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            5xx rate (%)
            <input
              type="number"
              min="1"
              max="100"
              step="0.1"
              required
              value={data.rate}
              onChange={(e) => update('rate', e.target.value)}
            />
          </label>
        </div>
        {field('brief', 'What are users experiencing?', 200, 10)}
        {field('change', 'Change five minutes before the alert', 60, 2)}
      </section>
      {options('checks', 'keyCheck')}
      {options('fixes', 'correctFix')}
      <section className="card">
        <h2>4. Debrief</h2>
        {field('cause', 'Root cause', 320, 10)}
        {field('prevention', 'How to prevent a repeat', 250, 5)}
        <p>These details appear after recovery. The target for a custom drill is 3 minutes.</p>
      </section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="buttons">
        <button type="button" className="secondary" onClick={cancel} disabled={busy}>
          Cancel
        </button>
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save and simulate'}
          <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}
