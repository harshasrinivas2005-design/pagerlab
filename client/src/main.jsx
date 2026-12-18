import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { request } from './api';
import { Header, Help, HistoryPage, Library } from './common';
import Simulator from './Simulator';
import Author from './Author';
import './style.css';

function App() {
  const [page, setPage] = useState('sim');
  const [data, setData] = useState(null);
  const [drill, setDrill] = useState(null);
  const [run, setRun] = useState(null);
  const [session, setSession] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const clearError = () => setError('');

  useEffect(() => {
    async function load() {
      try {
        const workspace = await request('/workspace');
        setData(workspace);
        const selected =
          workspace.drills.find((d) => d.id === sessionStorage.getItem('pl-drill')) ||
          workspace.drills[0];
        setDrill(selected);
        const id = sessionStorage.getItem('pl-run');
        if (id && workspace.recent.some((r) => r.id === id)) await resume(id);
      } catch (err) {
        setError(err.message);
      }
    }
    load();
  }, []);

  function navigate(next) {
    clearError();
    setPage(next);
    window.scrollTo(0, 0);
    if (next === 'history' || next === 'library') {
      setBusy(true);
      request('/workspace')
        .then(setData)
        .catch((e) => setError(e.message))
        .finally(() => setBusy(false));
    }
  }
  function select(drill, active = null) {
    setDrill(drill);
    setRun(active);
    setSession((n) => n + 1);
    sessionStorage.setItem('pl-drill', drill.id);
    if (active) sessionStorage.setItem('pl-run', active.id);
    else sessionStorage.removeItem('pl-run');
    navigate('sim');
  }
  async function perform(fn) {
    if (busy) return false;
    setBusy(true);
    clearError();
    try {
      await fn();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function resume(id) {
    return perform(async () => {
      const saved = await request('/runs/' + id);
      select(saved.drill, saved);
    });
  }
  function submit(step) {
    return perform(async () => {
      const saved = run
        ? await request('/runs/' + run.id + '/steps', { revision: run.revision, step })
        : await request('/runs', { drillId: drill.id, step });
      setRun(saved);
      sessionStorage.setItem('pl-run', saved.id);
      setData((prev) => ({
        ...prev,
        recent: [saved, ...prev.recent.filter((r) => r.id !== saved.id)].slice(0, 50),
      }));
      if (saved.resolved) window.scrollTo(0, 0);
    });
  }
  function save(spec) {
    return perform(async () => {
      const created = await request('/drills', spec);
      setData((prev) => ({ ...prev, drills: [...prev.drills, created] }));
      select(created);
    });
  }
  if (!data || !drill)
    return (
      <div className="loading">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="secondary" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            Loading drills…
          </>
        )}
      </div>
    );
  return (
    <>
      <Header {...{ page, navigate }} disabled={busy} help={() => setHelp(true)} />
      <div className="wrapper">
        {error && page !== 'new' && (
          <div className="error banner" role="alert">
            <CircleAlert size={18} />
            {error}
            <button onClick={() => location.reload()}>Refresh</button>
          </div>
        )}
        {page === 'sim' && (
          <Simulator
            key={session}
            {...{ drill, run, busy, submit, error, clearError }}
            recent={data.recent}
            open={(id) => select(data.drills.find((d) => d.id === id))}
          />
        )}
        {page === 'library' && (
          <Library drills={data.drills} open={(d) => select(d)} create={() => navigate('new')} />
        )}
        {page === 'history' && (
          <HistoryPage
            recent={data.recent}
            resume={resume}
            open={() => navigate('sim')}
            busy={busy}
          />
        )}
        {page === 'new' && (
          <Author {...{ save, busy, error, clearError }} cancel={() => navigate('library')} />
        )}
      </div>
      {help && <Help close={() => setHelp(false)} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
