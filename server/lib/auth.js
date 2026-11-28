'use strict';

const crypto = require('node:crypto');
const store = require('./store');
const { ApiError, fail } = require('./http');

const COOKIE = 'icp_sid';
const MAX_AGE = 8 * 60 * 60;
const sessions = new Map();

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i < 0) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function current(req) {
  const sid = parseCookies(req.headers.cookie)[COOKIE];
  if (!sid) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return session;
}

function issue(res, payload) {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, Object.assign({ expiresAt: Date.now() + MAX_AGE * 1000 }, payload));
  res.setHeader('Set-Cookie', COOKIE + '=' + sid + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + MAX_AGE);
  return sid;
}

function clear(req, res) {
  const sid = parseCookies(req.headers.cookie)[COOKIE];
  if (sid) sessions.delete(sid);
  res.setHeader('Set-Cookie', COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function teacherSession(req) {
  const session = current(req);
  if (!session || session.role !== 'teacher') fail(401, '请先登录教师端', 'unauthorized');
  return session;
}

function studentSession(req) {
  const session = current(req);
  if (!session || session.role !== 'student') fail(401, '请通过任务链接进入', 'unauthorized');
  return session;
}

function verifyTeacher(username, password) {
  const teacher = store.get().teachers.find(function (t) { return t.username === username; });
  if (!teacher) return null;
  const actual = crypto.scryptSync(String(password), teacher.passwordSalt, 64);
  const expected = Buffer.from(teacher.passwordHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected) ? teacher : null;
}

module.exports = { current, issue, clear, teacherSession, studentSession, verifyTeacher, ApiError };
