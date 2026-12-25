import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';

let mongo;

export async function startTestDatabase() {
  mongo = await MongoMemoryServer.create();
  await connectDatabase(mongo.getUri());
}

export async function stopTestDatabase() {
  await disconnectDatabase();
  await mongo?.stop();
}
