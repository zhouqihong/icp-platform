# 国际中文智能练习平台

面向国际中文教师与外国留学生的双端教学项目：教师端适配电脑操作，学生端适配手机操作。教师发布课程/课次与口语、阅读、写作任务，生成任务码或链接；学生用手机进入任务，与智能体互动并提交；教师查看互动记录、批注、归档与导出。两端通过服务端 API 形成完整闭环。

## 在线演示（GitHub Pages）

**https://zhouqihong.github.io/icp-platform/**

打开即可在同一页面中切换教师端和学生端，完整演示课次创建、任务发布、任务码分发、口语/阅读/写作互动、提交反馈、记录查看与归档。该演示版为纯静态页面，数据保存在当前浏览器本地，适合快速查看成果；跨设备共享数据和真实账号体系请使用下面的 Node 服务端版本。

### 手机语音识别说明

口语工作台的 🎤 按钮可直接调用手机浏览器的中文语音识别：点击开始、实时显示转写、再次点击结束，静音约 6 秒后自动结束；识别文字会填入输入框，可修改后再发送，教师端记录会标注为「语音」。

- 语音识别依赖浏览器的 Web Speech API 且要求 **HTTPS 或 localhost**。用手机通过局域网 IP（如 `http://192.168.x.x:3000`）访问本地服务时，浏览器会禁用该功能；请使用上面的 HTTPS 在线演示链接，或改用文字输入。
- 首次使用会弹出麦克风权限请求，请允许；被拒绝时页面会提示如何在浏览器设置中开启。
- 不支持语音识别的浏览器会保留文字输入方式，练习和提交不受影响。

## 一、运行

环境要求：Node.js 18 或以上（无需 npm install，项目零第三方依赖）。

从 GitHub 克隆后运行：

```bash
git clone https://github.com/zhouqihong/icp-platform.git
cd icp-platform
npm start
```

首次启动会自动生成 `server/data/db.json` 演示数据（该文件已加入 `.gitignore`，不会上传）。如需修改端口或教师密码，可复制 `.env.example` 为 `.env` 并按需调整，或在启动命令前设置环境变量。

打开：

- 教师端：<http://127.0.0.1:3000/teacher>（演示账号 `teacher` / `demo1234`）
- 学生端示例：<http://127.0.0.1:3000/s/CN101>
- 学生端首页：<http://127.0.0.1:3000/student>（输入任务码）

其他命令：

```bash
npm test     # 端到端接口冒烟测试（自动启停服务、使用临时数据文件）
npm run reset   # 恢复演示数据
npm run dev     # 修改服务端代码后自动重启
```

## 二、项目结构

```
icp-platform/
├── package.json                 启动脚本与 Node 版本要求
├── README.md                    本说明
├── server/
│   ├── index.js                 HTTP 服务、静态文件、错误响应
│   ├── router.js                API 路由分发
│   ├── api/
│   │   ├── auth.js              登录 / 退出 / 当前身份
│   │   ├── teacher.js           教师端全部接口
│   │   └── student.js           学生端全部接口
│   └── lib/
│       ├── http.js              请求体解析、错误与工具
│       ├── store.js             JSON 文件持久化（串行写入 + 原子替换）
│       ├── seed.js              演示数据与教师账号初始化
│       ├── auth.js              服务端会话与密码校验
│       └── agent.js             智能体评估：规则引擎 + 可选大模型
│   └── data/db.json             运行时数据（首次启动自动生成）
├── public/
│   ├── teacher/                 教师桌面端：index.html / style.css / app.js
│   └── student/                 学生手机端：index.html / style.css / app.js
└── scripts/
    ├── reset-data.js            重置演示数据
    └── smoke-test.js            接口冒烟测试
```

## 三、核心页面

