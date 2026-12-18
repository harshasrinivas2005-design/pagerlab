import express from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import { drills } from './drills.js';
import { applyStep, begin, present, publicDrill, summary } from './engine.js';
import { Problem, drillSchema, newRunSchema, advanceSchema, runIdSchema } from './validation.js';

// An anonymous browser workspace. The raw cookie is never saved in MongoDB.
function identify(req, res, next) {
  let key = req.headers.cookie?.match(/(?:^|;\s*)pl_workspace=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!key) {
    key = randomBytes(32).toString('hex');
    res.cookie('pl_workspace', key, {
      httpOnly: true,
      secure: process.env.SECURE_COOKIE === 'true',
      sameSite: 'strict',
      path: '/api',
      maxAge: 30 * 86400 * 1000,
    });
  }
  req.workspace = createHash('sha256').update(key).digest('hex');
  res.set('Cache-Control', 'no-store');
  next();
}

export function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    });
    next();
  });
  const api = express.Router();
  api.get('/health', async (_req, res) => {
    try {
      await store.ping();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: 'Database unavailable.' });
    }
  });
  api.use(
    identify,
    (req, _res, next) => {
      if (req.method === 'POST' && !req.is('application/json'))
        throw new Problem(415, 'Send a JSON body.');
      next();
    },
    express.json({ limit: '16kb' }),
  );

  api.get('/workspace', async (req, res) => {
    const [custom, runs] = await Promise.all([
      store.listDrills(req.workspace),
      store.recent(req.workspace),
    ]);
    res.json({ drills: [...drills, ...custom].map(publicDrill), recent: runs.map(summary) });
  });

  api.post('/drills', async (req, res) => {
    const drill = { ...drillSchema.parse(req.body), id: randomUUID(), tag: 'Custom' };
    await store.addDrill(req.workspace, drill);
    res.status(201).json(publicDrill(drill));
  });

  // Save the first action with the run. Looking at a drill creates no empty history rows.
  api.post('/runs', async (req, res) => {
    const { drillId, step } = newRunSchema.parse(req.body);
    const drill =
      drills.find((d) => d.id === drillId) ?? (await store.getDrill(req.workspace, drillId));
    if (!drill) throw new Problem(404, 'Drill not found in this workspace.');
    const run = applyStep(begin(randomUUID(), req.workspace, drill), step);
    await store.create(run);
    res.status(201).json(present(run));
  });

  async function readRun(req) {
    const run = await store.getRun(req.workspace, runIdSchema.parse(req.params.id));
    if (!run) throw new Problem(404, 'Run not found in this browser workspace.');
    return run;
  }
  api.get('/runs/:id', async (req, res) => res.json(present(await readRun(req))));
  api.post('/runs/:id/steps', async (req, res) => {
    const { revision, step } = advanceSchema.parse(req.body);
    const conflict = () =>
      new Problem(409, 'This run changed in another tab. Refresh to see the latest step.');
    const previous = await readRun(req);
    if (previous.revision !== revision) throw conflict();
    const next = applyStep(previous, step);
    if (!(await store.replace(next, revision))) throw conflict();
    res.json(present(next));
  });
  api.use((_req, _res) => {
    throw new Problem(404, 'API route not found.');
  });
  api.use((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      const issue = err.issues[0];
      return res
        .status(422)
        .json({ error: [issue.path.join('.'), issue.message].filter(Boolean).join(' — ') });
    }
    if (err instanceof Problem) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (err.type === 'entity.too.large')
      return res.status(413).json({ error: 'Request exceeds 16 KB.' });
    if (err.status === 415) return res.status(415).json({ error: 'Unsupported request encoding.' });
    console.error('API error', err.name, err.code);
    res.status(500).json({ error: 'Could not complete the request. Refresh and try again.' });
  });
  app.use('/api', api);
  return app;
}
