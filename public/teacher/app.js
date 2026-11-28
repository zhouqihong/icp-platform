(function(){
'use strict';

var $=function(s,r){return (r||document).querySelector(s)};
function E(s,r){var root=typeof r==='string'?document.querySelector(r):(r||document);return root?root.querySelector(s):null}
function EA(s,r){var root=typeof r==='string'?document.querySelector(r):(r||document);return root?Array.prototype.slice.call(root.querySelectorAll(s)):[]}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fmt(v){if(!v)return '—';var d=new Date(v);return isNaN(d)?'—':d.toLocaleString('zh-CN',{hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}
function dur(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+'分'+String(s%60).padStart(2,'0')+'秒'}
function lines(v){return String(v||'').split(/\r?\n/).map(function(s){return s.trim()}).filter(Boolean)}
function splitBy(v){return String(v||'').split('|').map(function(s){return s.trim()}).filter(Boolean)}
function toast(msg){var t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(function(){t.classList.remove('show')},2400)}
async function api(path,opts){
  opts=opts||{};
  var res=await fetch(path,{credentials:'same-origin',headers:{'Content-Type':'application/json'},method:opts.method||'GET',body:opts.body===undefined?undefined:JSON.stringify(opts.body)});
  var data=null;try{data=await res.json()}catch(e){}
  if(!res.ok)throw new Error((data&&data.error)||('请求失败 '+res.status));
  return data;
}
function typeName(t){return {speaking:'口语对话',reading:'阅读理解',writing:'写作批改'}[t]||t||'—'}
function typeBadge(t){var m={speaking:'teal',reading:'blue',writing:'amber'};return '<span class="badge '+(m[t]||'')+'">'+typeName(t)+'</span>'}
function statusBadge(s){var m={draft:['','草稿'],published:['green','已发布'],active:['green','生效中'],disabled:['','已停用'],in_progress:['amber','进行中'],submitted:['green','已提交']};var x=m[s]||['',s];return '<span class="badge '+x[0]+'">'+x[1]+'</span>'}
function opts(list,selected,fn){return list.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===selected?' selected':'')+'>'+esc(fn(x))+'</option>'}).join('')}

var me=null,view='overview',NAV=[
 ['overview','教学总览','▦'],['courses','课次管理','▤'],['tasks','练习任务','✎'],['links','分享链接','🔗'],
 ['students','学生管理','👥'],['records','学习记录','◷'],['archive','记录归档','▣'],['spec','系统说明','ⓘ']
];
var TITLES={overview:'教学总览',courses:'课次管理',tasks:'练习任务',links:'分享链接',students:'学生管理',records:'学习记录',archive:'记录归档',spec:'系统说明'};
function route(){var h=decodeURIComponent(location.hash.replace(/^#\/?/,''));return TITLES[h]?h:'overview'}
window.addEventListener('hashchange',function(){view=route();load()});

function renderLogin(){
  $('#app').innerHTML='<div class="login-wrap"><div class="card login-card"><div class="login-head"><div class="brand-mark" style="margin:0 auto 12px">中</div><h1>教师工作台</h1><p>国际中文智能练习平台 · 电脑端管理</p></div>'+
    '<div class="field"><label>教师账号</label><input id="login-user" value="teacher" autocomplete="username"></div>'+
    '<div class="field"><label>密码</label><input id="login-pass" type="password" value="demo1234" autocomplete="current-password"></div>'+
    '<button class="btn primary" id="login-btn" style="width:100%;padding:11px">登录教师端</button>'+
    '<div class="notice" style="margin:20px 0 0"><span>ⓘ</span><div>演示账号：teacher / demo1234。可通过环境变量 TEACHER_PASSWORD 修改密码。</div></div>'+
    '<div class="center-note" style="text-align:center;color:var(--muted);font-size:12px;margin-top:14px"><a href="/student">前往学生端 →</a></div></div></div>';
  $('#login-btn').onclick=async function(){
    try{
      me=await api('/api/auth/teacher/login',{method:'POST',body:{username:E('#login-user').value.trim(),password:E('#login-pass').value}});
      view=route();load();
    }catch(e){toast(e.message)}
  };
  E('#login-pass').addEventListener('keydown',function(e){if(e.key==='Enter')$('#login-btn').click()});
}
function shell(){
  var nav=NAV.map(function(n){return '<a class="nav-item '+(n[0]===view?'active':'')+'" href="#/'+n[0]+'"><span>'+n[2]+'</span>'+n[1]+'</a>'}).join('');
  $('#app').innerHTML='<div class="app"><aside class="sidebar"><div class="brand"><div class="brand-mark">中</div><div class="brand-text"><strong>国际中文练习平台</strong><small>教师工作台</small></div></div>'+
    '<div class="nav"><div class="nav-group">教学管理</div>'+nav+'</div>'+
    '<div class="side-foot"><div>'+esc(me.name)+'</div><div style="margin-top:4px"><a href="#" id="logout">退出登录</a></div></div></aside>'+
    '<div class="main"><div class="topbar"><div><h1>'+TITLES[view]+'</h1><div class="crumb">教师端 / '+TITLES[view]+'</div></div><div class="small muted">服务端已连接 · 数据持久化</div></div><div class="content" id="content"><div class="empty">加载中…</div></div></div></div>';
  E('#logout').onclick=async function(e){e.preventDefault();await api('/api/auth/logout',{method:'POST'});me=null;renderLogin()};
}
async function load(){
  if(!me)return;
  shell();
  try{await VIEWS[view]()}catch(e){E('#content').innerHTML='<div class="card pad"><b>加载失败：</b>'+esc(e.message)+'</div>'}
}
function setContent(html){E('#content').innerHTML=html}

var VIEWS={};

/* ---------------- 总览 ---------------- */
VIEWS.overview=async function(){
  var d=await api('/api/teacher/overview');
  var s=d.stats;
  setContent('<div class="notice blue"><span>📌</span><div><b>三步完成一次练习课：</b>①「课次管理」创建课次 → ②「练习任务」创建并发布口语/阅读/写作任务 → ③「分享链接」复制任务码或链接发给学生。提交后记录自动进入「学习记录」。</div></div>'+
    '<div class="grid g4">'+
    card('课次数',s.courses,'已发布 '+s.publishedCourses+' 次')+card('练习任务',s.tasks,'已发布 '+s.publishedTasks+' 项')+
    card('学生人数',s.students,'以昵称记录')+card('待查看提交',s.pending,'累计 '+s.submitted+' 份')+'</div>'+
    '<div class="section-title"><h2>最近提交</h2><a class="small" href="#/records">查看全部 →</a></div>'+
    '<div class="card" style="overflow:hidden">'+(d.recent.length?'<table><thead><tr><th>学生</th><th>课次</th><th>任务</th><th>提交时间</th><th>用时</th><th>分数</th><th></th></tr></thead><tbody>'+d.recent.map(function(r){return '<tr><td>'+esc(r.studentName)+'</td><td>'+esc(r.courseCode)+'</td><td>'+typeBadge(r.taskType)+' '+esc(r.taskTitle)+'</td><td class="small muted">'+fmt(r.submittedAt)+'</td><td class="small">'+dur(r.durationSec)+'</td><td><b>'+(r.score==null?'—':r.score)+'</b></td><td><button class="btn sm" data-detail="'+r.id+'">查看</button></td></tr>'}).join('')+'</tbody></table>':'<div class="empty">暂无提交记录</div>')+'</div>');
  EA('[data-detail]').forEach(function(b){b.onclick=function(){recordDetail(b.getAttribute('data-detail'))}});
};
function card(label,value,foot){return '<div class="card stat"><div class="label">'+esc(label)+'</div><div class="value">'+value+'</div><div class="foot">'+esc(foot)+'</div></div>'}

/* ---------------- 课次管理 ---------------- */
VIEWS.courses=async function(){
  var list=await api('/api/teacher/courses');
  setContent('<div class="toolbar"><div class="section-title" style="margin:0"><h2>按课次组织练习内容</h2></div><span style="flex:1"></span><button class="btn primary" id="new-course">＋ 新建课次</button></div>'+
    '<div class="grid g3">'+list.slice().reverse().map(function(c){return '<div class="card pad"><div class="row" style="justify-content:space-between"><span class="badge blue">'+esc(c.code)+'</span>'+statusBadge(c.status)+'</div>'+
      '<h3 style="margin:12px 0 5px;font-size:15px">'+esc(c.title)+'</h3><div class="small muted">'+esc(c.term||'')+' · '+esc(c.description||'暂无说明')+'</div>'+
      '<div class="small muted" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">练习任务 '+c.taskCount+' 项 · 已提交 '+c.submissionCount+' 份</div>'+
      '<div class="row" style="margin-top:10px"><button class="btn sm" data-edit="'+c.id+'">编辑</button><button class="btn sm" data-tasks="'+c.id+'">查看任务</button><button class="btn sm danger" data-del="'+c.id+'">删除</button></div></div>'}).join('')+'</div>');
  E('#new-course').onclick=function(){courseForm()};
  EA('[data-edit]').forEach(function(b){b.onclick=function(){courseForm(b.getAttribute('data-edit'))}});
  EA('[data-tasks]').forEach(function(b){b.onclick=function(){location.hash='#/tasks';setTimeout(function(){if(E('#filter-course')){E('#filter-course').value=b.getAttribute('data-tasks');E('#filter-course').dispatchEvent(new Event('change'))}},80)}});
  EA('[data-del]').forEach(function(b){b.onclick=function(){var id=b.getAttribute('data-del');confirmModal('删除课次','该课次下的任务、链接与记录会一并删除，无法恢复。',async function(){await api('/api/teacher/courses/'+id,{method:'DELETE'});toast('已删除');load()})}});
};
function courseForm(id){
  openModal({title:id?'编辑课次':'新建课次',body:
    '<div class="grid g2"><div class="field"><label>课次编号 *</label><input data-f="code" placeholder="如 L04"></div><div class="field"><label>学期 / 班级</label><input data-f="term" placeholder="如 2026 秋季"></div></div>'+
    '<div class="field"><label>课次名称 *</label><input data-f="title" placeholder="如 第四课：在学校的一天"></div>'+
    '<div class="field"><label>教学目标说明</label><textarea data-f="description"></textarea></div>'+
    '<div class="field"><label>状态</label><select data-f="status"><option value="published">已发布</option><option value="draft">草稿</option></select></div>',
    onOpen:async function(){if(!id)return;var c=(await api('/api/teacher/courses')).find(function(x){return x.id===id});['code','title','term','description','status'].forEach(function(k){E('[data-f="'+k+'"]','#modal-body').value=c[k]||''})},
    onSave:async function(){
      var b={};EA('[data-f]','#modal-body').forEach(function(el){b[el.getAttribute('data-f')]=el.value.trim()});
      if(!b.code||!b.title){toast('请填写编号和名称');return false}
      await api(id?'/api/teacher/courses/'+id:'/api/teacher/courses',{method:id?'PATCH':'POST',body:b});toast('已保存');load();
    }});
}
function confirmModal(title,text,onConfirm){openModal({title:title,body:'<p>'+esc(text)+'</p>',saveText:'确认删除',onSave:async function(){await onConfirm()}})}

/* ---------------- 练习任务 ---------------- */
VIEWS.tasks=async function(){
  var courses=await api('/api/teacher/courses'),tasks=await api('/api/teacher/tasks');
  setContent('<div class="toolbar"><select id="filter-course"><option value="">全部课次</option>'+opts(courses,'',function(c){return c.code+' '+c.title})+'</select>'+
    '<select id="filter-type"><option value="">全部类型</option><option value="speaking">口语对话</option><option value="reading">阅读理解</option><option value="writing">写作批改</option></select>'+
    '<span style="flex:1"></span><button class="btn primary" id="new-task">＋ 新建任务</button></div>'+
    '<div class="card" style="overflow:hidden"><div id="task-list"></div></div>');
  function draw(){
    var c=E('#filter-course').value,t=E('#filter-type').value;
    var list=tasks.filter(function(x){return (!c||x.courseId===c)&&(!t||x.type===t)});
    E('#task-list').innerHTML=list.length?'<table><thead><tr><th>任务</th><th>课次</th><th>类型</th><th>状态</th><th>链接</th><th>提交</th><th style="text-align:right">操作</th></tr></thead><tbody>'+list.map(function(x){return '<tr><td><b>'+esc(x.title)+'</b><div class="tiny muted" style="max-width:300px;white-space:normal">'+esc(x.prompt)+'</div></td><td>'+esc(x.courseCode)+'</td><td>'+typeBadge(x.type)+'</td><td>'+statusBadge(x.status)+'</td><td>'+x.linkCount+'</td><td>'+x.submissionCount+'</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-edit="'+x.id+'">编辑</button> <button class="btn sm" data-pub="'+x.id+'">'+(x.status==='published'?'下线':'发布')+'</button> <button class="btn sm" data-link="'+x.id+'">链接</button> <button class="btn sm danger" data-del="'+x.id+'">删</button></td></tr>'}).join('')+'</tbody></table>':'<div class="empty">暂无任务</div>';
    EA('[data-edit]','#task-list').forEach(function(b){b.onclick=function(){taskForm(b.getAttribute('data-edit'),courses)}});
    EA('[data-pub]','#task-list').forEach(function(b){b.onclick=async function(){await api('/api/teacher/tasks/'+b.getAttribute('data-pub')+'/publish',{method:'POST'});toast('状态已切换');load()}});
    EA('[data-link]','#task-list').forEach(function(b){b.onclick=function(){linkPanel(b.getAttribute('data-link'))}});
    EA('[data-del]','#task-list').forEach(function(b){b.onclick=function(){confirmModal('删除任务','该任务的链接与记录会一并删除，无法恢复。',async function(){await api('/api/teacher/tasks/'+b.getAttribute('data-del'),{method:'DELETE'});toast('已删除');load()})}});
  }
  E('#filter-course').onchange=draw;E('#filter-type').onchange=draw;E('#new-task').onclick=function(){taskForm(null,courses)};draw();
};
function qRowHtml(q){return '<div class="qrow"><div class="row"><select data-q="type"><option value="choice"'+(q.type!=='short'?' selected':'')+'>选择题</option><option value="short"'+(q.type==='short'?' selected':'')+'>简答题</option></select><input data-q="text" value="'+esc(q.text||'')+'" placeholder="题干" style="flex:2"><button type="button" class="btn sm danger" data-act="del">删除</button></div>'+
  '<div class="row" style="margin-top:8px"><input data-q="options" value="'+esc((q.options||[]).join('|'))+'" placeholder="选项 A|B|C"><input data-q="answer" value="'+esc(q.answer||'')+'" placeholder="正确序号 0/1/2"><input data-q="keywords" value="'+esc((q.keywords||[]).join('|'))+'" placeholder="得分关键词 A|B"></div>'+
  '<div class="row" style="margin-top:8px"><input data-q="explanation" value="'+esc(q.explanation||'')+'" placeholder="解析 / 反馈说明" style="flex:1"><input data-q="id" class="hide" value="'+esc(q.id||'')+'"></div></div>'}
function taskForm(id,courses){
  openModal({title:id?'编辑任务':'新建任务',saveText:'保存任务',body:
    '<div class="grid g2"><div class="field"><label>所属课次 *</label><select data-f="courseId">'+opts(courses,'',function(c){return c.code+' '+c.title})+'</select></div>'+
    '<div class="field"><label>任务类型 *</label><select data-f="type" id="task-type"><option value="speaking">口语对话</option><option value="reading">阅读理解</option><option value="writing">写作批改</option></select></div></div>'+
    '<div class="field"><label>任务名称 *</label><input data-f="title" placeholder="如 口语：自我介绍"></div>'+
    '<div class="field"><label>任务说明 / 题干 *</label><textarea data-f="prompt"></textarea></div>'+
    '<div class="field" data-sec="reading"><label>阅读材料</label><textarea data-f="material" style="min-height:120px"></textarea></div>'+
    '<div class="field"><label>任务要求（每行一条）</label><textarea data-f="requirements"></textarea></div>'+
    '<div class="field" data-sec="speaking"><label>智能体追问问题（每行一个）</label><textarea data-f="questionsText"></textarea></div>'+
    '<div class="hide" data-sec="reading" style="margin-bottom:14px"><label class="small" style="font-weight:600">阅读理解题</label><div id="qbuilder"></div><button type="button" class="btn sm" id="add-q">＋ 添加题目</button></div>'+
    '<div class="grid g2"><div class="field" data-sec="speaking"><label>目标互动轮次</label><input data-f="targetTurns" type="number" min="1" max="12" value="3"></div>'+
    '<div class="field" data-sec="writing"><label>最低字数</label><input data-f="minChars" type="number" min="0" value="120"></div></div>'+
    '<div class="field"><label>评分关键词（用 | 分隔）</label><input data-f="keywordsText" placeholder="我叫|来自|专业"></div>'+
    '<div class="field"><label>状态</label><select data-f="status"><option value="published">已发布</option><option value="draft">草稿</option></select></div>',
    onOpen:async function(){
      var t=null;if(id)t=(await api('/api/teacher/tasks')).find(function(x){return x.id===id});
      if(t){var map={courseId:t.courseId,type:t.type,title:t.title,prompt:t.prompt,material:t.material,requirements:lines(t.requirements).join('\n'),questionsText:t.type==='speaking'?lines(t.questions).join('\n'):'',keywordsText:(t.keywords||[]).join('|'),targetTurns:t.targetTurns,minChars:t.minChars,status:t.status};
        Object.keys(map).forEach(function(k){var el=E('[data-f="'+k+'"]','#modal-body');if(el)el.value=map[k]||''});
        if(t.type==='reading')E('#qbuilder').innerHTML=t.questions.map(qRowHtml).join('');
      }
      function toggle(){var ty=E('#task-type').value;EA('[data-sec]','#modal-body').forEach(function(el){el.classList.toggle('hide',el.getAttribute('data-sec')!==ty)})}
      E('#task-type').onchange=toggle;toggle();
      E('#add-q').onclick=function(){E('#qbuilder').insertAdjacentHTML('beforeend',qRowHtml({id:'',type:'choice',text:'',options:[],answer:'0',keywords:[],explanation:''}))};
      E('#qbuilder').onclick=function(e){if(e.target&&e.target.getAttribute('data-act')==='del')e.target.closest('.qrow').remove()};
    },
    onSave:async function(){
      var v={};EA('[data-f]','#modal-body').forEach(function(el){v[el.getAttribute('data-f')]=el.value.trim()});
      var questions=[];
      if(v.type==='speaking')questions=lines(v.questionsText);
      if(v.type==='reading')questions=EA('.qrow','#qbuilder').map(function(row,idx){var g=function(k){var el=E('[data-q="'+k+'"]',row);return el?el.value.trim():''};return {id:g('id')||('q'+(idx+1)),type:g('type')||'choice',text:g('text')||('第'+(idx+1)+'题'),options:splitBy(g('options')),answer:g('answer'),keywords:splitBy(g('keywords')),explanation:g('explanation')}});
      var body={courseId:v.courseId,type:v.type,title:v.title,prompt:v.prompt,material:v.material,requirements:lines(v.requirements),keywords:splitBy(v.keywordsText),questions:questions,targetTurns:Number(v.targetTurns)||3,minChars:Number(v.minChars)||0,status:v.status};
      await api(id?'/api/teacher/tasks/'+id:'/api/teacher/tasks',{method:id?'PATCH':'POST',body:body});toast('已保存');load();
    }});
}

/* ---------------- 分享链接 ---------------- */
function shareUrl(token){return location.origin+'/s/'+encodeURIComponent(token)}
VIEWS.links=async function(){
  var links=await api('/api/teacher/links'),tasks=await api('/api/teacher/tasks');
  setContent('<div class="notice"><span>🔗</span><div><b>分发方式：</b>复制完整链接发给学生手机，或只发任务码让学生在学生端输入。停用链接后学生将无法进入，已有记录保留。</div></div>'+
    '<div class="card" style="overflow:hidden"><table><thead><tr><th>任务码</th><th>任务</th><th>课次</th><th>状态</th><th>链接</th><th style="text-align:right">操作</th></tr></thead><tbody>'+links.map(function(l){return '<tr><td><b style="font-family:ui-monospace,monospace">'+esc(l.token)+'</b></td><td>'+esc(l.taskTitle)+' '+typeBadge(l.taskType)+'</td><td>'+esc(l.courseCode)+'</td><td>'+statusBadge(l.status)+'</td><td class="small muted">'+esc(shareUrl(l.token)).slice(0,46)+'…</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-copy="'+l.token+'">复制</button> <button class="btn sm" data-open="'+l.token+'">预览</button> <button class="btn sm" data-toggle="'+l.token+'">'+(l.status==='active'?'停用':'启用')+'</button></td></tr>'}).join('')+'</tbody></table></div>'+
    '<div class="section-title"><h2>为任务生成新链接</h2></div><div class="card pad"><div class="row"><select id="link-task" style="max-width:420px"><option value="">选择任务</option>'+tasks.map(function(t){return '<option value="'+t.id+'">'+esc(t.courseCode+' · '+t.title)+'</option>'}).join('')+'</select><button class="btn primary" id="gen-link">生成任务码与链接</button></div></div>');
  EA('[data-copy]').forEach(function(b){b.onclick=function(){copy(shareUrl(b.getAttribute('data-copy')))}});
  EA('[data-open]').forEach(function(b){b.onclick=function(){window.open(shareUrl(b.getAttribute('data-open')),'_blank')}});
  EA('[data-toggle]').forEach(function(b){b.onclick=async function(){var tok=b.getAttribute('data-toggle'),l=links.find(function(x){return x.token===tok});await api('/api/teacher/links/'+tok,{method:'PATCH',body:{status:l.status==='active'?'disabled':'active'}});toast('状态已更新');load()}});
  E('#gen-link').onclick=async function(){var tid=E('#link-task').value;if(!tid)return toast('请先选择任务');await linkPanel(tid)};
};
function copy(text){if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(text).then(function(){toast('已复制')},function(){fallback()})}else fallback();function fallback(){var ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');toast('已复制')}catch(e){toast('复制失败，请手动复制')}document.body.removeChild(ta)}}
async function linkPanel(taskId){
  var link=await api('/api/teacher/links',{method:'POST',body:{taskId:taskId}});
  openModal({title:'链接已生成',body:'<p class="small muted">把链接或任务码发给学生，手机打开即可作答。</p><div class="link-box"><input id="share-link" readonly value="'+esc(shareUrl(link.token))+'"><button class="btn sm" id="cp-link">复制</button></div><p class="small" style="margin:14px 0 4px"><b>任务码：</b></p><div class="link-box"><input id="share-code" readonly value="'+esc(link.token)+'"><button class="btn sm" id="cp-code">复制</button></div>',saveText:'完成',onOpen:function(){E('#cp-link').onclick=function(){copy(shareUrl(link.token))};E('#cp-code').onclick=function(){copy(link.token)}}});
}

/* ---------------- 学生管理 ---------------- */
VIEWS.students=async function(){
  var list=await api('/api/teacher/students');
  setContent('<div class="notice blue"><span>🔒</span><div>学生以昵称自助进入，不收集真实姓名与联系方式。删除学生会同时删除其作答记录，请谨慎操作。</div></div>'+
    '<div class="card" style="overflow:hidden">'+(list.length?'<table><thead><tr><th>昵称</th><th>母语</th><th>参与任务</th><th>已提交</th><th>平均分</th><th>最近活动</th><th style="text-align:right">操作</th></tr></thead><tbody>'+list.map(function(s){return '<tr><td><b>'+esc(s.nickname)+'</b></td><td>'+esc(s.nativeLang||'—')+'</td><td>'+s.taskCount+'</td><td>'+s.submittedCount+'</td><td>'+(s.avgScore==null?'—':s.avgScore)+'</td><td class="small muted">'+fmt(s.lastActive)+'</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-detail="'+s.id+'">查看记录</button> <button class="btn sm danger" data-del="'+s.id+'">删除</button></td></tr>'}).join('')+'</tbody></table>':'<div class="empty">暂无学生，学生通过任务链接进入后会自动出现</div>')+'</div>');
  EA('[data-detail]').forEach(function(b){b.onclick=function(){studentDetail(b.getAttribute('data-detail'))}});
  EA('[data-del]').forEach(function(b){b.onclick=function(){confirmModal('删除学生','将同时删除该学生的全部作答记录，无法恢复。',async function(){await api('/api/teacher/students/'+b.getAttribute('data-del'),{method:'DELETE'});toast('已删除');load()})}});
};
async function studentDetail(id){
  var d=await api('/api/teacher/students/'+id);
  openModal({title:'学生：'+d.student.nickname,body:'<div class="small muted" style="margin-bottom:14px">母语：'+esc(d.student.nativeLang||'未填写')+' · 加入时间：'+fmt(d.student.createdAt)+'</div>'+
    (d.submissions.length?'<table><thead><tr><th>任务</th><th>状态</th><th>提交时间</th><th>分数</th><th></th></tr></thead><tbody>'+d.submissions.map(function(s){return '<tr><td>'+esc(s.taskTitle)+'</td><td>'+statusBadge(s.status)+'</td><td class="small">'+fmt(s.submittedAt)+'</td><td>'+(s.score==null?'—':s.score)+'</td><td><button class="btn sm" data-rec="'+s.id+'">详情</button></td></tr>'}).join('')+'</tbody></table>':'<div class="empty">暂无作答记录</div>'),saveText:'关闭',onOpen:function(){EA('[data-rec]','#modal-body').forEach(function(b){b.onclick=function(){closeModal();recordDetail(b.getAttribute('data-rec'))}})}});
}

/* ---------------- 学习记录 / 归档 ---------------- */
function recordTableHTML(list){return list.length?'<table><thead><tr><th>学生</th><th>课次</th><th>任务类型</th><th>提交时间</th><th>用时</th><th>分数</th><th>状态</th><th style="text-align:right">操作</th></tr></thead><tbody>'+list.map(function(r){return '<tr><td><b>'+esc(r.studentName)+'</b></td><td>'+esc(r.courseCode)+'</td><td>'+typeBadge(r.taskType)+'</td><td class="small muted">'+(r.submittedAt?fmt(r.submittedAt):'未提交')+'</td><td class="small">'+dur(r.durationSec)+'</td><td>'+(r.score==null?'—':'<b>'+r.score+'</b>')+'</td><td>'+statusBadge(r.status)+'</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-detail="'+r.id+'">查看互动</button> <button class="btn sm" data-arch="'+r.id+'" data-val="'+(!r.archived)+'">'+(r.archived?'取消归档':'归档')+'</button></td></tr>'}).join('')+'</tbody></table>':'<div class="empty">没有符合条件的记录</div>'}
function bindRecordRows(){EA('[data-detail]').forEach(function(b){b.onclick=function(){recordDetail(b.getAttribute('data-detail'))}});EA('[data-arch]').forEach(function(b){b.onclick=async function(){await api('/api/teacher/records/'+b.getAttribute('data-arch'),{method:'PATCH',body:{archived:b.getAttribute('data-val')==='true'}});toast('已更新');load()}})}
VIEWS.records=async function(){
  var courses=await api('/api/teacher/courses'),students=await api('/api/teacher/students');
  setContent('<div class="toolbar"><select id="f-course"><option value="">全部课次</option>'+opts(courses,'',function(c){return c.code+' '+c.title})+'</select>'+
    '<select id="f-student"><option value="">全部学生</option>'+opts(students,'',function(s){return s.nickname})+'</select>'+
    '<select id="f-status"><option value="submitted">已提交</option><option value="in_progress">进行中</option><option value="">全部</option></select>'+
    '<input id="f-q" placeholder="搜索任务 / 学生"><span style="flex:1"></span><button class="btn" id="export">导出 CSV</button></div>'+
    '<div class="card" style="overflow:hidden"><div id="record-list"><div class="empty">加载中…</div></div></div>');
  async function draw(){var qs=new URLSearchParams({courseId:E('#f-course').value,studentId:E('#f-student').value,status:E('#f-status').value,q:E('#f-q').value.trim(),archived:'0'});var list=await api('/api/teacher/records?'+qs);E('#record-list').innerHTML=recordTableHTML(list);bindRecordRows()}
  ['#f-course','#f-student','#f-status','#f-q'].forEach(function(s){E(s).addEventListener(s==='#f-q'?'input':'change',draw)});
  E('#export').onclick=function(){var qs=new URLSearchParams({courseId:E('#f-course').value,studentId:E('#f-student').value});location.href='/api/teacher/export.csv?'+qs};await draw();
};
VIEWS.archive=async function(){
  var list=await api('/api/teacher/records?archived=1');var mode='course';
  setContent('<div class="notice"><span>▣</span><div>归档记录不出现在日常列表，可随时取消归档。支持按课次或按学生分组查看。</div></div><div class="tabs"><button class="tab active" data-mode="course">按课次归档</button><button class="tab" data-mode="student">按学生归档</button></div><div id="archive-body"></div>');
  function draw(){EA('.tab').forEach(function(b){b.classList.toggle('active',b.getAttribute('data-mode')===mode)});var groups={};list.forEach(function(r){var k=mode==='course'?(r.courseCode+' '+r.courseTitle):r.studentName;(groups[k]=groups[k]||[]).push(r)});var keys=Object.keys(groups);E('#archive-body').innerHTML=keys.length?keys.map(function(k){return '<div class="card" style="margin-bottom:14px;overflow:hidden"><div class="pad" style="background:var(--surface-2);font-weight:600">'+esc(k)+' <span class="badge">'+groups[k].length+' 条</span></div>'+recordTableHTML(groups[k])+'</div>'}).join(''):'<div class="card empty">暂无归档记录</div>';bindRecordRows()}
  EA('.tab').forEach(function(b){b.onclick=function(){mode=b.getAttribute('data-mode');draw()}});draw();
};
async function recordDetail(id){
  var d=await api('/api/teacher/records/'+id);
  var body='<div class="row small" style="margin-bottom:14px"><span class="badge blue">'+esc(d.courseCode)+'</span>'+typeBadge(d.taskType)+statusBadge(d.status)+'<span class="muted">'+esc(d.studentName)+' · 开始 '+fmt(d.startedAt)+' · 提交 '+fmt(d.submittedAt)+' · '+dur(d.durationSec)+'</span></div>'+
    '<div class="card pad" style="background:var(--surface-2)"><b>'+esc(d.taskTitle)+'</b><div class="small muted">'+esc(d.requirements.join(' · '))+'</div></div>';
  if(d.taskType==='speaking')body+='<div class="section-title"><h2>对话记录</h2></div><div class="chat">'+d.turns.map(function(t){return '<div class="bubble '+(t.role==='agent'?'agent':'me')+'"><span class="meta">'+(t.role==='agent'?'智能体':esc(d.studentName)+(t.source==='voice'?' · 语音':''))+'</span>'+esc(t.text)+'</div>'}).join('')+'</div>';
  else if(d.taskType==='reading')body+='<div class="section-title"><h2>作答明细</h2></div>'+d.questions.map(function(q,i){var ans=d.answers[q.id];return '<div class="qitem"><div class="qt">'+(i+1)+'. '+esc(q.text)+'</div><div class="small">学生答案：<b>'+esc(ans==null?'未作答':(q.type==='choice'?(q.options[parseInt(ans,10)]||ans):ans))+'</b></div><div class="small muted">解析：'+esc(q.explanation||'—')+'</div></div>'}).join('');
  else body+='<div class="section-title"><h2>提交文本</h2></div><div class="material">'+esc(d.responseText||'未提交')+'</div>';
  if(d.feedback)body+='<div class="section-title"><h2>智能体反馈</h2><span class="badge '+(d.feedback.source==='ai'?'green':'amber')+'">'+(d.feedback.source==='ai'?'AI 生成':'演示反馈')+'</span></div><div class="card pad"><div class="row"><div class="score">'+d.score+'</div><div class="small">'+esc(d.feedback.summary)+'</div></div><div style="margin-top:14px">'+Object.keys(d.dimensions||{}).map(function(k){return '<div class="dim"><div class="name">'+esc(k)+'</div><div class="bar"><i style="width:'+d.dimensions[k]+'%"></i></div><div class="num">'+d.dimensions[k]+'</div></div>'}).join('')+'</div></div>';
  body+='<div class="section-title"><h2>教师批注</h2></div><div class="field"><textarea id="note" placeholder="给学生写一句评语（仅教师可见）">'+esc(d.teacherNote||'')+'</textarea></div>';
  openModal({title:'互动记录详情',body:body,saveText:'保存批注',onSave:async function(){await api('/api/teacher/records/'+id,{method:'PATCH',body:{teacherNote:E('#note').value.trim()}});toast('已保存');load()}});
}

/* ---------------- 系统说明 ---------------- */
VIEWS.spec=function(){
  setContent('<div class="card pad spec"><h3>项目结构</h3><p>icp-platform/ 下包含 server/（HTTP 服务、API、规则与可选大模型引擎、JSON 数据文件）、public/teacher/（教师桌面端）、public/student/（学生手机端）、scripts/（数据重置与冒烟测试）。启动：<code>npm start</code>。</p>'+
  '<h3>核心页面</h3><table class="spec-table"><thead><tr><th>端</th><th>页面</th><th>用途</th></tr></thead><tbody>'+
  NAV.map(function(n){return '<tr><td>教师</td><td>'+n[1]+'</td><td>'+({overview:'关键指标与最近提交',courses:'按课次组织课程',tasks:'创建/发布口语、阅读、写作任务',links:'任务码与分享链接分发',students:'学生列表、参与情况与记录',records:'筛选、查看互动、批注、导出',archive:'按课次或学生归档',spec:'本说明'}[n[0]])+'</td></tr>'}).join('')+
  '<tr><td>学生</td><td>任务进入 / 三类工作台 / 我的任务</td><td>手机端查看任务、提交作业、接收反馈</td></tr></tbody></table>'+
  '<h3>基础数据模型</h3><p>Course（课次）、Task（任务）、Link（任务码）、Student（学生）、Submission（作答记录）。Submission 包含 turns（口语对话）、answers（阅读作答）、responseText（写作文本）、score / dimensions / feedback（反馈）、teacherNote 与 archived。</p>'+
  '<h3>权限</h3><p>教师登录后通过服务端会话访问全部数据；学生通过任务码建立会话，只能读取与提交本人记录。所有接口在服务端校验身份与记录归属，前端不做权限判断。</p>'+
  '<h3>配置</h3><p>PORT（默认 3000）、TEACHER_PASSWORD（默认 demo1234）、DATA_FILE（数据文件路径）、LLM_API_URL / LLM_API_KEY / LLM_MODEL（可选，配置后由服务端调用兼容接口生成反馈，失败自动回退规则引擎）。</p></div>');
};

/* ---------------- 弹窗 ---------------- */
var modalSave=null;
function openModal(o){
  E('#modal-title').textContent=o.title||'';
  E('#modal-body').innerHTML=o.body||'';
  var foot=E('#modal-foot');foot.innerHTML='';
  if(o.saveText!==null){var b=document.createElement('button');b.className='btn primary';b.textContent=o.saveText||'保存';b.onclick=async function(){try{if(!modalSave||await modalSave()!==false)closeModal()}catch(e){toast(e.message)}};foot.appendChild(b)}
  modalSave=o.onSave||null;E('#modal-mask').classList.add('show');if(o.onOpen)o.onOpen();
}
function closeModal(){E('#modal-mask').classList.remove('show');modalSave=null}
E('#modal-close').onclick=closeModal;
E('#modal-mask').addEventListener('click',function(e){if(e.target===this)closeModal()});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeModal()});

boot();
async function boot(){try{me=await api('/api/auth/me');if(me.role!=='teacher'){renderLogin();return}view=route();load()}catch(e){renderLogin()}}
})();
