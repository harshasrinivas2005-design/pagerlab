import React, { useState } from 'react';
import { Activity, GitPullRequest } from 'lucide-react';

// A synthetic 15 minute snapshot ending at the page. Each sample spans 15 seconds.
const profile = [
  1, 1, 1.1, 1, 1.5, 1.3, 1.8, 1.4, 1, 1.5, 1.2, 1, 1.5, 1.3, 1, 1, 1.5, 1.2, 1.7, 1.4, 1.2, 1.1, 1,
  1.6, 1.2, 1.4, 1.7, 1, 1.2, 1.3, 1.5, 1.1, 1.3, 1.6, 1.3, 1.6, 1.1, 1.4, 1.1, 1, 1.3, 2, 2.8, 7,
  23, 21, 41, 57, 50, 63, 76, 87, 72, 79, 75, 85, 92, 84, 91, 96, 100,
];

export default function Chart({ drill }) {
  const [hover, setHover] = useState(null);
  const scale = Math.ceil(drill.rate / 5) * 5;
  const values = profile.map((p, i) => (i <= 40 ? 0.2 * p : (drill.rate * p) / 100));
  const coords = values.map((value, i) => [i * 10, 140 - (value / scale) * 135]);
  const path = 'M' + coords.map(([x, y]) => x + ',' + y).join(' L');
  const point = hover ?? 60;
  const before = (60 - point) * 15;

  return (
    <section className="chart" aria-label="Simulated error rate at the time of the alert">
      <div className="row">
        <span className="chart-title">
          <Activity size={18} />
          HTTP 5xx error rate
        </span>
        <span className="snapshot">15 min before alert</span>
      </div>
      <div className="metric">
        <strong>{values[point].toFixed(1)}%</strong>
        {hover == null ? (
          <span className="base">
            Baseline <b>0.2%</b>
          </span>
        ) : (
          <span className="base">
            {before
              ? Math.floor(before / 60) + 'm ' + (before % 60) + 's before alert'
              : 'At alert'}
          </span>
        )}
      </div>
      <div
        className="plot"
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setHover(
            Math.max(0, Math.min(60, Math.round(((e.clientX - box.left) * 60) / box.width))),
          );
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="grid-line" style={{ bottom: ((i * 135) / 140) * 25 + '%' }}>
            <span>{Number(((i * scale) / 4).toFixed(2))}%</span>
          </span>
        ))}
        <div className="deploy-marker">
          <span>
            <GitPullRequest size={13} />
            {drill.tag.startsWith('Case') ? 'v2.8.0 deploy' : 'Change'}
          </span>
        </div>
        <svg viewBox="0 0 600 140" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#ff8056" stopOpacity=".44" />
              <stop offset="100%" stopColor="#f66945" stopOpacity=".03" />
            </linearGradient>
          </defs>
          <path d={path + ' L600 140 H0 Z'} fill="url(#area)" />
          <path
            d={path}
            fill="none"
            stroke="#ff865e"
            strokeWidth="2.7"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className="dot"
          style={{ left: (point * 100) / 60 + '%', top: (coords[point][1] * 100) / 140 + '%' }}
        />
        {hover != null && <div className="cursor" style={{ left: (point * 100) / 60 + '%' }} />}
        <div className="labels">
          {['−15m', '−10m', '−5m', 'Alert'].map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
