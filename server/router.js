'use strict';

const { handleAuth } = require('./api/auth');
const { handleTeacher } = require('./api/teacher');
const { handleStudent } = require('./api/student');
const { fail } = require('./lib/http');

async function route(method, pathname, req, res, url) {
  if (pathname.indexOf('/api/auth/') === 0) return handleAuth(method, pathname, req, res);
  if (pathname.indexOf('/api/teacher/') === 0) return handleTeacher(method, pathname, req, res, url);
  if (pathname.indexOf('/api/student/') === 0) return handleStudent(method, pathname, req, res, url);
  fail(404, '接口不存在', 'not_found');
}

module.exports = { route };
