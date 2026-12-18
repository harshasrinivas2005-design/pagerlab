export async function request(path, body) {
  let response;
  try {
    response = await fetch(
      '/api' + path,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw new Error('Connection lost. Refresh to check your last saved action.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.error || 'The server did not return a valid response. Try again.');
  return data;
}

export function clock(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

// Escape user-supplied Markdown syntax in the exported training notes.
const plain = (text) => String(text).replace(/[\\<>&`*_{}[\]()#+.!|~-]/g, '\\$&');

export function notes(run) {
  const { drill, debrief, steps } = run;
  const rows = steps.flatMap((s) => [
    '### T+' + clock(s.elapsed) + ' · ' + plain(s.label),
    plain(s.result),
    ...(s.citation != null ? ['Cited check — ' + plain(drill.checks[s.citation].label)] : []),
    ...(s.note ? ['Reason — ' + plain(s.note)] : []),
  ]);
  return (
    [
      '# ' + plain(drill.title) + ' · ' + plain(drill.tag),
      'PagerLab practice run · Simulated data · ' + new Date(run.updatedAt).toISOString(),
      plain(drill.brief),
      'Restored in **' +
        clock(run.elapsed) +
        '** against a target of ' +
        clock(drill.target) +
        '. Fix attempts: ' +
        run.attempts +
        '.',
      '## Timeline',
      'T-05:00 · ' + plain(drill.change),
      'T+00:00 · ' + drill.rate + '% errors on ' + plain(drill.service),
      ...rows,
      '## Root cause',
      plain(debrief.cause),
      'Key check — ' +
        plain(drill.checks[debrief.keyCheck].label) +
        ' (' +
        (debrief.citedKey ? 'cited' : 'not cited') +
        ' on the successful fix).',
      '## Prevention',
      plain(debrief.prevention),
    ].join('\n\n') + '\n'
  );
}

export function downloadNotes(run) {
  const blob = new Blob([notes(run)], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pagerlab-' + run.drill.service + '-' + run.id.slice(0, 8) + '.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
