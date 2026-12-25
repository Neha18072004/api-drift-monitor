export function loadConfig(env = process.env) {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env first.');
  }

  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a number between 1 and 65535.');
  }

  return { port, mongodbUri: env.MONGODB_URI };
}

export function isLocalUrlAllowed(env = process.env) {
  return env.ALLOW_LOCAL_URLS === 'true';
}
