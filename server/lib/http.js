'use strict';

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'error';
  }
}

function ok(body, status, headers) {
  return { status: status || 200, headers: headers || {}, body: body === undefined ? null : body };
}

function fail(status, message, code) {
  throw new ApiError(status, message, code);
}

function requireFields(obj, fields) {
  const missing = fields.filter(function (f) {
    const v = obj && obj[f];
    return v === undefined || v === null || String(v).trim() === '';
  });
  if (missing.length) fail(400, '缺少必填字段：' + missing.join('、'), 'missing_fields');
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) fail(413, '请求内容过大', 'payload_too_large');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, '请求体必须是 JSON 对象', 'bad_body');
    return parsed;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    fail(400, 'JSON 格式错误', 'bad_json');
  }
}

function queryOf(url) {
  const out = {};
  url.searchParams.forEach(function (v, k) { out[k] = v; });
  return out;
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

module.exports = { ApiError, ok, fail, requireFields, readBody, queryOf, escapeHtml, uid };
