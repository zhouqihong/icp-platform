'use strict';

const store = require('../lib/store');
const auth = require('../lib/auth');
const { ok, fail, readBody, requireFields, queryOf, uid } = require('../lib/http');

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function findById(list, id) { return list.find(function (x) { return x.id === id; }); }
function courseOf(db, id) { return findById(db.courses, id); }
function taskOf(db, id) { return findById(db.tasks, id); }
function studentOf(db, id) { return findById(db.students, id); }
function submissionOf(db, id) { return findById(db.submissions, id); }

function recordView(db, sub) {
  const task = taskOf(db, sub.taskId) || {};
  const course = courseOf(db, sub.courseId) || {};
  return {
    id: sub.id, taskId: sub.taskId, courseId: sub.courseId,
    studentId: sub.studentId, studentName: (studentOf(db, sub.studentId) || {}).nickname || '未知学生',
    courseCode: course.code || '', courseTitle: course.title || '',
    taskTitle: task.title || '', taskType: task.type || '',
    status: sub.status, startedAt: sub.startedAt, submittedAt: sub.submittedAt,
    durationSec: sub.durationSec, score: sub.score, archived: !!sub.archived,
    teacherNote: sub.teacherNote || ''
  };
}

function recordDetail(db, sub) {
  const view = recordView(db, sub);
  const task = taskOf(db, sub.taskId) || {};
  return Object.assign(view, {
    turns: sub.turns || [], answers: sub.answers || {}, responseText: sub.responseText || '',
    dimensions: sub.dimensions || null, feedback: sub.feedback || null,
    requirements: task.requirements || [], material: task.material || '', questions: task.questions || []
  });
}

function normalizeTask(body, db) {
  requireFields(body, ['courseId', 'type', 'title', 'prompt']);
  if (!courseOf(db, body.courseId)) fail(400, '所属课次不存在', 'bad_course');
  if (['speaking', 'reading', 'writing'].indexOf(body.type) < 0) fail(400, '任务类型无效', 'bad_type');
  const questions = body.type === 'reading'
    ? (Array.isArray(body.questions) ? body.questions : []).filter(function (q) { return q && String(q.text || '').trim(); }).map(function (q, i) {
        return {
          id: q.id || 'q' + (i + 1), type: q.type === 'short' ? 'short' : 'choice',
          text: String(q.text).trim(), options: Array.isArray(q.options) ? q.options.map(String) : [],
          answer: String(q.answer || ''), keywords: Array.isArray(q.keywords) ? q.keywords.map(String) : [],
          explanation: String(q.explanation || '')
        };
      })
    : (Array.isArray(body.questions) ? body.questions : []).map(String).filter(Boolean);
  if (body.type === 'reading') {
    if (!String(body.material || '').trim()) fail(400, '阅读理解任务需要填写阅读材料', 'missing_material');
    if (!questions.length) fail(400, '请至少添加一道阅读题', 'missing_questions');
  }
  return {
    courseId: body.courseId, type: body.type,
    title: String(body.title).trim(), prompt: String(body.prompt).trim(),
    material: body.type === 'reading' ? String(body.material || '') : '',
    requirements: Array.isArray(body.requirements) ? body.requirements.map(String).filter(Boolean) : [],
    keywords: Array.isArray(body.keywords) ? body.keywords.map(String).filter(Boolean) : [],
    questions: questions,
    targetTurns: Math.max(1, Math.min(12, Number(body.targetTurns) || 3)),
    minChars: Math.max(0, Number(body.minChars) || 0),
    status: body.status === 'draft' ? 'draft' : 'published'
  };
}

function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