| 端 | 页面 | 主要动作 |
|---|---|---|
| 教师 | 教学总览 | 查看课次/任务/学生/待批阅统计与最近提交 |
| 教师 | 课次管理 | 新建、编辑、删除课次，查看该课次任务 |
| 教师 | 练习任务 | 创建口语/阅读/写作任务，发布或下线，生成链接 |
| 教师 | 分享链接 | 查看任务码、复制链接、停用/启用、生成新链接 |
| 教师 | 学生管理 | 查看学生参与次数、平均分、最近活动、个人记录 |
| 教师 | 学习记录 | 按课次/学生/状态/关键词筛选，查看互动、批注、导出 CSV |
| 教师 | 记录归档 | 按课次或学生分组归档，取消归档 |
| 教师 | 系统说明 | 项目结构、数据模型、权限与配置摘要 |
| 学生 | 任务进入页 | 查看任务说明与要求，填昵称并确认用途后开始 |
| 学生 | 口语工作台 | 语音或文字与智能体多轮对话 |
| 学生 | 阅读工作台 | 阅读短文，完成选择题与简答题 |
| 学生 | 写作工作台 | 编辑作文、实时字数统计、自动保存 |
| 学生 | 反馈页 | 得分、分项维度、优点/建议、逐题解析 |
| 学生 | 我的任务 | 查看本人全部任务，继续作答或查看反馈 |

## 四、基础数据模型

数据保存在 `server/data/db.json`，首次启动自动生成。实体关系：一个 Course 下有多个 Task；Task 可生成多个 Link；学生凭 Link 进入产生 Submission。

| 实体 | 主要字段 |
|---|---|
| Teacher | id、username、displayName、passwordSalt、passwordHash、createdAt |
| Course | id、code、title、term、description、status(draft/published)、createdAt、publishedAt |
| Task | id、courseId、type(speaking/reading/writing)、title、prompt、material、requirements[]、keywords[]、questions[]、targetTurns、minChars、status、createdAt |
| Link | token(任务码)、taskId、courseId、status(active/disabled)、expiresAt、createdAt |
| Student | id、nickname、nativeLang、consent、createdAt |
| Submission | id、taskId、courseId、linkToken、studentId、status(in_progress/submitted)、startedAt、submittedAt、durationSec、turns[]、answers{}、responseText、score、dimensions{}、feedback{}、archived、teacherNote |

`questions[]`：口语任务为追问问题字符串数组；阅读任务为 `{id,type,text,options,answer,keywords,explanation}` 对象数组，学生端接口不会下发答案与解析。

## 五、权限控制

- 教师登录后，服务端会话包含 `role=teacher`；所有 `/api/teacher/*` 接口先校验角色。
- 学生通过任务码建立会话，`role=student`，并记录 `userId` 与 `submissionId`；`/api/student/*` 接口校验记录归属，学生无法读取他人数据或访问教师接口。
- 前端只负责展示，权限判断全部在服务端完成；不使用隐藏字段或前端传入的身份作为授权依据。
- 学生端只收集昵称，不收集真实姓名、联系方式与照片；进入前显示信息用途说明。

## 六、配置

通过环境变量配置（均可选）：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | 服务监听端口 |
| `TEACHER_PASSWORD` | `demo1234` | 教师初始密码；重置数据后生效 |
| `DATA_FILE` | `server/data/db.json` | 数据文件路径 |
| `LLM_API_URL` | 空 | OpenAI 兼容的 Chat Completions 地址；配置后由服务端调用大模型生成反馈 |
| `LLM_API_KEY` | 空 | 大模型密钥，仅在服务端读取，绝不下发浏览器 |
| `LLM_MODEL` | `gpt-4o-mini` | 模型名称 |

未配置大模型时，`server/lib/agent.js` 使用规则引擎生成可演示的评分与反馈；配置后优先调用大模型，调用失败自动回退规则引擎。反馈页会标注“AI 反馈”或“演示反馈”。

## 七、演示流程

1. 教师端登录 → 课次管理 → 新建课次（或直接使用示例课次 L01）。
2. 练习任务 → 新建任务，选择口语/阅读/写作，填写题干、要求与题目 → 发布。
3. 分享链接 → 选择任务生成任务码 → 复制任务码或手机链接发给学生。
4. 手机打开 `/s/任务码` → 填昵称 → 完成对话/答题/写作 → 提交 → 查看反馈。
5. 教师端 → 学习记录 → 筛选该学生或课次 → 查看互动详情、写批注 → 需要时归档或导出 CSV。

## 八、说明与边界

本项目是可直接运行的教学演示项目：数据持久化到本地 JSON 文件，适合单机演示与小规模试用。如需面向公网与真实班级使用，应替换为数据库、增加账号体系与备份策略，并按学校规定复核学生数据留存期限与监护人知情同意流程。
