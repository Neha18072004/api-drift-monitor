import mongoose from 'mongoose';

export async function connectDatabase(uri) {
  // Fail after 5 seconds instead of the default 30 if MongoDB is not running.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
