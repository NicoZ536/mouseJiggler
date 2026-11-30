// Minimaler statischer Server für die lokale Vorschau: node tools/serve.js [ordner] [port] [host]
// Standard nur 127.0.0.1; mit Host 0.0.0.0 im WLAN erreichbar (ohne HTTPS: kein Wake Lock, kein Offline).
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || 'app') + path.sep, port = Number(process.argv[3] || 8080);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (p.endsWith(path.sep)) p = path.join(p, 'index.html');
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(port, process.argv[4] || '127.0.0.1', () => console.log(`Mouse Jiggler Pad: Port ${port}, Host ${process.argv[4] || '127.0.0.1'}`));
