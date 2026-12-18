import { start, handleShutdown } from './start.js';

try {
  const app = await start({
    uri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pagerlab',
    port: Number(process.env.PORT || 4173),
    host: process.env.HOST || '127.0.0.1',
    dev: process.argv.includes('--dev'),
  });
  console.log('PagerLab running at', app.url);
  handleShutdown(app);
} catch (err) {
  console.error(
    'PagerLab could not start (' + err.name + '). Check MongoDB, your port and the client build.',
  );
  process.exitCode = 1;
}
