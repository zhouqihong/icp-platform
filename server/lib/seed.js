'use strict';

const crypto = require('node:crypto');

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function makeTeacher() {
  const salt = crypto.randomBytes(16).toString('hex');
  const password = process.env.TEACHER_PASSWORD || 'demo1234';
  return {
    id: 'teacher_demo',
    username: 'teacher',
    displayName: '王老师',
    passwordSalt: salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString()
  };
}

function createSeed() {
  const now = new Date().toISOString();
  const courses = [
    { id: 'course_1', code: 'L01', title: '第一课：问候与自我介绍', term: '2026 秋季', description: '掌握基本问候语，能完成简短自我介绍。', status: 'published', createdAt: now, publishedAt: now },
    { id: 'course_2', code: 'L02', title: '第二课：我的校园生活', term: '2026 秋季', description: '围绕校园场景扩展词汇与表达。', status: 'published', createdAt: now, publishedAt: now },
    { id: 'course_3', code: 'L03', title: '第三课：难忘的旅行', term: '2026 秋季', description: '待补充练习材料。', status: 'draft', createdAt: now, publishedAt: null }
  ];
  const tasks = [
    {
      id: 'task_s1', courseId: 'course_1', type: 'speaking', title: '口语：一分钟自我介绍',
      prompt: '请用中文介绍自己的姓名、国籍、专业，并说说你为什么学习中文。智能体会继续追问，请尽量完整作答。',
      material: '', requirements: ['说出姓名和来自哪个国家', '介绍自己的专业或工作', '至少回答 3 轮追问'],
      keywords: ['我叫', '来自', '学习中文'], questions: ['你叫什么名字？来自哪个国家？', '你现在做什么工作或学习什么专业？', '你为什么学习中文？'],
      targetTurns: 3, minChars: 0, status: 'published', createdAt: now
    },
    {
      id: 'task_r1', courseId: 'course_1', type: 'reading', title: '阅读：小明的上午',
      prompt: '阅读短文，然后回答问题。可以先看题再读，也可以先读全文。',
      material: '小明是中山大学的学生。他每天早上七点起床，八点去教室上课。上午他有两节课，一节是汉语课，一节是历史课。下课以后，他常常和朋友一起去图书馆看书。他认为图书馆很安静，是学习的好地方。中午十二点，他和朋友在学校食堂吃饭。',
      requirements: ['通读短文一遍', '选择题只能选一个答案', '简答题请用自己的话回答'],
      keywords: [], questions: [
        { id: 'q1', type: 'choice', text: '小明上午有几节课？', options: ['一节', '两节', '三节'], answer: '1', explanation: '短文中说“上午他有两节课”。' },
        { id: 'q2', type: 'choice', text: '小明下课后常去哪里？', options: ['操场', '图书馆', '电影院'], answer: '1', explanation: '“下课以后，他常常和朋友一起去图书馆看书”。' },
        { id: 'q3', type: 'short', text: '请用你自己的话说说：小明为什么喜欢图书馆？', options: [], answer: '', keywords: ['安静', '学习'], explanation: '答题要点：图书馆安静，适合学习。' }
      ], targetTurns: 0, minChars: 0, status: 'published', createdAt: now
    },
    {
      id: 'task_w1', courseId: 'course_2', type: 'writing', title: '写作：我的校园的一天',
      prompt: '请写一篇短文，介绍你在校园里的一天。可以从早上起床写起，说说你去了哪里、做了什么、喜欢什么地方。',
      material: '', requirements: ['不少于 120 个汉字', '写出至少 3 个地点或活动', '分段写，结构清楚'],
      keywords: ['校园', '早上', '教室', '朋友'], targetTurns: 0, minChars: 120, questions: [],
      status: 'published', createdAt: now
    },
    {
      id: 'task_s2', courseId: 'course_2', type: 'speaking', title: '口语：介绍你的校园',
      prompt: '请向同学介绍你的校园：学校在哪里，你最喜欢哪里，为什么？',
      material: '', requirements: ['说出学校的位置', '介绍一个喜欢的地点', '说明原因'],
      keywords: ['学校', '喜欢', '因为'], questions: ['你的学校在哪里？', '你最喜欢学校的什么地方？', '为什么喜欢这里？'],
      targetTurns: 3, minChars: 0, status: 'published', createdAt: now
    }
  ];
  const links = [
    { token: 'CN101', taskId: 'task_s1', courseId: 'course_1', status: 'active', expiresAt: null, createdAt: now },
    { token: 'CN102', taskId: 'task_r1', courseId: 'course_1', status: 'active', expiresAt: null, createdAt: now },
    { token: 'CN103', taskId: 'task_w1', courseId: 'course_2', status: 'active', expiresAt: null, createdAt: now },
    { token: 'CN104', taskId: 'task_s2', courseId: 'course_2', status: 'disabled', expiresAt: null, createdAt: now }
  ];
  const students = [
    { id: 'student_1', nickname: '小林', nativeLang: '日语', consent: true, createdAt: now },
    { id: 'student_2', nickname: '安娜', nativeLang: '俄语', consent: true, createdAt: now },
    { id: 'student_3', nickname: '玛丽', nativeLang: '法语', consent: true, createdAt: now }
  ];
  function sample(id, taskId, courseId, token, studentId, score, archived) {
    const task = tasks.find(function (t) { return t.id === taskId; });
    let turns = [], answers = {}, responseText = '';
    if (task.type === 'speaking') {
      turns = [
        { role: 'agent', text: task.questions[0], ts: now },
        { role: 'student', text: '我叫小林，来自日本，我学习经济学。', source: 'voice', ts: now },
        { role: 'agent', text: task.questions[1], ts: now },
        { role: 'student', text: '我喜欢我的专业，也喜欢和同学聊天。', source: 'voice', ts: now },
        { role: 'agent', text: task.questions[2], ts: now },
        { role: 'student', text: '因为我想了解中国文化，所以我要好好学中文。', source: 'voice', ts: now }
      ];
    } else if (task.type === 'reading') {
      answers = { q1: '1', q2: '1', q3: '因为图书馆很安静，可以专心学习。' };
    } else {
      responseText = '早上我七点起床，然后去教室上课。上午我有汉语课，老师很耐心。中午我和朋友一起去食堂吃饭，我们聊了很多有意思的事情。下午我去图书馆看书，那里很安静。我很喜欢我的校园，因为这里有很多友好的老师和同学。';
    }
    return {
      id: id, taskId: taskId, courseId: courseId, linkToken: token, studentId: studentId,
      status: 'submitted', startedAt: now, submittedAt: now, durationSec: score * 6,
      turns: turns, answers: answers, responseText: responseText, score: score,
      dimensions: { '任务完成': score, '内容丰富': Math.min(100, score + 4), '表达流畅': Math.max(60, score - 3), '互动回应': score },
      feedback: { summary: '整体完成较好，能够围绕任务要求作答。以下为演示反馈。', strengths: ['内容切题，覆盖了主要任务点'], suggestions: ['可以适当补充具体细节，让表达更生动'] },
      archived: !!archived, teacherNote: ''
    };
  }
  return {
    version: 1,
    teachers: [makeTeacher()],
    courses: courses,
    tasks: tasks,
    links: links,
    students: students,
    submissions: [
      sample('submission_1', 'task_s1', 'course_1', 'CN101', 'student_1', 86, false),
      sample('submission_2', 'task_r1', 'course_1', 'CN102', 'student_2', 78, false),
      sample('submission_3', 'task_w1', 'course_2', 'CN103', 'student_3', 82, false),
      sample('submission_4', 'task_s2', 'course_2', 'CN104', 'student_1', 91, true)
    ]
  };
}

module.exports = { createSeed, hashPassword };
