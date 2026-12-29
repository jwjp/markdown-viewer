import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const TYPES = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json'
};

const BASE = '/markdown-viewer/';

// Serves docs/ on a free local port, one folder down as on the real site. A link that
// climbs too far is then missing here too.
export async function serveDocs() {
  const root = resolve('docs');
  const server = createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith(BASE)) {
      response.writeHead(404).end();
      return;
    }
    const file = resolve(root, decodeURIComponent(url.pathname.slice(BASE.length)).replace(/(^|\/)$/, '$1index.html'));
    if (!file.startsWith(root + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const body = readFileSync(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}${BASE}`,
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); })
  };
}
