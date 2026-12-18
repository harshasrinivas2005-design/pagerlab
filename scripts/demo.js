import { temporaryDatabase } from './temp-db.js';
import { start, handleShutdown } from '../server/start.js';

console.log('Starting a temporary MongoDB. The first run may download the MongoDB binary.');
const db = await temporaryDatabase();
try {
  const app = await start({
    uri: db.getUri('pagerlab_demo'),
    port: Number(process.env.PORT || 4173),
  });
  console.log('Open', app.url, '— demo data disappears when you stop this process.');
  handleShutdown(app, () => db.stop());
} catch (e) {
  await db.stop();
  throw e;
}
