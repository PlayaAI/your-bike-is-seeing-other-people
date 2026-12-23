import { createServer, request } from 'node:http'; import { connect } from 'node:net';
/** A stand-in for the production reverse proxy: strips a path prefix, passes WebSockets, refuses everything outside the prefix. */
export function prefixProxy(port: number, to: number, prefix: string) {
  const strip = (u: string) => (u.startsWith(prefix + '/') ? u.slice(prefix.length) : null);
  const s = createServer((q, r) => { if (q.url!.split('?')[0] === prefix) { r.writeHead(308, { location: q.url!.replace(prefix, prefix + '/') }); r.end(); return; } const path = strip(q.url!); if (path === null) { r.writeHead(404); r.end(); return; } q.pipe(request({ port: to, host: "127.0.0.1", path, method: q.method, headers: q.headers }, (a) => { r.writeHead(a.statusCode!, a.headers); a.pipe(r); })); });
  s.on('upgrade', (q, sock, head) => { const path = strip(q.url!); if (path === null) { sock.destroy(); return; } const c = connect(to, '127.0.0.1', () => { c.write(`GET ${path} HTTP/1.1\r\n` + Object.entries(q.headers).map(([k, v]) => `${k}: ${v}\r\n`).join('') + '\r\n'); c.write(head); sock.pipe(c).pipe(sock); }); c.on('error', () => sock.destroy()); sock.on('error', () => c.destroy()); });
  return new Promise<{ close(): void }>((r) => s.listen(port, '127.0.0.1', () => r({ close: () => { s.close(); s.closeAllConnections(); } })));
}
