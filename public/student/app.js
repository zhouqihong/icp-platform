(function(){
'use strict';
var $=function(s){return document.querySelector(s)};
function E(s,r){var root=typeof r==='string'?document.querySelector(r):(r||document);return root?root.querySelector(s):null}
function EA(s,r){var root=typeof r==='string'?document.querySelector(r):(r||document);return root?Array.prototype.slice.call(root.querySelectorAll(s)):[]}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fmt(v){if(!v)return '—';var d=new Date(v);return isNaN(d)?'—':d.toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}
function dur(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+'分'+String(s%60).padStart(2,'0')+'秒'}
function toast(msg){var t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(function(){t.classList.remove('show')},2200)}
async function api(path,opts){
  opts=opts||{};
  var res=await fetch(path,{credentials:'same-origin',headers:{'Content-Type':'application/json'},method:opts.method||'GET',body:opts.body===undefined?undefined:JSON.stringify(opts.body)});
  var data=null;try{data=await res.json()}catch(e){}
  if(!res.ok)throw new Error((data&&data.error)||('请求失败 '+res.status));
  return data;
}
function typeName(t){return {speaking:'口语对话',reading:'阅读理解',writing:'写作批改'}[t]||'练习'}
function codeFromUrl(){
  var parts=location.pathname.split('/').filter(Boolean);
  if(parts[0]==='s'&&parts[1]){try{return decodeURIComponent(parts[1]).toUpperCase()}catch(e){return parts[1].toUpperCase()}}
  var c=new URLSearchParams(location.search).get('code');return c?c.toUpperCase():'';
}
var me=null,taskInfo=null,submission=null,currentView='intro',timer=null,saveTimer=null;

function shell(title,sub,withTimer){
  if(timer){clearInterval(timer);timer=null}
  $('#app').innerHTML='<div class="app"><header class="head"><div class="top"><span class="brand">国际中文练习 · 学生端</span>'+(withTimer&&submission?'<span class="timer" id="timer">用时 0分00秒</span>':'')+'</div>'+
    '<h1>'+esc(title)+'</h1><div class="sub">'+esc(sub||'')+'</div></header><div class="wrap" id="view"></div>'+
    '<nav class="footer-nav"><button data-nav="task">当前任务</button><button data-nav="list">我的任务</button><button data-nav="exit">退出</button></nav></div>';
  if(withTimer&&submission){
    function tick(){var el=E('#timer');if(el)el.textContent='用时 '+dur(Math.max(0,(Date.now()-new Date(submission.startedAt).getTime())/1000))}
    tick();timer=setInterval(tick,1000);
  }
  EA('[data-nav]').forEach(function(b){b.onclick=function(){
    var a=b.getAttribute('data-nav');
    if(a==='task'){if(submission&&submission.status==='in_progress')renderWorkspace();else if(taskInfo)renderIntro();else location.href='/student'}
    if(a==='list')renderMyTasks();
    if(a==='exit')logout();
  }});
}
function view(html){E('#view').innerHTML=html;window.scrollTo(0,0)}
async function logout(){try{await api('/api/auth/logout',{method:'POST'})}catch(e){}me=null;submission=null;taskInfo=null;location.href='/student'}

/* ---------- 入口 ---------- */
function renderCodeEntry(){
  currentView='entry';shell('输入任务码','向老师索取 5 位任务码，例如 CN101',false);
  view('<div class="card"><h2>开始一次中文练习</h2><div class="muted">老师会给你一个任务码或链接。输入任务码即可进入对应任务，无需注册。</div>'+
    '<div class="field" style="margin-top:14px"><label>任务码</label><input id="code" placeholder="如 CN101" maxlength="12" autocapitalize="characters"></div>'+
    '<button class="btn primary" id="go">进入任务</button></div>'+
    '<div class="notice">👩‍🏫 老师请从电脑端访问 <b>/teacher</b> 创建课程并发布任务。</div>');
  E('#go').onclick=function(){var c=E('#code').value.trim().toUpperCase();if(!c)return toast('请输入任务码');location.href='/s/'+encodeURIComponent(c)};
}
function renderError(msg){
  shell('无法进入任务','请检查任务码或联系老师',false);
  view('<div class="card" style="text-align:center"><div style="font-size:34px">⚠️</div><h2 style="margin-top:8px">'+esc(msg)+'</h2><p class="muted">任务可能已下线、任务码已停用，或链接不完整。</p><button class="btn" id="back" style="margin-top:10px">返回输入任务码</button></div>');
  E('#back').onclick=function(){location.href='/student'};
}
function renderIntro(){
  currentView='intro';var t=taskInfo;
  shell(t.title,t.courseCode+' '+t.courseTitle+' · '+typeName(t.type),false);
  view('<div class="card"><div class="row" style="margin-bottom:10px"><span class="badge blue">'+esc(t.courseCode)+'</span><span class="badge teal">'+typeName(t.type)+'</span></div>'+
    '<h2>任务说明</h2><div class="muted">'+esc(t.prompt)+'</div>'+
    (t.material?'<h3>阅读材料</h3><div class="material">'+esc(t.material)+'</div>':'')+
    '<h3>任务要求</h3><ul class="muted">'+(t.requirements||[]).map(function(r){return '<li>'+esc(r)+'</li>'}).join('')+'</ul></div>'+
    '<div class="card"><h2>填写基本信息</h2>'+
    '<div class="field"><label>你的昵称 *</label><input id="nick" maxlength="16" placeholder="如 小林 / Anna" value="'+esc(me&&me.nickname?me.nickname:'')+'"><div class="hint">建议使用昵称，不需要真实姓名。</div></div>'+
    '<div class="field"><label>母语（选填）</label><input id="lang" maxlength="16" placeholder="如 日语 / English"></div>'+
    '<label class="muted" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="consent" style="width:auto;margin-top:4px" checked><span>我已知悉：作答记录仅由授课教师用于学习反馈，以昵称展示。未满 14 周岁请在监护人知晓下参加。</span></label>'+
    '<button class="btn teal" id="start" style="margin-top:14px">开始练习 →</button></div>');
  E('#start').onclick=async function(){
    var nick=E('#nick').value.trim();if(!nick)return toast('请填写昵称');
    if(!E('#consent').checked)return toast('请先确认信息用途说明');
    try{
      await api('/api/student/join',{method:'POST',body:{code:t.token,nickname:nick,nativeLang:E('#lang').value.trim(),consent:true}});
      me=await api('/api/auth/me');submission=await api('/api/student/submission');renderWorkspace();
    }catch(e){toast(e.message)}
  };
}

/* ---------- 工作台 ---------- */
function renderWorkspace(){
  currentView='workspace';var s=submission;
  if(s.status==='submitted')return renderResult(s);
  shell(s.taskTitle,s.courseCode+' · '+typeName(s.taskType),true);
  view('<div class="notice amber">✎ 任务要求：'+(s.requirements||[]).map(esc).join('　·　')+'</div>'+
    '<div id="work"></div>'+
    '<button class="btn primary" id="submit" style="margin-top:4px">提交练习</button>'+
    '<div class="muted tiny" style="text-align:center;margin-top:8px">提交后将生成反馈，不能继续修改作答</div>');
  E('#submit').onclick=async function(){
    if(!confirm('确认提交？提交后不能继续修改。'))return;
    try{var r=await api('/api/student/submission/submit',{method:'POST'});Object.assign(submission,r,{status:'submitted'});renderResult(submission)}catch(e){toast(e.message)}
  };
  if(s.taskType==='speaking')drawSpeaking();
  if(s.taskType==='reading')drawReading();
  if(s.taskType==='writing')drawWriting();
}
function bubbles(turns){return turns.map(function(t){return '<div class="bubble '+(t.role==='agent'?'agent':'me')+'"><span class="meta">'+(t.role==='agent'?'中文智能体':'我'+(t.source==='voice'?' · 语音':''))+'</span>'+esc(t.text)+'</div>'}).join('')}
function drawSpeaking(){
  var s=submission;
  E('#work').innerHTML='<div class="card"><h2>与智能体对话</h2><div class="chat" id="chat"></div><div class="composer"><button class="mic" id="mic" title="点击开始或停止语音识别">🎤</button><textarea id="say" placeholder="点击麦克风说话，或直接输入文字…"></textarea><button class="send" id="send">发送</button></div><div class="muted tiny" id="hint" style="margin-top:7px"></div></div>';
  function redraw(){var box=E('#chat');box.innerHTML=bubbles(submission.turns);box.scrollTop=box.scrollHeight}
  var voiceUsed=false;
  E('#send').onclick=async function(){
    var text=E('#say').value.trim();if(!text)return toast('请先输入或说出回答');
    try{var r=await api('/api/student/turn',{method:'POST',body:{text:text,source:voiceUsed?'voice':'text'}});submission.turns=r.turns;E('#say').value='';voiceUsed=false;redraw()}catch(e){toast(e.message)}
  };

  /* 手机语音识别：点击开始，实时转写，再次点击结束；静音 6 秒自动结束。
     Web Speech API 需要 HTTPS 或 localhost，非安全上下文时给出明确提示并可继续文字作答。 */
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  var rec=null,listening=false,silenceTimer=null,hadError=false;
  function hint(t){var el=E('#hint');if(el)el.textContent=t}
  function setMic(on){var m=E('#mic');if(!m)return;m.classList.toggle('rec',on);m.textContent=on?'⏹':'🎤'}
  function defaultHint(){
    if(!SR)return '当前浏览器不支持语音识别，请直接输入文字作答。';
    if(!window.isSecureContext)return '手机使用语音识别需要 HTTPS 页面；请改用在线演示链接，或直接输入文字。';
    return '点击麦克风开始说话，再次点击结束；也可以直接输入文字。';
  }
  hint(defaultHint());
  function stop(){if(rec){try{rec.stop()}catch(e){}}}
  function start(){
    if(!SR)return toast('浏览器不支持语音识别，请输入文字');
    if(!window.isSecureContext)return toast('请在 HTTPS 页面使用语音识别');
    hadError=false;rec=new SR();
    rec.lang='zh-CN';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
    var finalText='';
    rec.onstart=function(){listening=true;setMic(true);hint('正在聆听…请说中文，说完点击 ⏹ 结束')};
    rec.onresult=function(e){
      var interim='';
      for(var i=e.resultIndex;i<e.results.length;i++){
        var item=e.results[i];
        if(item.isFinal)finalText+=item[0].transcript;else interim+=item[0].transcript;
      }
      hint(interim?'识别中：'+interim:'正在聆听…');
      clearTimeout(silenceTimer);
      silenceTimer=setTimeout(function(){if(listening)stop()},6000);
    };
    rec.onerror=function(e){
      hadError=true;
      var msg={'not-allowed':'麦克风权限被拒绝，请在浏览器设置中允许麦克风','service-not-allowed':'语音服务不可用，请检查浏览器设置','no-speech':'没有识别到语音，请再说一次','network':'网络异常，语音识别失败，请改用文字输入','aborted':'已停止识别'};
      hint(msg[e.error]||('语音识别失败（'+e.error+'），请改用文字输入'));
      listening=false;setMic(false);
    };
    rec.onend=function(){
      listening=false;setMic(false);clearTimeout(silenceTimer);
      if(finalText&&!hadError){
        var inp=E('#say');inp.value=inp.value?inp.value+' '+finalText:finalText;voiceUsed=true;
        hint('已识别：'+finalText+'　可修改后发送');
      }else if(!hadError)hint(defaultHint());
    };
    try{rec.start()}catch(e){listening=false;setMic(false);hint('麦克风启动失败，请改用文字输入')}
  }
  E('#mic').onclick=function(){if(listening)stop();else start()};
  redraw();
}
function drawReading(){
  var s=submission,html='<div class="card"><h2>阅读材料</h2><div class="material">'+esc(s.material||'')+'</div></div><div class="card"><h2>回答问题</h2>';
  (s.questions||[]).forEach(function(q,i){
    html+='<div class="qitem"><div class="qt">'+(i+1)+'. '+esc(q.text)+'</div>';
    if(q.type==='choice')(q.options||[]).forEach(function(op,j){html+='<label class="opt"><input type="radio" name="'+esc(q.id)+'" value="'+j+'" '+(String(s.answers[q.id])===String(j)?'checked':'')+'><span>'+esc(op)+'</span></label>'});
    else html+='<textarea data-q="'+esc(q.id)+'" placeholder="用自己的话回答">'+esc(s.answers[q.id]||'')+'</textarea>';
    html+='</div>';
  });
  html+='</div>';E('#work').innerHTML=html;
  function persist(){api('/api/student/submission',{method:'PATCH',body:{answers:submission.answers}}).catch(function(e){toast('保存失败：'+e.message)})}
  EA('input[type=radio]','#work').forEach(function(el){el.onchange=function(){submission.answers[el.name]=el.value;persist()}});
  EA('textarea[data-q]','#work').forEach(function(el){el.oninput=function(){submission.answers[el.getAttribute('data-q')]=el.value;clearTimeout(saveTimer);saveTimer=setTimeout(persist,500)}});
}
function drawWriting(){
  var s=submission;
  E('#work').innerHTML='<div class="card"><h2>我的作文</h2><textarea id="essay" style="min-height:300px" placeholder="在这里写短文…">'+esc(s.responseText||'')+'</textarea><div class="count" id="count"></div></div>';
  var inp=E('#essay');
  function upd(){var n=inp.value.replace(/\s/g,'').length;E('#count').textContent=n+' 字'+(taskInfo&&taskInfo.minChars?' / 要求 '+taskInfo.minChars+' 字':'')}
  inp.oninput=function(){submission.responseText=inp.value;upd();clearTimeout(saveTimer);saveTimer=setTimeout(function(){api('/api/student/submission',{method:'PATCH',body:{responseText:submission.responseText}}).catch(function(e){toast('保存失败：'+e.message)})},500)};
  upd();
}

/* ---------- 反馈 ---------- */
function renderResult(s){
  currentView='result';var f=s.feedback||{},dims=s.dimensions||{};
  shell('练习反馈',s.courseCode+' · '+s.taskTitle+' · '+fmt(s.submittedAt),false);
  view('<div class="card"><div class="row" style="justify-content:space-between"><div><div class="muted tiny">本次得分</div><div class="score">'+(s.score==null?'—':s.score)+'</div></div><span class="badge '+(f.source==='ai'?'green':'amber')+'">'+(f.source==='ai'?'AI 反馈':'演示反馈')+'</span></div>'+
    '<p class="muted">'+esc(f.summary||'已完成，感谢你的参与！')+'</p>'+
    Object.keys(dims).map(function(k){return '<div class="dim"><div class="row"><span>'+esc(k)+'</span><b>'+dims[k]+'</b></div><div class="bar"><i style="width:'+dims[k]+'%"></i></div></div>'}).join('')+'</div>'+
    '<div class="card"><h3>做得好的地方</h3><ul class="muted">'+(f.strengths||[]).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>'+
    '<h3>下一步建议</h3><ul class="muted">'+(f.suggestions||[]).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>'+
    (f.details?'<div class="card"><h2>逐题解析</h2>'+f.details.map(function(x){return '<div class="qitem"><span class="badge '+(x.ok?'green':'amber')+'">'+(x.ok?'答对':'再看一看')+'</span> '+esc(x.q)+'<div class="muted tiny" style="margin-top:4px">'+esc(x.text)+'</div></div>'}).join('')+'</div>':'')+
    '<button class="btn" id="list-btn">查看我的任务</button>');
  E('#list-btn').onclick=renderMyTasks;
}

/* ---------- 我的任务 ---------- */
async function renderMyTasks(){
  currentView='list';shell('我的任务','查看任务、进度与反馈',false);
  view('<div class="card"><h2>练习记录</h2><div class="muted">点击记录可继续作答或查看反馈。</div><div id="tasks" style="margin-top:12px">加载中…</div></div>');
  try{
    var list=await api('/api/student/submissions');
    E('#tasks').innerHTML=list.length?list.map(function(x){return '<button class="task-item" data-id="'+x.id+'"><div class="t">'+esc(x.taskTitle)+'</div><div class="m">'+esc(x.courseCode)+' · '+typeName(x.taskType)+' · '+fmt(x.submittedAt||x.startedAt)+'</div><div style="margin-top:6px"><span class="badge '+(x.status==='submitted'?'green':'amber')+'">'+(x.status==='submitted'?'已提交 '+x.score+' 分':'进行中')+'</span></div></button>'}).join(''):'<div class="muted">还没有练习记录。</div>';
    EA('[data-id]','#tasks').forEach(function(b){b.onclick=async function(){
      try{await api('/api/student/switch',{method:'POST',body:{submissionId:b.getAttribute('data-id')}});var me2=await api('/api/auth/me');me=me2;submission=await api('/api/student/submission');taskInfo={title:submission.taskTitle,courseCode:submission.courseCode,courseTitle:submission.courseTitle,type:submission.taskType,requirements:submission.requirements,token:submission.linkToken||codeFromUrl(),minChars:submission.minChars||0,targetTurns:submission.targetTurns||3};renderWorkspace()}catch(e){toast(e.message)}
    }});
  }catch(e){E('#tasks').innerHTML='<div class="muted">加载失败：'+esc(e.message)+'</div>'}
}

/* ---------- 启动 ---------- */
(async function(){
  try{me=await api('/api/auth/me')}catch(e){me=null}
  var code=codeFromUrl();
  if(code){
    try{
      var info=await api('/api/student/task?code='+encodeURIComponent(code));
      taskInfo=info.task;
      if(info.existing&&me&&me.role==='student'){
        var s=await api('/api/student/submission');
        if(s.taskId===taskInfo.id){submission=s;renderWorkspace();return}
      }
      renderIntro();
    }catch(e){renderError(e.message)}
  }else if(me&&me.role==='student'){renderMyTasks()}
  else renderCodeEntry();
})();
})();
