'use strict';

const store = require('../lib/store');
const auth = require('../lib/auth');
const agent = require('../lib/agent');
const { ok, fail, readBody, requireFields, queryOf, uid } = require('../lib/http');

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function findById(list, id) { return list.find(function (x) { return x.id === id; }); }
function taskOf(db, id) { return findById(db.tasks, id); }
function courseOf(db, id) { return findById(db.courses, id); }

function mySubmission(req) {
  const session = auth.studentSession(req);
  const sub = findById(store.get().submissions, session.submissionId);
  if (!sub || sub.studentId !== session.userId) fail(403, '无权访问该记录', 'forbidden');
  return { session: session, sub: sub };
}

function publicTask(db, task, token) {
  const course = courseOf(db, task.courseId) || {};
  const questions = task.type === 'reading'
    ? (task.questions || []).map(function (q) { return { id: q.id, type: q.type, text: q.text, options: q.options || [] }; })
    : (task.questions || []);
  return {
    token: token, id: task.id, type: task.type, title: task.title, prompt: task.prompt,
    material: task.material || '', requirements: task.requirements || [],
    questions: questions, targetTurns: task.targetTurns || 3, minChars: task.minChars || 0,
    courseCode: course.code || '', courseTitle: course.title || ''
  };
}

function submissionView(db, sub) {
  const task = taskOf(db, sub.taskId) || {};
  const course = courseOf(db, sub.courseId) || {};
  return {
    id: sub.id, status: sub.status, startedAt: sub.startedAt, submittedAt: sub.submittedAt,
    durationSec: sub.durationSec, taskId: sub.taskId, taskType: task.type || '', taskTitle: task.title || '',
    courseCode: course.code || '', courseTitle: course.title || '',
    score: sub.score, dimensions: sub.dimensions || null, feedback: sub.feedback || null,
    turns: sub.turns || [], answers: sub.answers || {}, responseText: sub.responseText || '',
    requirements: task.requirements || [], material: task.material || '',
    questions: sub.status === 'submitted' ? (task.questions || []) : (task.type === 'reading'
      ? (task.questions || []).map(function (q) { return { id: q.id, type: q.type, text: q.text, options: q.options || [] }; })
      : (task.questions || []))
  };
}

