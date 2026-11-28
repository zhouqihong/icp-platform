'use strict';

const store = require('../lib/store');
const auth = require('../lib/auth');
const { ok, fail, readBody, requireFields } = require('../lib/http');

async function handleAuth(method, path, req, res) {
  if (method === 'POST' && path === '/api/auth/teacher/login') {
    const body = await readBody(req);
    requireFields(body, ['username', 'password']);
    const teacher = auth.verifyTeacher(body.username, body.password);
    if (!teacher) fail(401, '账号或密码不正确', 'bad_credentials');
    auth.issue(res, { role: 'teacher', userId: teacher.id, name: teacher.displayName });
    return ok({ role: 'teacher', name: teacher.displayName });
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    auth.clear(req, res);
    return ok({ ok: true });
  }

  if (method === 'GET' && path === '/api/auth/me') {
    const session = auth.current(req);
    if (!session) return ok({ role: 'guest' });
    const extra = session.role === 'student'
      ? { nickname: (store.get().students.find(function (s) { return s.id === session.userId; }) || {}).nickname || '', submissionId: session.submissionId }
      : {};
    return ok(Object.assign({ role: session.role, name: session.name || '' }, extra));
  }

  fail(404, '接口不存在', 'not_found');
}

module.exports = { handleAuth };
