import { once } from 'node:events';
import { createApp } from '../server/app.js';

export async function listen(store) {
  const server = createApp(store).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  return {
    close: () => new Promise((resolve) => server.close(resolve)),
    client() {
      let cookie = '';
      return async (path, body, headers = {}) => {
        const response = await fetch(base + path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: { cookie, 'content-type': 'application/json', ...headers },
          body: typeof body === 'string' ? body : JSON.stringify(body),
        });
        cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie;
        return { status: response.status, body: await response.json() };
      };
    },
  };
}
