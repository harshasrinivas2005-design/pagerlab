import { MongoClient } from 'mongodb';
import { Problem } from './validation.js';

export async function connectStore(uri) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db();
    const custom = db.collection('drills');
    const runs = db.collection('runs');
    await custom.createIndex({ workspace: 1, title: 1 }, { unique: true });
    await runs.createIndex({ workspace: 1, updatedAt: -1 });
    return {
      close: () => client.close(),
      ping: () => db.command({ ping: 1 }),
      listDrills: (workspace) => custom.find({ workspace }).sort({ _id: -1 }).toArray(),
      getDrill: (workspace, id) => custom.findOne({ workspace, id }),
      async addDrill(workspace, drill) {
        try {
          await custom.insertOne({ ...drill, workspace });
        } catch (error) {
          if (error.code === 11000) throw new Problem(409, 'Choose a different drill title.');
          throw error;
        }
      },
      recent: (workspace) => runs.find({ workspace }).sort({ updatedAt: -1 }).limit(50).toArray(),
      getRun: (workspace, id) => runs.findOne({ _id: id, workspace }),
      create: (run) => runs.insertOne(run),
      async replace(run, previousRevision) {
        // A concurrent request can invalidate the read between the transition and this write.
        const result = await runs.replaceOne(
          {
            _id: run._id,
            workspace: run.workspace,
            revision: previousRevision,
          },
          run,
        );
        return result.matchedCount === 1;
      },
    };
  } catch (err) {
    await client.close();
    throw err;
  }
}
