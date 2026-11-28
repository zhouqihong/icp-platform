'use strict';

/* 端到端接口冒烟测试：自动启动服务、走完教师发布与学生提交闭环、自动清理。 */

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 4399;
const BASE = 'http://127.0.0.1:' + PORT;
const DATA_FILE = path.join(os.tmpdir(), 'icp-smoke-' + Date.now() + '.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client() {
  let cookie = '';
  return {
    cookieHeader() { return cookie; },
    async req(method, urlPath, body) {
      const headers = { 'Content-Type': 'application/json' };
      if (cookie) headers.Cookie = cookie;
      const res = await fetch(BASE + urlPath, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie && setCookie.indexOf('icp_sid=') === 0) cookie = setCookie.split(';')[0];
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch (e) { data = text; }
      return { status: res.status, data: data };
    }
  };
}

(async () => {
  const env = Object.assign({}, process.env, { PORT: String(PORT), DATA_FILE: DATA_FILE, TEACHER_PASSWORD: 'demo1234' });
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], { env, stdio: 'ignore' });
  const teacher = client(), student = client();
  const pass = m => console.log('PASS ' + m);
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try { await fetch(BASE + '/api/auth/me'); ready = true; break; } catch (e) { await sleep(150); }
    }
    assert(ready, '服务未启动');
    pass('服务启动');

    let r = await teacher.req('GET', '/api/auth/me');
    assert.equal(r.data.role, 'guest');
    r = await teacher.req('POST', '/api/auth/teacher/login', { username: 'teacher', password: 'wrong' });
    assert.equal(r.status, 401);
    r = await teacher.req('POST', '/api/auth/teacher/login', { username: 'teacher', password: 'demo1234' });
    assert.equal(r.data.role, 'teacher');
    pass('教师登录与错误密码拒绝');

    r = await teacher.req('POST', '/api/teacher/courses', { code: 'T99', title: '测试课次', term: '测试', status: 'published' });
    assert.equal(r.status, 201);
    const courseId = r.data.id;
    const taskBody = {
      courseId: courseId, type: 'speaking', title: '测试口语任务', prompt: '请自我介绍',
      requirements: ['说出姓名', '说出国家'], keywords: ['我叫', '来自'],
      questions: ['你叫什么名字？', '你来自哪里？', '你喜欢什么？'], targetTurns: 3, status: 'published'
    };
    r = await teacher.req('POST', '/api/teacher/tasks', taskBody);
    assert.equal(r.status, 201);
    const taskId = r.data.id;
    r = await teacher.req('POST', '/api/teacher/links', { taskId: taskId });
    assert.equal(r.status, 201);
    const token = r.data.token;
    assert.match(token, /^CN\d{3}$/);
    pass('课次 / 任务 / 任务码创建');

    r = await student.req('GET', '/api/student/task?code=' + token);
    assert.equal(r.data.task.type, 'speaking');
    assert.equal(r.data.task.questions.length, 3);
    r = await student.req('POST', '/api/student/join', { code: token, nickname: '测试学生', nativeLang: '日语', consent: true });
    assert.equal(r.status, 200);
    r = await student.req('GET', '/api/student/submission');
    const submissionId = r.data.id;
    assert.equal(r.data.status, 'in_progress');
    for (const text of ['我叫小明，来自日本。', '我来自东京。', '我喜欢音乐。']) {
      r = await student.req('POST', '/api/student/turn', { text: text });
      assert.equal(r.status, 200);
    }
    r = await student.req('POST', '/api/student/submission/submit', {});
    assert.equal(r.status, 200);
    assert(r.data.score >= 0 && r.data.score <= 100);
    pass('学生口语三轮对话与提交');

    await student.req('GET', '/api/student/task?code=CN102');
    await student.req('POST', '/api/student/join', { code: 'CN102', nickname: '阅读学生', consent: true });
    r = await student.req('GET', '/api/student/submission');
    const answers = {};
    r.data.questions.forEach(q => { answers[q.id] = q.type === 'choice' ? '1' : '因为图书馆很安静，可以专心学习。'; });
    r = await student.req('PATCH', '/api/student/submission', { answers: answers });
    assert.equal(r.status, 200);
    r = await student.req('POST', '/api/student/submission/submit', {});
    assert.equal(r.status, 200);
    assert(Array.isArray(r.data.feedback.details));
    pass('学生阅读答题与逐题解析');

    await student.req('GET', '/api/student/task?code=CN103');
    await student.req('POST', '/api/student/join', { code: 'CN103', nickname: '写作学生', consent: true });
    r = await student.req('PATCH', '/api/student/submission', { responseText: '早上我七点起床，然后去教室上课。上午我有汉语课，老师很耐心。中午我和朋友一起去食堂吃饭。下午我去图书馆看书，那里很安静，我喜欢我的校园。' });
    assert.equal(r.status, 200);
    r = await student.req('POST', '/api/student/submission/submit', {});
    assert.equal(r.status, 200);
    assert(r.data.feedback.summary.indexOf('字') >= 0);
    pass('学生写作提交与批改');

    r = await student.req('GET', '/api/teacher/records');
    assert.equal(r.status, 401);
    r = await teacher.req('GET', '/api/teacher/records?courseId=' + courseId);
    assert.equal(r.status, 200);
    assert.equal(r.data.length, 1);
    r = await teacher.req('GET', '/api/teacher/records/' + submissionId);
    assert.equal(r.data.taskType, 'speaking');
    r = await teacher.req('PATCH', '/api/teacher/records/' + submissionId, { teacherNote: '进步明显', archived: true });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.teacherNote, '进步明显', JSON.stringify(r.data));
    r = await teacher.req('GET', '/api/teacher/records?archived=1');
    assert(r.data.some(x => x.id === submissionId));
    pass('教师记录查看、批注与归档');

    r = await teacher.req('GET', '/api/teacher/students');
    assert(r.data.length >= 4);
    r = await teacher.req('GET', '/api/teacher/overview');
    assert(r.data.stats.submitted >= 4);
    r = await fetch(BASE + '/api/teacher/export.csv?courseId=' + courseId, { headers: { Cookie: teacher.cookieHeader() } });
    assert.equal(r.status, 200);
    assert((await r.text()).indexOf('测试学生') >= 0);
    pass('学生管理、统计、CSV 导出与越权拦截');

    console.log('ALL SMOKE CHECKS PASSED');
  } catch (e) {
    console.error('FAILED:', e.stack || e);
    process.exitCode = 1;
  } finally {
    proc.kill();
    try { fs.unlinkSync(DATA_FILE); } catch (e) {}
  }
})();
