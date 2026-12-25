import { createServer } from 'node:http';

// A local HTTP server that plays the part of the monitored API.
// Set `api.handler` to decide how it answers.
export async function startFakeApi() {
  const api = { handler: null, requestCount: 0 };
  const server = createServer((req, res) => {
    api.requestCount += 1;
    api.handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  api.url = `http://127.0.0.1:${server.address().port}/`;
  api.respondWith = (body, status = 200) => {
    api.handler = (req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
  };
  api.stop = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return api;
}