async function handleTeacher(method, path, req, res, url) {
  auth.teacherSession(req);
  const query = queryOf(url);
  const db = store.get();
  let m;

  if (method === 'GET' && path === '/api/teacher/overview') {
    const submitted = db.submissions.filter(function (s) { return s.status === 'submitted'; });
    const recent = submitted.slice().sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); }).slice(0, 5);
    return ok({
      stats: {
        courses: db.courses.length, publishedCourses: db.courses.filter(function (c) { return c.status === 'published'; }).length,
        tasks: db.tasks.length, publishedTasks: db.tasks.filter(function (t) { return t.status === 'published'; }).length,
        students: db.students.length, submitted: submitted.length,
        pending: submitted.filter(function (s) { return !s.teacherNote && !s.archived; }).length
      },
      recent: recent.map(function (s) { return recordView(db, s); })
    });
  }

  if (path === '/api/teacher/courses' && method === 'GET') {
    return ok(db.courses.map(function (c) {
      return Object.assign(clone(c), {
        taskCount: db.tasks.filter(function (t) { return t.courseId === c.id; }).length,
        submissionCount: db.submissions.filter(function (s) { return s.courseId === c.id && s.status === 'submitted'; }).length
      });
    }));
  }

  if (path === '/api/teacher/courses' && method === 'POST') {
    const body = await readBody(req);
    requireFields(body, ['code', 'title']);
    const course = {
      id: uid('course'), code: String(body.code).trim(), title: String(body.title).trim(),
      term: String(body.term || ''), description: String(body.description || ''),
      status: body.status === 'draft' ? 'draft' : 'published', createdAt: new Date().toISOString(),
      publishedAt: body.status === 'draft' ? null : new Date().toISOString()
    };
    await store.update(function (d) { d.courses.unshift(course); });
    return ok(course, 201);
  }

  if ((m = path.match(/^\/api\/teacher\/courses\/([^/]+)$/))) {
    const id = m[1];
    if (!courseOf(db, id)) fail(404, '课次不存在', 'not_found');
    if (method === 'PATCH') {
      const body = await readBody(req);
      return store.update(function (d) {
        const c = courseOf(d, id);
        ['code', 'title', 'term', 'description', 'status'].forEach(function (k) {
          if (body[k] !== undefined) c[k] = String(body[k]).trim();
        });
        if (c.status === 'published' && !c.publishedAt) c.publishedAt = new Date().toISOString();
        return clone(c);
      });
    }
    if (method === 'DELETE') {
      return store.update(function (d) {
        const taskIds = d.tasks.filter(function (t) { return t.courseId === id; }).map(function (t) { return t.id; });
        d.courses = d.courses.filter(function (c) { return c.id !== id; });
        d.tasks = d.tasks.filter(function (t) { return t.courseId !== id; });
        d.links = d.links.filter(function (l) { return taskIds.indexOf(l.taskId) < 0; });
        d.submissions = d.submissions.filter(function (s) { return taskIds.indexOf(s.taskId) < 0; });
        return { ok: true };
      });
    }
  }

  if (path === '/api/teacher/tasks' && method === 'GET') {
    return ok(db.tasks.map(function (t) {
      const course = courseOf(db, t.courseId) || {};
      return Object.assign(clone(t), {
        courseCode: course.code || '', courseTitle: course.title || '',
        linkCount: db.links.filter(function (l) { return l.taskId === t.id; }).length,
        submissionCount: db.submissions.filter(function (s) { return s.taskId === t.id; }).length
      });
    }));
  }

  if (path === '/api/teacher/tasks' && method === 'POST') {
    const body = await readBody(req);
    const data = normalizeTask(body, db);
    const task = Object.assign({ id: uid('task'), createdAt: new Date().toISOString() }, data);
    await store.update(function (d) { d.tasks.unshift(task); });
    return ok(task, 201);
  }

  if ((m = path.match(/^\/api\/teacher\/tasks\/([^/]+)$/))) {
    const id = m[1];
    if (!taskOf(db, id)) fail(404, '任务不存在', 'not_found');
    if (method === 'PATCH') {
      const body = await readBody(req);
      const data = normalizeTask(Object.assign({}, taskOf(db, id), body), db);
      return store.update(function (d) {
        const t = taskOf(d, id);
        Object.assign(t, data);
        return clone(t);
      });
    }
    if (method === 'DELETE') {
      return store.update(function (d) {
        d.tasks = d.tasks.filter(function (t) { return t.id !== id; });
        d.links = d.links.filter(function (l) { return l.taskId !== id; });
        d.submissions = d.submissions.filter(function (s) { return s.taskId !== id; });
        return { ok: true };
      });
    }
  }

  if ((m = path.match(/^\/api\/teacher\/tasks\/([^/]+)\/publish$/)) && method === 'POST') {
    const task = taskOf(db, m[1]);
    if (!task) fail(404, '任务不存在', 'not_found');
    return store.update(function (d) {
      const t = taskOf(d, m[1]);
      t.status = t.status === 'published' ? 'draft' : 'published';
      return clone(t);
    });
  }

  if (path === '/api/teacher/links' && method === 'GET') {
    return ok(db.links.map(function (l) {
      const task = taskOf(db, l.taskId) || {};
      const course = courseOf(db, l.courseId) || {};
      return Object.assign(clone(l), { taskTitle: task.title || '', taskType: task.type || '', courseCode: course.code || '' });
    }));
  }

  if (path === '/api/teacher/links' && method === 'POST') {
    const body = await readBody(req);
    requireFields(body, ['taskId']);
    const task = taskOf(db, body.taskId);
    if (!task) fail(400, '任务不存在', 'bad_task');
    let token = 'CN' + String(Math.floor(100 + Math.random() * 900));
    while (db.links.some(function (l) { return l.token === token; })) {
      token = 'CN' + String(Math.floor(100 + Math.random() * 900));
    }
    const link = { token: token, taskId: task.id, courseId: task.courseId, status: 'active', expiresAt: null, createdAt: new Date().toISOString() };
    await store.update(function (d) { d.links.push(link); });
    return ok(link, 201);
  }

  if ((m = path.match(/^\/api\/teacher\/links\/([^/]+)$/)) && method === 'PATCH') {
    const body = await readBody(req);
    const link = db.links.find(function (l) { return l.token === m[1]; });
    if (!link) fail(404, '链接不存在', 'not_found');
    return store.update(function (d) {
      const l = d.links.find(function (x) { return x.token === m[1]; });
      l.status = body.status === 'disabled' ? 'disabled' : 'active';
      return clone(l);
    });
  }

  if (path === '/api/teacher/students' && method === 'GET') {
    return ok(db.students.map(function (s) {
      const list = db.submissions.filter(function (x) { return x.studentId === s.id; });
      const scored = list.filter(function (x) { return x.score != null; });
      return {
        id: s.id, nickname: s.nickname, nativeLang: s.nativeLang || '', consent: !!s.consent, createdAt: s.createdAt,
        taskCount: list.length,
        submittedCount: list.filter(function (x) { return x.status === 'submitted'; }).length,
        avgScore: scored.length ? Math.round(scored.reduce(function (a, b) { return a + b.score; }, 0) / scored.length) : null,
        lastActive: list.length ? list.map(function (x) { return x.startedAt; }).sort().pop() : null
      };
    }));
  }

  if ((m = path.match(/^\/api\/teacher\/students\/([^/]+)$/))) {
    const id = m[1];
    const student = studentOf(db, id);
    if (!student) fail(404, '学生不存在', 'not_found');
    if (method === 'GET') {
      return ok({
        student: clone(student),
        submissions: db.submissions.filter(function (s) { return s.studentId === id; }).map(function (s) { return recordView(db, s); })
      });
    }
    if (method === 'DELETE') {
      return store.update(function (d) {
        d.students = d.students.filter(function (s) { return s.id !== id; });
        d.submissions = d.submissions.filter(function (s) { return s.studentId !== id; });
        return { ok: true };
      });
    }
  }

  if (path === '/api/teacher/records' && method === 'GET') {
    const list = db.submissions.filter(function (s) {
      const r = recordView(db, s);
      return (!query.courseId || s.courseId === query.courseId)
        && (!query.studentId || s.studentId === query.studentId)
        && (!query.status || s.status === query.status)
        && (query.archived === '1' ? !!s.archived : !s.archived)
        && (!query.q || (r.taskTitle + r.studentName + r.courseCode).toLowerCase().indexOf(query.q.toLowerCase()) >= 0);
    }).sort(function (a, b) { return String(b.submittedAt || b.startedAt).localeCompare(String(a.submittedAt || a.startedAt)); });
    return ok(list.map(function (s) { return recordView(db, s); }));
  }

  if (path === '/api/teacher/export.csv' && method === 'GET') {
    const list = db.submissions.filter(function (s) {
      return (!query.courseId || s.courseId === query.courseId) && (!query.studentId || s.studentId === query.studentId);
    });
    const rows = [['学生', '课次', '任务', '类型', '状态', '开始时间', '提交时间', '用时秒', '分数', '归档', '教师批注']];
    list.forEach(function (s) {
      const r = recordView(db, s);
      rows.push([r.studentName, r.courseCode, r.taskTitle, r.taskType, r.status, r.startedAt, r.submittedAt, r.durationSec, r.score, r.archived ? '是' : '否', s.teacherNote || '']);
    });
    const csv = '\uFEFF' + rows.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
    return ok(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="submissions.csv"' });
  }

  if ((m = path.match(/^\/api\/teacher\/records\/([^/]+)$/))) {
    const id = m[1];
    const sub = submissionOf(db, id);
    if (!sub) fail(404, '记录不存在', 'not_found');
    if (method === 'GET') return ok(recordDetail(db, sub));
    if (method === 'PATCH') {
      const body = await readBody(req);
      return store.update(function (d) {
        const s = submissionOf(d, id);
        if (body.teacherNote !== undefined) s.teacherNote = String(body.teacherNote).trim();
        if (body.archived !== undefined) s.archived = !!body.archived;
        return recordView(d, s);
      });
    }
  }

  fail(404, '接口不存在', 'not_found');
}

module.exports = { handleTeacher, recordView, recordDetail };
