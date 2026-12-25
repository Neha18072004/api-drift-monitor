import app from './app.js';
import { connectDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';
import { startScheduler } from './services/scheduler.js';

async function start() {
  const config = loadConfig();
  await connectDatabase(config.mongodbUri);
  console.log('Connected to MongoDB');

  app.listen(config.port, (err) => {
    if (err) return exitWithError(err);
    console.log(`Server listening on http://localhost:${config.port}`);
    startScheduler();
  });
}

function exitWithError(err) {
  console.error('Failed to start:', err.message);
  process.exit(1);
}

start().catch(exitWithError);
