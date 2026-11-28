'use strict';

/* 智能体评估引擎。
   默认使用服务端规则引擎，反馈中标注“演示反馈”。
   若配置 LLM_API_URL 与 LLM_API_KEY，则优先调用 OpenAI 兼容接口，失败自动回退规则引擎。
   模型密钥只在此处由服务端读取，不会下发到浏览器。 */

function clamp(n) { return Math.max(0, Math.min(100, Math.round(n))); }

function evaluateSpeaking(task, sub) {
  const texts = (sub.turns || []).filter(function (t) { return t.role === 'student'; }).map(function (t) { return t.text || ''; });
  const joined = texts.join('');
  const chars = joined.replace(/\s/g, '').length;
  const keywords = task.keywords || [];
  const hits = keywords.filter(function (k) { return joined.indexOf(k) >= 0; });
  const coverage = keywords.length ? hits.length / keywords.length : 0.7;
  const lenScore = Math.min(1, chars / Math.max(45, (task.targetTurns || 3) * 28));
  const unique = new Set(joined.split('')).size / Math.max(1, chars);
  const dimensions = {
    '任务完成': clamp(coverage * 60 + lenScore * 40),
    '内容丰富': clamp(Math.min(100, chars / 1.4)),
    '表达流畅': clamp(Math.min(100, 58 + unique * 85)),
    '互动回应': clamp(Math.min(100, texts.length / Math.max(1, task.targetTurns || 3) * 100))
  };
  const score = clamp(Object.values(dimensions).reduce(function (a, b) { return a + b; }, 0) / 4);
  return {
    score: score,
    dimensions: dimensions,
    feedback: {
      summary: '你完成了 ' + texts.length + ' 轮口语互动，共约 ' + chars + ' 字。以下为系统自动生成的演示反馈。',
      strengths: ['能够围绕任务主题持续作答' + (hits.length ? '，并用到了「' + hits.join('、') + '」等表达' : '')],
      suggestions: [
        coverage < 0.6 ? '建议更明确地回应任务要求：' + keywords.filter(function (k) { return hits.indexOf(k) < 0; }).join('、') : '下一轮可以补充具体例子，让回答更有细节',
        texts.length < (task.targetTurns || 3) ? '建议完成全部追问轮次，以获得更完整的口语记录' : '可以注意语句之间的连接，例如使用“因为”“所以”“另外”'
      ]
    }
  };
}

function evaluateReading(task, sub) {
  const questions = task.questions || [];
  let right = 0;
  const details = [];
  questions.forEach(function (q, i) {
    let correct = false;
    const answer = sub.answers && sub.answers[q.id];
    if (q.type === 'choice') {
      correct = String(answer == null ? '' : answer) === String(q.answer);
    } else {
      const text = String(answer || '');
      const hits = (q.keywords || []).filter(function (k) { return text.indexOf(k) >= 0; });
      correct = text.replace(/\s/g, '').length >= 8 && (!q.keywords || !q.keywords.length || hits.length >= Math.ceil(q.keywords.length / 2));
    }
    if (correct) right++;
    details.push({ q: '第 ' + (i + 1) + ' 题', ok: correct, text: q.explanation || '请回到原文寻找依据。' });
  });
  const score = clamp(right / Math.max(1, questions.length) * 100);
  return {
    score: score,
    dimensions: { '理解准确': score, '文本依据': clamp(score + 6), '回答完整': clamp(score + 10) },
    feedback: {
      summary: '共 ' + questions.length + ' 题，答对 ' + right + ' 题。以下为逐题解析。',
      strengths: right > 0 ? ['能够定位短文中的关键信息'] : ['已完成全部题目，可以继续练习'],
      suggestions: [right < questions.length ? '错题请回到原文画出对应句子，再对照解析理解' : '可以尝试用自己的话复述短文，巩固理解'],
      details: details
    }
  };
}

function evaluateWriting(task, sub) {
  const text = String(sub.responseText || '');
  const chars = text.replace(/\s/g, '').length;
  const paras = text.split(/\n+/).filter(function (p) { return p.trim(); }).length;
  const keywords = task.keywords || [];
  const hits = keywords.filter(function (k) { return text.indexOf(k) >= 0; });
  const sentences = (text.match(/[。！？!?；;]/g) || []).length;
  const dimensions = {
    '内容切题': clamp(keywords.length ? hits.length / keywords.length * 100 : 80),
    '篇幅达标': clamp(chars / Math.max(1, task.minChars || 100) * 100),
    '结构清晰': clamp(paras * 38),
    '语言准确': clamp(Math.max(55, Math.min(100, 88 - (chars / Math.max(1, sentences) - 18) * 2)))
  };
  const score = clamp(Object.values(dimensions).reduce(function (a, b) { return a + b; }, 0) / 4);
  return {
    score: score,
    dimensions: dimensions,
    feedback: {
      summary: '本文共 ' + chars + ' 字，' + paras + ' 个自然段。以下为系统自动生成的批改意见。',
      strengths: [chars >= task.minChars ? '篇幅达到任务要求' : '内容围绕题目展开' + (hits.length ? '，使用了「' + hits.join('、') + '」等词语' : '')],
      suggestions: [
        chars < (task.minChars || 0) ? '字数不足，建议补充具体地点、活动和感受' : '可以加入更多连接词，如“先、然后、最后、因为”',
        paras < 2 ? '建议分成 2—3 段，让结构更清楚' : '注意个别句子的标点使用'
      ]
    }
  };
}

function ruleEvaluate(task, sub) {
  if (task.type === 'speaking') return evaluateSpeaking(task, sub);
  if (task.type === 'reading') return evaluateReading(task, sub);
  return evaluateWriting(task, sub);
}

function validResult(r) {
  if (!r || typeof r.score !== 'number' || r.score < 0 || r.score > 100) return false;
  if (!r.dimensions || typeof r.dimensions !== 'object') return false;
  if (!r.feedback || typeof r.feedback.summary !== 'string') return false;
  return true;
}

async function llmEvaluate(task, sub) {
  const url = process.env.LLM_API_URL;
  if (!url || !process.env.LLM_API_KEY) return null;
  const payload = {
    taskType: task.type, title: task.title, prompt: task.prompt,
    requirements: task.requirements || [], keywords: task.keywords || [],
    studentAnswer: task.type === 'speaking' ? (sub.turns || []).filter(function (t) { return t.role === 'student'; }).map(function (t) { return t.text; })
      : task.type === 'reading' ? sub.answers : sub.responseText
  };
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + process.env.LLM_API_KEY
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: '你是国际中文教师助手。请依据任务要求评价学生作答，只输出 JSON：{"score":0-100,"dimensions":{"维度名":0-100},"feedback":{"summary":"总体评价","strengths":["优点"],"suggestions":["建议"]}}。面向学生使用中文，语气鼓励且具体。' },
        { role: 'user', content: JSON.stringify(payload) }
      ]
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('LLM HTTP ' + response.status);
  const result = await response.json();
  const content = result && result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content;
  const parsed = typeof content === 'string' ? JSON.parse(content) : content;
  if (!validResult(parsed)) throw new Error('LLM 返回结构不符合约定');
  parsed.feedback.source = 'ai';
  return parsed;
}

async function evaluate(task, sub) {
  try {
    const ai = await llmEvaluate(task, sub);
    if (ai) return ai;
  } catch (e) {
    console.warn('[agent] 大模型不可用，已回退规则引擎：' + e.message);
  }
  const result = ruleEvaluate(task, sub);
  result.feedback.source = 'demo';
  return result;
}

module.exports = { evaluate, ruleEvaluate };
