import express from 'express';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createApp } from './app.js';
import { connectStore } from './store.js';

const clientDir = fileURLToPath(new URL('../client/', import.meta.url));

export async function start({ uri, host = '127.0.0.1', port = 4173, dev = false }) {
  if (!dev && !existsSync(clientDir + 'dist/index.html'))
    throw new Error('Run npm run build first.');
  const store = await connectStore(uri);
  const app = createApp(store);
  const server = createServer(app);
  let vite;
  try {
    if (dev) {
      const { createServer: createViteServer } = await import('vite');
      vite = await createViteServer({
        root: clientDir,
        server: { middlewareMode: true, hmr: { server } },
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static(clientDir + 'dist'));
    }
    server.listen(port, host);
    await once(server, 'listening');
    return {
      url: 'http://' + host + ':' + server.address().port,
      async close() {
        await vite?.close();
        await new Promise((resolve) => server.close(resolve));
        await store.close();
      },
    };
  } catch (err) {
    await vite?.close();
    await store.close();
    throw err;
  }
}

export function handleShutdown(app, cleanup) {
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    try {
      await app.close();
    } finally {
      await cleanup?.();
    }
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
