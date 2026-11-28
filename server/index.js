'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./lib/store');
const { route } = require('./router');
const { ApiError, ok } = require('./lib/http');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, '..', 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

function staticFile(pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname).replace(/^\/+/, ''); } catch (e) { return null; }
  if (!rel) return path.join(PUBLIC, 'teacher', 'index.html');
  if (rel === 'teacher' || rel === 'teacher/' || rel === 'teacher/index.html') return path.join(PUBLIC, 'teacher', 'index.html');
  if (rel === 'student' || rel === 'student/' || rel === 'student/index.html' || rel === 's' || rel === 's/') return path.join(PUBLIC, 'student', 'index.html');
  if (/^s\/[^/]+\/?$/.test(rel)) return path.join(PUBLIC, 'student', 'index.html');
  const full = path.resolve(PUBLIC, rel);
  if (full !== PUBLIC && full.indexOf(PUBLIC + path.sep) !== 0) return null;
  return full;
}

function isEnvelope(r) {
  return !!(r && typeof r === 'object' && Number.isInteger(r.status)
    && r.status >= 100 && r.status < 600 && Object.prototype.hasOwnProperty.call(r, 'body'));
}

function send(res, result) {
  const status = result.status || 200;
  const headers = Object.assign({}, result.headers);
  const body = result.body;
  if (typeof body === 'string' && headers['Content-Type'] && headers['Content-Type'].indexOf('text/csv') === 0) {
    res.writeHead(status, headers);
    res.end(body);
    return;
  }
  if (!headers['Content-Type']) headers['Content-Type'] = 'application/json; charset=utf-8';
  headers['Cache-Control'] = 'no-store';
  res.writeHead(status, headers);
  res.end(body == null ? '' : JSON.stringify(body));
}

function serveStatic(res, file) {
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}

store.init();

const server = http.createServer(async function (req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
    if (url.pathname.indexOf('/api/') === 0) {
      const result = await route(req.method, url.pathname, req, res, url);
      send(res, isEnvelope(result) ? result : ok(result == null ? null : result));
      return;
    }
    serveStatic(res, staticFile(url.pathname));
  } catch (e) {
    if (res.headersSent) { res.end(); return; }
    const status = e instanceof ApiError ? e.status : 500;
    const message = e instanceof ApiError ? e.message : '服务器内部错误';
    if (status === 500) console.error('[server]', e);
    send(res, { status: status, body: { error: message, code: e.code || 'internal_error' } });
  }
});

server.listen(PORT, '127.0.0.1', function () {
  console.log('国际中文智能练习平台已启动：http://127.0.0.1:' + PORT);
  console.log('教师端：http://127.0.0.1:' + PORT + '/teacher');
  console.log('学生端示例：http://127.0.0.1:' + PORT + '/s/CN101');
  console.log('数据文件：' + store.dataFile);
});
