import { MongoMemoryServer } from 'mongodb-memory-server-core';

// Starts a real, temporary mongod. It never touches the developer's configured database.
export async function temporaryDatabase() {
  return MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.24' },
    instance: { ip: '127.0.0.1', args: process.platform === 'win32' ? [] : ['--nounixsocket'] },
  });
}