async function handleStudent(method, path, req, res, url) {
  const query = queryOf(url);
  const db = store.get();
  const session = auth.current(req);
  let m;

  if (method === 'GET' && path === '/api/student/task') {
    const code = String(query.code || '').trim().toUpperCase();
    if (!code) fail(400, '请提供任务码', 'missing_code');
    const link = db.links.find(function (l) { return l.token === code; });
    if (!link || link.status !== 'active') fail(404, '任务码无效或已停用', 'bad_code');
    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) fail(404, '任务码已过期', 'expired_code');
    const task = taskOf(db, link.taskId);
    if (!task || task.status !== 'published') fail(404, '任务尚未开放', 'task_closed');
    let existing = null;
    if (session && session.role === 'student') {
      const found = db.submissions.find(function (s) { return s.studentId === session.userId && s.taskId === task.id && s.status === 'in_progress'; });
      if (found) existing = { id: found.id, status: found.status };
    }
    return ok({ task: publicTask(db, task, code), existing: existing });
  }

  if (method === 'POST' && path === '/api/student/join') {
    const body = await readBody(req);
    requireFields(body, ['code', 'nickname']);
    if (!body.consent) fail(400, '请先确认信息用途说明', 'consent_required');
    const code = String(body.code).trim().toUpperCase();
    const link = db.links.find(function (l) { return l.token === code; });
    if (!link || link.status !== 'active') fail(404, '任务码无效或已停用', 'bad_code');
    const task = taskOf(db, link.taskId);
    if (!task || task.status !== 'published') fail(404, '任务尚未开放', 'task_closed');
    const nickname = String(body.nickname).trim().slice(0, 16);
    let student = db.students.find(function (s) { return s.nickname.toLowerCase() === nickname.toLowerCase(); });
    const now = new Date().toISOString();
    if (!student) {
      student = { id: uid('student'), nickname: nickname, nativeLang: String(body.nativeLang || '').trim().slice(0, 16), consent: true, createdAt: now };
      await store.update(function (d) { d.students.push(student); });
    }
    let submission = db.submissions.find(function (s) { return s.studentId === student.id && s.taskId === task.id && s.status === 'in_progress'; });
    if (!submission) {
      submission = {
        id: uid('submission'), taskId: task.id, courseId: task.courseId, linkToken: code, studentId: student.id,
        status: 'in_progress', startedAt: now, submittedAt: null, durationSec: 0,
        turns: task.type === 'speaking' ? [{ role: 'agent', text: (task.questions || [])[0] || task.prompt, ts: now }] : [],
        answers: {}, responseText: '', score: null, dimensions: null, feedback: null, archived: false, teacherNote: ''
      };
      await store.update(function (d) { d.submissions.unshift(submission); });
    }
    auth.issue(res, { role: 'student', userId: student.id, name: student.nickname, submissionId: submission.id });
    return ok({ submissionId: submission.id, taskType: task.type, nickname: student.nickname });
  }

  if (method === 'POST' && path === '/api/student/switch') {
    const s = auth.studentSession(req);
    const body = await readBody(req);
    requireFields(body, ['submissionId']);
    const sub = findById(store.get().submissions, body.submissionId);
    if (!sub || sub.studentId !== s.userId) fail(403, '无权访问该记录', 'forbidden');
    s.submissionId = sub.id;
    return ok({ submissionId: sub.id });
  }

  if (method === 'GET' && path === '/api/student/submission') {
    const ctx = mySubmission(req);
    return ok(submissionView(store.get(), ctx.sub));
  }

  if ((m = path.match(/^\/api\/student\/submission\/([^/]+)$/)) && method === 'GET') {
    const s = auth.studentSession(req);
    const sub = findById(store.get().submissions, m[1]);
    if (!sub || sub.studentId !== s.userId) fail(403, '无权访问该记录', 'forbidden');
    return ok(submissionView(store.get(), sub));
  }

  if (method === 'GET' && path === '/api/student/submissions') {
    const s = auth.studentSession(req);
    return ok(store.get().submissions.filter(function (x) { return x.studentId === s.userId; })
      .sort(function (a, b) { return String(b.startedAt).localeCompare(String(a.startedAt)); })
      .map(function (x) {
        const view = submissionView(store.get(), x);
        return {
          id: view.id, taskTitle: view.taskTitle, taskType: view.taskType, courseCode: view.courseCode,
          linkToken: x.linkToken,
          status: view.status, startedAt: view.startedAt, submittedAt: view.submittedAt,
          score: view.score, summary: view.feedback ? view.feedback.summary : ''
        };
      }));
  }

  if (method === 'POST' && path === '/api/student/turn') {
    const ctx = mySubmission(req);
    if (ctx.sub.status !== 'in_progress') fail(409, '本次练习已提交', 'already_submitted');
    const task = taskOf(db, ctx.sub.taskId);
    if (task.type !== 'speaking') fail(400, '当前任务不是口语任务', 'wrong_type');
    const body = await readBody(req);
    requireFields(body, ['text']);
    const text = String(body.text).trim().slice(0, 1000);
    if (!text) fail(400, '回答不能为空', 'empty_answer');
    const updated = await store.update(function (d) {
      const sub = findById(d.submissions, ctx.sub.id);
      sub.turns.push({ role: 'student', text: text, source: body.source === 'voice' ? 'voice' : 'text', ts: new Date().toISOString() });
      const studentCount = sub.turns.filter(function (t) { return t.role === 'student'; }).length;
      const next = (task.questions || [])[studentCount];
      const reply = next || '已收到你的全部回答。可以点击「提交练习」查看反馈。';
      sub.turns.push({ role: 'agent', text: String(reply), ts: new Date().toISOString() });
      return clone(sub.turns);
    });
    return ok({ turns: updated });
  }

  if (method === 'PATCH' && path === '/api/student/submission') {
    const ctx = mySubmission(req);
    if (ctx.sub.status !== 'in_progress') fail(409, '本次练习已提交', 'already_submitted');
    const body = await readBody(req);
    const task = taskOf(db, ctx.sub.taskId);
    if (body.answers !== undefined) {
      if (task.type !== 'reading') fail(400, '当前任务不是阅读任务', 'wrong_type');
      const allowed = (task.questions || []).map(function (q) { return q.id; });
      const answers = {};
      Object.keys(body.answers || {}).forEach(function (k) {
        if (allowed.indexOf(k) >= 0 && body.answers[k] != null) answers[k] = String(body.answers[k]).slice(0, 2000);
      });
      await store.update(function (d) { findById(d.submissions, ctx.sub.id).answers = answers; });
    }
    if (body.responseText !== undefined) {
      if (task.type !== 'writing') fail(400, '当前任务不是写作任务', 'wrong_type');
      const text = String(body.responseText).slice(0, 8000);
      await store.update(function (d) { findById(d.submissions, ctx.sub.id).responseText = text; });
    }
    return ok({ ok: true });
  }

  if (method === 'POST' && path === '/api/student/submission/submit') {
    const ctx = mySubmission(req);
    if (ctx.sub.status !== 'in_progress') fail(409, '本次练习已提交', 'already_submitted');
    const task = taskOf(db, ctx.sub.taskId);
    if (task.type === 'speaking' && !ctx.sub.turns.some(function (t) { return t.role === 'student'; })) fail(400, '请先完成至少一轮作答', 'empty_answer');
    if (task.type === 'reading') {
      const unanswered = (task.questions || []).some(function (q) { return !ctx.sub.answers || ctx.sub.answers[q.id] == null || String(ctx.sub.answers[q.id]).trim() === ''; });
      if (unanswered) fail(400, '请完成全部题目', 'incomplete');
    }
    if (task.type === 'writing' && String(ctx.sub.responseText || '').trim().length < 10) fail(400, '请至少写 10 个字再提交', 'too_short');

    const evaluation = await agent.evaluate(task, ctx.sub);
    const result = await store.update(function (d) {
      const sub = findById(d.submissions, ctx.sub.id);
      sub.status = 'submitted';
      sub.submittedAt = new Date().toISOString();
      sub.durationSec = Math.max(0, Math.round((Date.now() - new Date(sub.startedAt).getTime()) / 1000));
      sub.score = evaluation.score;
      sub.dimensions = evaluation.dimensions;
      sub.feedback = evaluation.feedback;
      return { score: sub.score, dimensions: clone(sub.dimensions), feedback: clone(sub.feedback), submittedAt: sub.submittedAt };
    });
    return ok(result);
  }

  fail(404, '接口不存在', 'not_found');
}

module.exports = { handleStudent };
