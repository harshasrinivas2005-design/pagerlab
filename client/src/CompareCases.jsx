import React, { useState } from 'react';
import { GitCompareArrows, Timer, CheckCircle2 } from 'lucide-react';
import { clock, request } from './api';
import { Modal } from './common';

// Both versions and both drills share the same 0–40% scale.
export function VersionBars({ split }) {
  return (
    <div className="version-bars" aria-label="Error rates by release">
      {[
        ['v2.7.9', split.old],
        ['v2.8.0', split.current],
      ].map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <div>
            <i style={{ width: (value / 40) * 100 + '%' }} />
          </div>
          <b>{value.toFixed(1)}%</b>
        </div>
      ))}
    </div>
  );
}

export function CompareCases({ run, otherId }) {
  const [other, setOther] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function compare() {
    setLoading(true);
    setError('');
    try {
      setOther(await request('/runs/' + otherId));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <button className="primary wide" onClick={compare} disabled={loading}>
        <GitCompareArrows size={18} /> {loading ? 'Loading…' : 'Compare both cases'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {other && (
        <Modal
          title="Same alert, different causes"
          className="comparison"
          onClose={() => setOther(null)}
        >
          <p>
            Both alerts showed <b>{run.drill.rate}% errors</b>. Each release served half the
            traffic. Splitting the errors by version changes the diagnosis.
          </p>
          <div className="pair">
            {[run, other]
              .sort((a, b) => a.tag.localeCompare(b.tag))
              .map((r) => (
                <section key={r.id}>
                  <div className="row">
                    <span className="tag">{r.tag}</span>
                    <span className="mono">
                      <Timer size={14} />
                      {clock(r.elapsed)}
                    </span>
                  </div>
                  <h3>{r.debrief.comparison.title}</h3>
                  <VersionBars split={r.debrief.comparison} />
                  <p>{r.debrief.cause}</p>
                  <b>
                    <CheckCircle2 size={17} />
                    {r.steps.at(-1).label}
                  </b>
                </section>
              ))}
          </div>
          <div className="paired-note">
            <GitCompareArrows size={20} />
            <div>
              <b>What to check next time</b>
              <p>
                Compare the old and new versions before rolling back. If both fail together, inspect
                their shared dependencies.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
