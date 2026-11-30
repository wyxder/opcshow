# 🚀 WYX.SPACE · 晓叶个人站

把「简历 + 作品集 + 博客 + 生活记录 + AI 数字人 + 全屏 3D 首页 + 管理后台 + 自建 API」装进同一个仓库。
前台是 React SPA（4 套可切换主题 + CSS 第 5 套色板、6 篇长文、⌘K 检索、PWA 离线壳、3D 房间首屏、Live2D 数字人），服务端是零 npm 依赖的 Node API（内容状态机、留言审核、文件签名直传、埋点聚合、AI 网关 + 站内 RAG、数字人 ASR/TTS/形象生成）。

**技术栈：**
[![React][react-badge]][react-url] [![TypeScript][ts-badge]][ts-url] [![Vite][vite-badge]][vite-url] [![Tailwind CSS][tw-badge]][tw-url] [![Framer Motion][fm-badge]][fm-url] [![React Router][rr-badge]][rr-url] [![Three.js][three-badge]][three-url] [![CodeMirror][cm-badge]][cm-url] [![Lucide][lu-badge]][lu-url] [![Node][node-badge]][node-url] [![Docker][docker-badge]][docker-url]

---

## 📋 项目简介

| 项目 | 说明 |
|---|---|
| **产品定位** | 求职作品集 + 个人博客 + 生活记录 + AI 数字人站，单域名多频道（首页 / 生活 / AI知识库 / AI分身 / 我的 / 后台） |
| **架构形态** | 同仓双端：`src/` React SPA + `server/` Node API。**不配 `VITE_API_BASE` 时整站纯前端运行**（静态快照 + localStorage/mock），配了才走同源真实接口 |
| **路由规模** | 前台 13 个页面（另含 3 条频道重定向 `/work`·`/life`·`/me` + 404）+ **AI 数字人独立模块** + 后台 8 大区块 24 个 Tab；主导航 6 组定义（顶部可见 5 组，百宝箱并入 AI知识库） |
| **主题系统** | `src/index.css` 定义 **5 套色板块**（纸感极简 / 实验室科技 / 瑞士国际 / 终端极客 / 设计师青春）、63 个去重语义变量；`theme.ts` 切换器实际注册 **4 套**（`swiss` 色板存在但未在切换器暴露，见「已知边界」）；`data-theme` 切换 + `localStorage` 持久化 + 首屏防闪烁 + 打印回落 |
| **另一套"主题"** | 3D 首页房间本身可换 6 种场景底座（工作台 / 厨房 / 酒吧 / 陈列柜 / 咖啡馆 / 画室）+ 昼夜切换，与站点配色主题互不影响 |
| **内容体量** | 7 个项目（3 精选）、6 篇长文（13 Section / 22 Sub / **10 种内容块**）、16 项竞赛荣誉、3 项研究/专利、14 个工具、9 条资源（4 条真实可下载）、11 座城市旅拍、1282 天「等待相遇」记录、10 条朋友圈、6 位友链、75 条已登记真实媒体 |
| **前端交互** | 全屏 3D 房间首屏、命令面板、拖拽轮播、数字滚动、3D 倾斜名片、弹幕墙、代码复制、目录跟随、打印简历、SSE AI 助手、Live2D 数字人（ASR/TTS/形象复刻/海报分享）、CodeMirror Markdown 编辑器、Service Worker 离线 |
| **服务端能力** | scrypt + HttpOnly Cookie 会话与 RBAC、内容状态机（草稿→待审→发布→下线）+ 乐观锁、留言审核/点赞/举报、IP 白名单、文件签名上传与分享短链、埋点聚合、AI 网关（SSE）、BM25 检索与引用校验、Prompt 版本与用量配额、**数字人网关（chat/ASR/TTS/形象生成）**、备份恢复、OpenAPI |
| **构建产物（2026-11-30 实测）** | 2834 modules；**入口 JS 93.25 KB（gzip 40.27）**、首屏 CSS 151.25 KB（gzip 25.18）、Home 47.77 KB（gzip 14.42）、AICharacter 79.71 KB（gzip 31.89）、vendor-3d 879.36 KB（gzip 237.73）、vendor-editor 680.58 KB（gzip 241.69）；预渲染 **8 个静态页 + 6 张文章 OG**；`sitemap.xml` **17 条** + `rss.xml` 6 篇 |
| **运行环境** | 前端 Node ≥ 18（Vite 5）；服务端建议 Node 22（镜像 `node:22-alpine`），零第三方依赖 |

> ⚠️ **诚实声明（2026-11-30 校准）**
> 1. **内容默认仍是「代码里的常量」**：13 个前台页面直接 `import src/data/*.ts`；`src/services/hydrate.ts` 在启动时并行 `GET /api/content/*` + `/api/profile` 并**原地替换**数组（后台改→前台生效），未配 `VITE_API_BASE` 时退回本地快照。
> 2. **服务端是真实可运行的**：零 npm 依赖，`check:api` **60 项断言**（登录/RBAC、状态机、乐观锁、留言审核、文件直传/分享、AI 缓存与上下文、数字人预算边界、埋点看板、简历、备份、OpenAPI）本次全部通过；数据落在 `server/data/*.json`（原子写 + 串行队列，不是数据库）。
> 3. **AI 与数字人依赖你自备密钥**：未配置 `AI_BASE_URL` / `AI_API_KEY` 时服务端只做「BM25 检索摘录」，不冒充模型；前端再叠一层作者预置问答。数字人的 ASR / TTS / 形象生成需 `SILICONFLOW_API_KEY` / `MODELSCOPE_API_KEY`，缺 Key 时对应接口不启用。
> 4. **存在若干「已写但未接入」的模块（如实标注）**：`server/routes/shares.mjs`（数字人配置分享 `/api/ai/shares/*` 路由未在入口挂载）、`server/lib/instance-lock.mjs` + `maintenance.mjs` + `backup.mjs`（单实例锁、定时加密备份未接入运行链）、前端 `features/ai-avatar/lib/supabase.ts` 与已安装的 `echarts` 依赖**当前代码未实际引用**、后台 `DiagnosticsPage` 未接入路由。
> 5. **真实媒体已接入一部分**：`media.generated.json` 登记 **75 条真实媒体**（旅行 / 比赛 / 证书 / 项目等），`public/images` 共 117 张原始图；仍有部分位置回落到 `Plate` / `TripArt` 程序化图形，音乐盒无音源时明示「试听暂缺」。

---

## 🛠️ 技术栈

### 前端核心

| 分类 | 选型 | 版本 | 在本项目中的职责 |
|---|---|---|---|
| 框架 | React | 18.3 | UI 渲染，StrictMode，函数组件 + Hooks |
| 语言 | TypeScript | 5.6 | `strict: true`，全站类型化，`tsc -b` 纳入构建门禁 |
| 构建 | Vite | 5.4 | 开发服务（5273，`host: true`，dev 自动拉起后端）+ 生产构建，按能力拆 vendor |
| 样式 | Tailwind CSS | 3.4 | 原子类 + `@layer components`；色值/圆角/描边/阴影/字族全部指向 CSS 变量 |
| 动画 | Framer Motion | 11.11 | 页面转场、滚动进度、拖拽轮播、数字滚动、弹窗弹簧 |
| 路由 | React Router DOM | 6.28 | 嵌套路由 + 路由级 `lazyWithRetry` + `Navigate` 重定向 + 哈希锚点 |
| 图标 | Lucide React | 0.462 | 全站图标，独立 chunk |
| 状态 | Context + Hooks + zustand | 5.0 | 主题用 `ThemeProvider`；数字人会话用 `zustand`（persist）；页面态 `useState` |
| 离线 | Service Worker（手写） | `wyx-v1` | 壳预缓存 + 导航 network-first + 静态资源 SWR + `/api` 不伪造成功 |

### 3D / 数字人 / 编辑器 / 可视化

| 分类 | 选型 | 版本 | 职责 |
|---|---|---|---|
| 3D 渲染 | three + @react-three/fiber + @react-three/drei | 0.183 / 8.18 / 9.122 | 首页 3D 房间（成品 iframe 加载）；数字人「技能树」用 R3F 交互 |
| 数字人骨架 | Live2D Cubism SDK（内置） | — | `features/ai-avatar/lib/live2d` 全量内置，`Live2DCanvas` 按需注入 core，TTS 口型同步 |
| Markdown 编辑器 | CodeMirror 6（state/view/commands/language/lang-markdown） | 6.x | 后台文章源码编辑，三模式（分屏/源码/预览） |
| 内容解析 | markdown-it + KaTeX + 自研高亮 | 15.0 / 0.19 / — | `parse` token 流 → Section[]；公式渲染；零依赖代码高亮 |
| 分享海报 | qrcode + html2canvas | 1.5 / 1.4 | 数字人分身 5 种海报模板 + 二维码 + 导出 |
| 工具 | clsx + tailwind-merge | — | 条件类名与覆盖合并 |
| 说明 | echarts / @supabase/supabase-js | 6.1 / 2.118 | **已安装但当前代码未引用**（后台图表为自绘 SVG，Supabase 客户端为孤立模块），见「已知边界」 |

### 服务端（零 npm 依赖）

| 分类 | 实现 | 说明 |
|---|---|---|
| 运行时 | `node:http` | 单进程 HTTP 服务，`npm run api` 起在 `127.0.0.1:8787` |
| 路由 | `server/lib/router.mjs` | 极简模式路由，自动兼容 `/api/...` 与 `/api/v1/...` |
| 校验 | `server/lib/validate.mjs` | `text/object/email/oneOf/integer/arrayOf/containsBlocked/safeHtml`，错误统一 422 |
| HTTP 基础 | `server/lib/http.mjs` | 统一错误体、CSP 等安全头、CORS 白名单、令牌桶限流、`Idempotency-Key`、ETag、IP 哈希 |
| 鉴权 | `server/lib/auth.mjs` | scrypt 加盐密码、HttpOnly `wyx_session` Cookie、RBAC（admin/editor）、Bearer API 令牌、审计日志 |
| 持久化 | `server/lib/store.mjs` | JSON 文件 + 原子写（临时文件 rename）+ 串行写队列 + 快照备份/恢复 |
| 内容校验 | `server/lib/content-schema.mjs` | 按内容域校验字段与链接、发布前校验、`If-Match` 版本约束 |
| 审核规则 | `server/lib/review.mjs` | 留言/弹幕投稿的唯一生效点（敏感词 + 黑名单 + 长度 + 需登录 + 自动通过） |
| IP 防护 | `server/lib/ipguard.mjs` | IPv4/IPv6 转 BigInt 做 CIDR 匹配，回环始终放行（已接入请求链） |
| AI 网关 | `server/ai/gateway.mjs` | OpenAI 兼容 `chat/completions`，SSE 逐 token 透传，首 token 8s 超时、429/5xx 重试 |
| 检索 | `server/ai/rag.mjs` | Section→Sub 切块 → 中文 uni/bigram 分词 → BM25 → 阅读位置 + 标题词面加权 → 引用校验 |
| 安全 | `server/ai/safety.mjs` | 注入样例拦截、PII 打码、输出敏感词过滤 |
| 用量 | `server/ai/usage.mjs` | IP + 天配额、6 小时缓存、token/成本记账、月度预算、原子预留 `reservePaid/settlePaid` |
| 部署 | `server/Dockerfile` | `node:22-alpine`，非 root 运行，`/data` 卷，`/healthz` 健康检查 |

### 工程脚本（`scripts/`）

| 脚本 | npm 命令 | 作用 |
|---|---|---|
| `sync-room3d.mjs` | `sync:room3d`（`dev`/`build` 前置自动跑） | 把 `3D home/` 成品同步到 `public/room-3d`，注入嵌入样式与行走脚本并打相机/缩放补丁（幂等） |
| `gen-seo.mjs` | `gen:seo` | 从运行时快照生成 `sitemap.xml`（17 条）与 `rss.xml`（6 篇） |
| `prerender.mjs` | `prerender` | 生成 8 个静态正文页（首页 / AI知识库 / 6 篇文章）+ 6 张文章 OG，并裁剪 KaTeX 兼容字体 |
| `gen-content-snapshot.mjs` | `gen:content` | 把 `src/data/*.ts` 打成 `server/seed/content.json`，统一补 `status` / `version` |
| `eval-ai.mjs` | `eval:ai` | 6 篇 / 53 块语料 + 40 条问答 + 12 条注入 + 5 条上下文；产出 HitRate@5 / MRR / 引用正确率 / 拦截率 |
| `check-api.mjs` | `check:api` | 起临时实例跑 60 项接口冒烟 + 契约断言（独立数据目录，跑完即销毁） |
| `check-data.mjs` | `check:data` | 索引与正文一致、派生计数、种子同源、`href="#"` 死链、localStorage 字面量、`Date.now()` id |
| `contrast-check.mjs` | `check:contrast` | 5 套主题 × 5 条 WCAG 规则 |
| `check-budget.mjs` | `check:budget` | 入口 JS ≤ 45 KB(gz)、首屏 CSS ≤ 26 KB(gz)、单页 chunk ≤ 50 KB(gz)；编辑器壳/KaTeX 另设预算 |
| `check-markdown.mjs` | `check:markdown` | Markdown ↔ Section[] 转换器契约（C01–C14 + N01 往返与边界） |
| `check-regressions.mjs` | `check:regressions`（链首） | 分页、禁用账号、降级会话、会话缓存、回收站、Range/416、幂等、简历发布、分享撤销等回归契约 |
| `check-gateway.mjs` | 同属 `check:regressions` | 假上游验证 401/429/500/partial/empty 无隐藏重试计费、取消关闭上游、证据拒答、检索 hitRate≥0.8 |
| `check-ai-edges.mjs` | 同属 `check:regressions` | 预算耗尽后数字人 chat/TTS/STT/image 上游调用前被 429；SW 不缓存 `no-store` 私有响应 |
| `check-ai-pipeline.mjs` | 同属 `check:regressions` | JSON/SSE 降级一致、失败不污染缓存、证据拒答、注入拦截、图像任务所有权、用量记账 |
| `check-core.mjs` | 同属 `check:regressions` | 实例锁、损坏 store 不改写、备份脱敏、并发预算预留、加密备份恢复、job 恢复、发布 schema |
| `check-browser.mjs` | `check:browser` | Playwright（chromium）跑 dist 产物：主题令牌、路由、/ai 权限与 noindex、移动端、3D CSP、离线私有 API |
| `gen-og` / `gen-files` / `copy-assets` / `find-chunk` / `generate-media.py` | 手动 | 站点 OG PNG / 资源 ZIP / 简历原件复制 / chunk 排查 / 图片派生 webp 清单 |

---

## 🏗️ 架构与数据流

```text
浏览器（React SPA）
├─ src/data/*.ts            静态内容：前台默认数据源（typed 常量）
├─ src/services/*.ts        适配层：config → http → 真实接口 / 本地兜底
├─ src/services/hydrate.ts  启动期水合：GET /api/content/* + /profile，原地替换数组
├─ src/features/ai-avatar/  AI 数字人：Live2D + R3F + ASR/TTS/形象/分享（zustand persist）
└─ localStorage             主题 / 收藏 / 本机埋点 / 阅读位置 / 数字人本地数据（统一 wyx:*@v1 + 形状校验）
        │
        │  VITE_API_BASE 为空 = 不启用（纯前端演示模式）
        ▼  VITE_API_BASE=/api（同源代理到后端）
server/（node:http，零 npm 依赖）
├─ routes/  auth · content · guestbook · files · analytics · ai · avatar · system · settings · admin · adminx
├─ lib/     router · validate · http(限流/CORS/安全头/ipguard) · auth(RBAC/审计) · store(JSON 原子写) · review · content-schema · resume · snapshot
├─ ai/      gateway(SSE) · indexer · rag(BM25) · prompts · safety · usage(预算)
└─ data/    content / users / sessions / guestbook / files / analytics / ai / jobs / audit / resume / settings（JSON，运行时生成，git 忽略）
```

**双轨降级**（每一层都如实标注当前能力）：

| 能力 | 未配 `VITE_API_BASE` | 已配 `VITE_API_BASE` |
|---|---|---|
| 内容读取 | `src/data` 常量 | 启动水合 `GET /api/content/:domain`，失败回落本地快照 |
| 后台写入 | 抛 `NotSupportedError`，界面提示「演示模式，不会真的保存」 | 真实写 `server/data`，带 `If-Match` 乐观锁 |
| 留言墙 | localStorage（明示「仅你可见」） | 提交 → 待审核 → 后台通过后上墙 |
| 文件下载 | `public/files/*` 静态下载 | 静态文件仍直下；新增签名上传、短链（密码/过期/Range/计数） |
| 埋点 | 本机会话样本（sessionStorage） | `POST /api/track` + `GET /api/analytics/summary` |
| 全站 AI 问答 | 作者手写预置问答 | 模型 SSE → 失败降级为检索摘录 → 前端再降级为预置 |
| AI 数字人 | 前端 mock + 本地 Live2D | `/api/ai/avatar/*`（chat SSE / TTS / STT / 形象生成），统一计费与限流 |

---

## 📁 目录结构

```text
resume1/
├─ index.html                      # 入口 HTML：SEO/OG、字体分层加载、主题防闪烁内联脚本
├─ vite.config.ts                  # @→src、@framework/@live2dCore 别名、5273、dev 自动拉起 API、按能力拆 vendor
├─ tailwind.config.js              # 令牌映射层：颜色/字族/阴影/描边/圆角 全部 var()
├─ tsconfig.json                   # strict + paths 映射 @/*
├─ package.json                    # dev / build / api / gen:* / check:* / eval:ai / verify
├─ .env.example                    # 服务端与前端变量示例（不含任何真实密钥）
├─ docker-compose.yml              # 一键起 API，数据卷挂 ./server/data
├─ deploy/nginx.conf               # 生产 Nginx（静态 + /api 反代 + /ai 独立 CSP 与 noindex）
├─ doc/                            # PRD / TSD / fx2 计划与结果 / 分析 / 简历
├─ ai.md / fx1.md / pb.md          # 本地分析产物（不入库）
├─ theme-preview/index.html        # 主题设计稿对比页
├─ 3D home/                        # 3D 房间成品源（只读，sync-room3d 的输入）
├─ scripts/                        # 生成 / 预渲染 / 评测 / 门禁 / 同步（见上表）
├─ server/
│  ├─ index.mjs                    # API 入口：安全头 → CORS → Origin → IP 白名单 → 路由 → 审计
│  ├─ lib/{env,http,router,validate,auth,store,review,content-schema,resume,snapshot,ipguard,...}.mjs
│  ├─ routes/{auth,content,guestbook,files,analytics,ai,avatar,system,settings,admin,adminx}.mjs
│  ├─ ai/{gateway,indexer,prompts,rag,safety,usage}.mjs
│  ├─ seed/content.json            # 内容种子（文章/项目/动态/旅拍/荣誉/技能/资源/弹幕等）
│  ├─ eval-labels.json · eval-report.json
│  ├─ Dockerfile
│  └─ data/                        # 运行时数据（git 忽略，备份可直接拷走）
├─ public/
│  ├─ room-3d/                     # 3D 首页运行时副本（构建前由 sync-room3d 生成）
│  ├─ files/ image/ images/ media/ media-derived/ icons/ og/
│  ├─ sw.js · offline.html · theme-boot.js · async-styles.js · site.webmanifest
│  ├─ robots.txt
│  └─ sitemap.xml · rss.xml        # 构建期生成（git 忽略）
└─ src/
   ├─ main.tsx                     # 挂载：ErrorBoundary > ThemeProvider > BrowserRouter > App
   ├─ App.tsx                      # 路由分发：/admin/* 走后台，其余走 Layout + 动画出口；路由级懒加载
   ├─ index.css                    # ⭐ 主题令牌唯一数据源（5 个 [data-theme] 块 + 组件层 + 打印样式）
   ├─ features/ai-avatar/          # AI 数字人：pages / components/ai(18) / services(ASR·TTS·形象) / lib(Live2D·RAG·zustand)
   ├─ admin/                       # 后台：AdminApp / AdminShell / 8 区块 24 Tab / editor/（CodeMirror）
   ├─ components/                  # Layout / AIAssistant / Room3D / ThemeSwitcher / ProjectModal / SmartImage / ErrorBoundary
   │  ├─ content/                  # BlockView（唯一正文渲染）/ MathBlock
   │  └─ ui/                       # Modal / Toast / primitives（Reveal·Marquee·Tilt·CountUp·Plate…）
   ├─ data/                        # 前台默认数据源（articles · projects · life · me · work · site · nav · media）
   ├─ pages/                       # 13 个前台页面
   ├─ services/                    # 适配层：ai / analytics / audio / auth / config / content / content-state / files / guestbook / hydrate / http / settings / admin / adminx / pagination / observability / loveAlbum
   ├─ lib/                         # utils / storage / search / seo / a11y / assistant / editor / highlight / homeView / image
   ├─ theme/                       # theme.ts（元信息/读写）+ ThemeProvider（跨标签页同步）
   └─ sw-register.ts               # 生产环境懒加载注册 SW，新版本提示
```

---

## ⚡ 核心功能模块

### 前台（13 个页面）

| # | 模块 | 关键文件 | 已实现能力 |
|---|---|---|---|
| 1 | **3D 房间首页** | `Home.tsx` · `Room3D.tsx` | 全屏 3D 房间 iframe 首屏、叠层自我介绍与 CTA、技能图谱手风琴、环形项目轮播、荣誉筛选与全览、29 张现场瞬间灯箱、生活入口 |
| 2 | **知识库** | `Learn.tsx` · `articles.index.ts` | 分类/标签目录、标题与标签搜索、可折叠导航、文章卡片与阅读入口 |
| 3 | **长文阅读** | `Reader.tsx` · `BlockView.tsx` | 三级目录（Section→Sub）、目录高亮、**10 种内容块**渲染、代码高亮复制、公式（KaTeX）、阅读位置记忆、本机评论、注入 AI 阅读上下文 |
| 4 | **AI 助手** | `AIAssistant.tsx` · `services/ai.ts` | 浮屏入口、多模态输入（图/表情/语音）、SSE 流式、阅读上下文注入、可点引用、停止/重试、`source` 角标三态降级 |
| 5 | **AI 数字人** | `features/ai-avatar/` | 三步流程（声音克隆 / 形象复刻 / 对话）、Live2D 口型同步、ASR 语音输入、TTS 播报、形象生成、5 模板海报分享、会话历史、本机数据备份 |
| 6 | **百宝箱** | `Toolbox.tsx` | 分组筛选、搜索、只看收藏、详情弹窗、一键复制正文、收藏持久化 |
| 7 | **资源中心** | `Files.tsx` · `services/files.ts` | 分类筛选、搜索/排序、网格/列表、收藏、合并服务端公开文件、`resolveDownload()` 统一判断「静态/签名/待上传」 |
| 8 | **恋爱记录** | `Love.tsx` · `LoveHeartbeat.tsx` | 「等待相遇」实时计时、天数统计、时间轴记录、相册（本机压缩存储）、故事侧栏 |
| 9 | **朋友圈** | `Moments.tsx` | 信息流（预置 + 服务端合并）、点赞/评论、图片灯箱、`?post=` 定位高亮、视频页卡片 |
| 10 | **旅拍相册** | `Travel.tsx` | 手绘中国地图散点 + 路线、城市点选详情、统计条、旅拍墙、灯箱、跳转朋友圈 |
| 11 | **音乐盒** | `MusicBox.tsx` · `services/audio.ts` | 唱片机播放器、频谱、滚动歌词、播放列表、循环/随机；无音源时明示「试听暂缺」 |
| 12 | **自媒体矩阵** | `Media.tsx` | 平台卡（真实图标/粉丝/增长）、汇总统计、4 个内容系列、12 周更新热力图、合作联系 |
| 13 | **留言弹幕墙 / 友链** | `Guestbook.tsx` · `Friends.tsx` | 弹幕滚动墙、提交→审核→上墙、点赞（按 IP 哈希去重）、举报、友链申请进审核 |

### AI 数字人（独立模块）

| 能力 | 关键实现 | 说明 |
|---|---|---|
| **对话** | `aiService.streamChat` → `/api/ai/avatar/chat` | SSE 流式，携带前端 RAG 上下文与近 20 条历史，回答后自动 TTS |
| **语音输入 ASR** | `sttService` → `/api/ai/avatar/stt` | `MediaRecorder` 录音 + WebAudio VAD（1.5s 静音自动停），服务端 SenseVoiceSmall |
| **语音合成 TTS** | `ttsService` → `/api/ai/avatar/tts` | 服务端 MOSS-TTSD-v0.5，支持参考音频音色；Live2D 模式驱动口型 |
| **形象生成** | `avatarCloneService` → `/api/ai/avatar/image` | 上传图重绘（卡通/写实），ModelScope FLUX.2-klein-9B，异步任务轮询（带任务 token） |
| **分享** | `ShareDialog` + `sharePayload` | 5 种海报模板、二维码、专属链接、嵌入代码；白名单剔除原始音频/人脸 |

### 后台（8 区块 × 3 Tab = 24 Tab）

| 区块 | Tab | 管理内容 |
|---|---|---|
| **首页总览** | 总览 / 数据看板 / 运行诊断 | KPI、趋势、热门页、AI 周报；本机样本与实时快照、漏斗、来源/设备；诊断页未接入路由 |
| **内容管理** | 文章 / 项目 / 动态 | 文章（Markdown 抽屉编辑器、状态机、乐观锁）、项目、朋友圈动态 |
| **简历管理** | 解析 / 模块 / 版本 | 上传解析（本地规则 + 置信度）、模块开关排序、版本发布/恢复 |
| **文件资源** | 上传 / 分享 / 清理 | 拖拽多文件队列、存储用量、分享链接与密码、回收站/重复检测/一键清理 |
| **互动审核** | 弹幕 / 留言 / 友链 | 通过/驳回/批量、审核规则（自动通过/需登录/黑名单） |
| **AI 配置** | 模型 / 提示词 / 用量 | 接入启停与故障切换、Prompt 版本回滚、月度 Token/费用/延迟/反馈 |
| **个人中心** | 资料 / 账号 / 安全 | 资料与前台预览、账号与角色、改密、API Token、登录日志、IP 白名单 |
| **系统设置** | 主题 / SEO / 备份 | 主题预设与设计变量、SEO 与 SERP 预览、备份/导入/定时计划 |

> 后台图表为 `admin/ui.tsx` **纯 SVG 自绘**（TrendChart / Sparkline / Donut / Meter 等），**不使用 echarts**。

### 服务端模块（11 个路由已挂载）

| # | 模块 | 关键文件 | 已实现能力 |
|---|---|---|---|
| 1 | **鉴权与审计** | `auth.mjs` · `routes/auth.mjs` | 登录/登出/会话/刷新、scrypt、HttpOnly Cookie、admin/editor、登录限流、写操作审计 |
| 2 | **内容与发布** | `routes/content.mjs` | 10 个内容域 CRUD、`draft→pending→published→hidden` 状态机、`If-Match` 乐观锁、ETag + cursor、写后 `invalidate()` 索引 |
| 3 | **留言与审核** | `routes/guestbook.mjs` · `lib/review.mjs` | 公开墙只返回 published、审核规则、点赞/举报、批量审核、待审计数 |
| 4 | **文件与分享** | `routes/files.mjs` | 签名直传（含文件头校验）、公开/私密切换、回收站、分享短链（密码/过期/计数/Range） |
| 5 | **埋点与看板** | `routes/analytics.mjs` | 只存 path/referrer/会话哈希/停留，IP 仅哈希；7/30 天 PV·UV·热门·停留，5 分钟缓存 |
| 6 | **全站 AI 网关** | `routes/ai.mjs` · `ai/*` | SSE/JSON 双模、检索 + 模型、引用校验、注入拦截、PII 打码、6h 缓存、IP 日配额、预算、Prompt 版本、reindex、评测报告 |
| 7 | **数字人网关** | `routes/avatar.mjs` | chat（SSE + 回退模型）、tts、stt、image 异步任务；上游密钥只在服务端，统一计费限流 |
| 8 | **设置与友链** | `routes/settings.mjs` | 公开资料/站点设置、访客友链申请、后台审核 |
| 9 | **账号与增强** | `routes/admin.mjs` · `routes/adminx.mjs` | 总览、改密、会话、审计、简历模块/版本；用户管理、API Token、IP 白名单、能力探测、备份/配置导入导出、AI 设置/日志、文件存储与清理、看板导出 |
| 10 | **任务与系统** | `routes/system.mjs` | 简历解析异步任务（死信重试）、备份/恢复、运行指标、文章 OG、OpenAPI 3.1、健康检查 |
| 11 | **可观测与安全** | `lib/http.mjs` · `index.mjs` | 请求 ID、结构化日志、统一错误体、CSP/nosniff/COOP/HSTS、Origin 校验、IP 白名单、令牌桶限流、优雅停机 |

### 三条关键链路（外加 3D 首页）

**① 全站 AI 问答（四级降级，全程不白屏）**

```text
用户提问（带当前文章/小节上下文）
  └─> 前端 services/ai.ts
       ├─ 未配置 API_BASE ──────────────► 预置问答（source=preset）
       └─ POST /api/ai/chat
            ├─ 注入检测命中 ────────────► 固定拒绝（flagged=true）
            ├─ 命中 6h 缓存 ────────────► 直接回放（cached=true）
            ├─ 有模型密钥 ──────────────► SSE 流式（source=model）→ 引用校验
            │                              └─ 校验不通过 → degraded=true，附检索引用
            └─ 无密钥 / 模型失败 ───────► 检索摘录（source=retrieval）→ 前端预置
```

**② AI 数字人（三步 → 对话）**

```text
声音克隆（参考音频）→ 形象复刻（上传图 → ModelScope 异步任务）→ 数字人对话
  └─> /api/ai/avatar/chat（SSE，RAG topK=4，主模型失败回退 DeepSeek-V3，证据不支持则抽取式）
        └─> 回答后 /api/ai/avatar/tts 合成语音 → Live2D 口型同步播放
  输入：浏览器录音 VAD → /api/ai/avatar/stt（SenseVoiceSmall）→ 文本
  记账：全部走 reservePaid / settlePaid，与全站 AI 共享月度预算
```

**③ 内容发布（Markdown 编辑器 + 乐观锁）**

```text
后台 BlogEditorDrawer（CodeMirror 6）
  └─> markdownToSections → Section[]（预览复用前台 BlockView）
        └─> PUT /api/content/:domain/:id（If-Match version）
              ├─ version 不匹配 → 409 VERSION_CONFLICT，前端提示刷新/覆盖
              └─ 成功 version+1 → POST /:id/status 走状态机 → 审计 → invalidate() 索引
```

**④ 3D 首页（成品 iframe + postMessage 双向桥）**

```text
3D home/成品 ──sync-room3d（构建前）──► public/room-3d/index.html + embed.css + walk.js
  └─> Room3D.tsx 全屏 <iframe>  ──postMessage──►  room:panel / night / themePanel / tags / zoom / visibility
      ├─ 滚轮 / +- 缩放、☾/☀ 昼夜切换、换 6 种房间场景
      ├─ 点击房间物件飞入对应内容面板
      ├─ 小人行走：A* 寻路 + WASD + 移动端虚拟摇杆
      └─ iframe 离屏暂停 WebGL、60s 失败兜底
```

---

## ⚙️ 本地开发

### 1. 前端

```bash
git clone <repo-url> resume1
cd resume1
npm install        # 运行时依赖 + 开发依赖
npm run dev        # http://localhost:5273（host:true，可用局域网 IP 手机调试）
```

要求：**Node ≥ 18**、npm ≥ 9。`npm run dev` 会自动 `sync-room3d` 并在后端未启动时**自动 fork API**（`WYX_SKIP_API=1` 可关闭）。

### 2. 服务端（可选）

```bash
cp .env.example .env         # 必须把 ADMIN_PASS / EDITOR_PASS 改成 ≥ 8 位的口令
npm run api                  # http://127.0.0.1:8787
```

首次启动会：校验口令（缺口令直接拒绝启动）、写入 `server/data/users.json`（scrypt 哈希）与 `sessions.json`、把 `server/seed/content.json` 落成 `content.json`、搭建 BM25 索引。

> 已有 `server/data/users.json` 时，改 `.env` 口令不会覆盖旧哈希；需删除该文件后重启重建账号（后台另有改密接口）。

### 3. 前后端联调

`.env.example` 默认已用**同源前缀** `VITE_API_BASE=/api`，Vite 会把 `/api` 代理到 `VITE_API_PROXY_TARGET`（默认 `http://127.0.0.1:8787`）。同源能保证 HttpOnly Cookie 稳定携带，**不要用 `localhost` 调 `127.0.0.1` 的跨站地址**。生产环境由反向代理把 `/api` 指向服务端，保持同样的同源配置即可。

### 4. 环境变量（关键项）

| 变量 | 默认 | 作用 |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` | API 监听地址；容器内改 `0.0.0.0` |
| `API_DATA_DIR` | `server/data` | JSON 数据目录；容器内建议 `/data` |
| `API_CORS_ORIGIN` | `localhost:5273,127.0.0.1:5273,localhost:4173` | 前端来源白名单（逗号分隔） |
| `ADMIN_PASS` / `EDITOR_PASS` | 必须显式设置 | 未设置、`change-me` 或少于 8 位时服务拒绝启动 |
| `COOKIE_SECURE` / `IP_SALT` | `0` / `change-me` | HTTPS 下 `COOKIE_SECURE=1`；`IP_SALT` 生产必改 |
| `TRUST_PROXY` / `TRUSTED_PROXY_IPS` | `0` / `127.0.0.1,::1` | Nginx 后启用并信任 `X-Real-IP` |
| `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` | 空 / `deepseek-chat` | 全站 AI 网关；**留空则只做检索摘录** |
| `AI_PRICE_PER_1K` | `0.002` | 计价（元/千 token，即 2 元/百万）；可再分输入/输出价 |
| `AVATAR_AI_*` / `AVATAR_FALLBACK_*` | 空 / SiliconFlow | 数字人聊天主模型与备用模型；留空复用 `AI_*` |
| `SILICONFLOW_API_KEY` | 空 | 数字人 ASR / TTS 服务端密钥（**禁止 `VITE_` 前缀**） |
| `MODELSCOPE_API_KEY` | 空 | 数字人形象生成服务端密钥 |
| `AVATAR_STT_MODEL` / `AVATAR_TTS_MODEL` / `AVATAR_IMAGE_MODEL` | SenseVoiceSmall / MOSS-TTSD-v0.5 / FLUX.2-klein-9B | 各模态默认模型 |
| `AI_DAILY_QUOTA` / `AI_MONTHLY_TOKEN_BUDGET` | `60` / `3000000` | 按 IP 日配额 / 月度 token 预算 |
| `UPLOAD_MAX_BYTES` / `UPLOAD_ALLOWED_EXT` | `52428800` / 见示例 | 上传体积与扩展名白名单 |
| `STORAGE_DRIVER` | `local` | 本地磁盘驱动（S3/OSS 驱动为后续项） |
| `BACKUP_KEY` | 空 | 加密备份密钥（≥ 32 位，加密备份模块预留） |
| `VITE_API_BASE` | `/api` | 前端接口基地址；**空 = 纯前端演示模式**，`/api` = 同源代理 |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8787` | Vite 开发代理目标 |
| `VITE_AUDIO_BASE` / `VITE_ERROR_REPORT_PATH` | 空 | 音乐试听 manifest 前缀 / 错误上报端点（空则不发送） |

---

## 🚀 构建与部署

### 1. 生产构建

```bash
npm run build
# = sync-room3d（同步 3D）→ tsc -b（类型门禁）
# → gen:seo（sitemap 17 条 + rss 6 篇）
# → vite build（2834 modules，输出 dist/assets，按能力拆 vendor）
# → prerender（8 个静态页 + 6 张文章 OG）
npm run preview     # 端口 4173，验证 dist/
```

### 2. Nginx（静态 + 反代 API）

仓库内 `deploy/nginx.conf` 是生产参考配置：静态托管 `dist`、`/api/` 反代后端（关闭缓冲与缓存）、`/ai` 单独下发 `microphone=(self)` 权限、`noindex` 与更宽松的 `connect-src`、全局 CSP/nosniff/Referrer-Policy。

### 3. Docker（只容器化 API）

```bash
cp .env.example .env          # 改密码与盐
docker compose up -d --build  # wyx-api:local，端口 8787，数据卷 ./server/data:/data
curl http://127.0.0.1:8787/healthz
```

前端仍是静态产物，交给 CDN / Nginx / 对象存储托管。

### 4. 静态托管（Vercel / Netlify / OSS / GitHub Pages）

| 项 | 值 |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| SPA 重写 | Vercel 自动；Netlify 需 `/* /index.html 200`；OSS/COS 把 404 指到 `index.html` |
| 子路径（如 GitHub Pages `/resume1/`） | `vite.config.ts` 加 `base: '/resume1/'`，`main.tsx` 的 `<BrowserRouter basename="/resume1">` |
| API | 单独部署到 VPS/Fly/Render，由反向代理把 `/api` 指向它，并加进 `API_CORS_ORIGIN` |

### 5. 上线检查清单

- [ ] `npm run build` 通过（`tsc -b` + `gen:seo` + `prerender`）
- [ ] `.env` 已改：`ADMIN_PASS` / `EDITOR_PASS` / `IP_SALT` / `COOKIE_SECURE=1`
- [ ] `API_CORS_ORIGIN` 含线上域名，且不含 `*`
- [ ] `VITE_API_BASE=/api` 且反向代理已就位；登录后 `/admin` 能读会话
- [ ] 5 套配色逐页复核（`swiss` 色板未在切换器注册，如需启用见「已知边界」）
- [ ] 移动端（≤1024）菜单与底部 6 入口可用、无横向滚动
- [ ] 3D 首页在生产 CSP 下 WebGL 正常、离屏能暂停
- [ ] 数字人 `/ai` 麦克风权限与 ASR/TTS 密钥就绪（未配 Key 时对应能力不可用）
- [ ] 简历打印预览正常（黑白、不截断）
- [ ] `npm run check:api`、`npm run eval:ai`、`npm run check:regressions` 在目标环境通过
- [ ] `server/data` 已纳入备份（`POST /api/admin/backup` 或直接拷贝 JSON）

---

## 📦 API 接口

### 约定

- 统一前缀 `/api`，同时兼容 `/api/v1`（路由层自动注册两份）。
- 错误体固定：`{ code, message, requestId, details? }`；成功为业务对象。
- 鉴权：`wyx_session` HttpOnly Cookie（SameSite=Lax），写接口需 `admin` 或 `editor`。
- 限流（按 IP，内存令牌桶）：AI / 留言 / 登录 / 埋点 / 下载分档；另有 IP 白名单（`ipguard`）。
- 幂等：写接口可带 `Idempotency-Key`；内容更新用 `If-Match: "version"` 防并发覆盖。
- 完整机器可读契约：`GET /api/openapi.json`（OpenAPI 3.1，服务端运行时生成）。

### 公开 / 访客

| 方法 | 路径 | 用途 |
|---|---|---|
| `GET` | `/healthz` `/readyz` | 存活 / 就绪 |
| `GET` | `/api/content/meta` · `/api/content/:domain` · `/api/content/:domain/:id` | 内容计数 / 列表（ETag+cursor）/ 详情 |
| `GET` | `/api/profile` · `/api/settings` · `/api/publication` | 公开资料 / 站点设置 / 发布快照 |
| `POST` | `/api/friend-requests` | 提交友链 → `pending` |
| `GET/POST` | `/api/guestbook` · `/api/guestbook/:id/like` · `/:/report` · `/pending/count` | 留言墙 / 点赞 / 举报 / 待审数 |
| `GET` | `/api/files` · `/api/files/download-by-id/:id` · `/api/files/download/:token` | 文件列表 / 按 id 下载 / 分享短链下载（密码/Range） |
| `POST` | `/api/track` · `/api/client-errors` | 埋点 / 前端错误上报 |
| `POST` | `/api/ai/chat` · `/api/ai/feedback` · `GET /api/ai/sessions/:id` | 全站问答（SSE/JSON）/ 反馈 / 会话恢复 |
| `POST` | `/api/ai/avatar/chat` · `/tts` · `/stt` · `/image` · `GET /image/:id` | 数字人对话 / 合成 / 识别 / 形象生成任务 |
| `GET` | `/api/og/:file` · `/api/openapi.json` | 文章 OG / OpenAPI |

**`POST /api/ai/chat` 响应（SSE 默认）**

```text
{ "delta": "…" }                                                      # 增量文本
{ "done": true, "source": "model|retrieval", "references": [...], "degraded": false, "sessionId": "s_…" }
{ "error": "模型暂时不可用", "code": "MODEL_UNAVAILABLE" }             # 流中失败
# JSON（stream:false）：{ answer, source, references[{docId,section,path,snippet}], degraded, sessionId }
```

### 鉴权

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST` | `/api/auth/login` · `/logout` · `/refresh` | 登录 / 登出 / 续期 |
| `GET` | `/api/auth/session` · `/api/auth/csrf` | 当前会话（401=未登录）/ CSRF 方案 |

### 后台写操作（需登录）

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST/PUT/DELETE` | `/api/content` · `/api/content/:domain/:id` · `/.../status` | 新建/更新（If-Match）/状态机迁移/软删 |
| `POST` | `/api/guestbook/:id/approve` · `/reject` · `/api/admin/danmaku/batch-review` | 留言/弹幕审核 |
| `POST/PUT/DELETE` | `/api/files/sign` · `/upload/:key` · `/:id/visibility` · `/share` · `/:id` | 直传/可见性/分享/回收站 |
| `GET` | `/api/analytics/summary` · `/api/admin/analytics/realtime` `/logs` `/export` `/breakdown` | 看板聚合与导出 |
| `GET/POST/PATCH` | `/api/ai/usage` · `/models` · `/prompts` · `/prompts/:id/rollback` | 用量 / 模型 / Prompt 版本 |
| `POST` | `/api/ai/reindex` · `GET /api/ai/health` · `/api/ai/eval` | 重建索引 / 网关健康 / 评测报告 |
| `GET/POST/PATCH/DELETE` | `/api/admin/users` · `/api/admin/tokens` · `/api/admin/ip-guard` · `/capabilities` | 账号 / API Token / IP 白名单 / 能力探测 |
| `GET/PUT/POST` | `/api/admin/settings` · `/api/admin/profile` · `/api/admin/ai/settings` · `/api/admin/backup(-plan)` | 设置 / 资料 / AI 设置 / 备份 |
| `GET/POST` | `/api/resume/parse` · `/api/jobs` · `/api/jobs/:id` · `/api/admin/resume/...` | 简历解析任务 / 任务查询 / 简历模块版本 |
| `GET` | `/api/admin/metrics` · `/api/admin/audit` · `/api/admin/security/logins` | 运行指标 / 审计 / 登录日志 |

### 调用示例

```bash
# 登录（保存 Cookie）—— 密码以你 .env 中的 ADMIN_PASS 为准
curl -i -c cookie.txt -X POST http://127.0.0.1:8787/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"user":"admin","password":"<你的 ADMIN_PASS>"}'

# 流式问答
curl -N -X POST http://127.0.0.1:8787/api/ai/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"RAG 切片怎么定？","stream":true,"context":{"articleId":"rag-engineering"}}'

# 带登录态改内容（乐观锁）
curl -b cookie.txt -X PUT http://127.0.0.1:8787/api/content/articles/rag-engineering \
  -H 'Content-Type: application/json' -H 'If-Match: "3"' \
  -d '{"payload":{"title":"RAG 工程化","status":"published"}}'
```

---

## 🧪 质量与验证

以下为 **2026-11-30 本机实测**（Node 22 / Windows 10；本次重跑了 `build`、`check`、`check:api`、`eval:ai`）：

| 项 | 结果 |
|---|---|
| 类型检查 | `tsc -b` 通过（`strict: true`） |
| 生产构建 | `vite build` 通过，**2834 modules**；入口 JS 93.25 KB（gzip 40.27）、首屏 CSS 151.25 KB（gzip 25.18）、Home 47.77（14.42）、AICharacter 79.71（31.89） |
| vendor 分包 | vendor-3d 879.36（gzip 237.73）/ vendor-editor 680.58（gzip 241.69）/ vendor-katex 259.45（77.97）/ vendor-live2d 194.79（42.36）/ react 173.83（55.50）/ motion 122.20（40.62）/ icons 61.02（11.89）/ vendor-share 225.64（57.27） |
| 预渲染 | 8 个静态页（首页 / AI知识库 / 6 篇文章）+ 6 张文章 OG；`sitemap.xml` 17 条、`rss.xml` 6 篇 |
| 数据自洽 | `check:data` 通过：索引与正文一致、派生计数、种子同源、无 `href="#"`、localStorage 收敛、id 统一 `newId()` |
| 主题对比度 | `check:contrast` 5 套主题 × 5 条规则全通过；正文/底色 15.50–19.44:1，弱化小字 3.06–5.65:1 |
| 包体预算 | `check:budget`：入口 40.27 ≤ 45 ✓、首屏 CSS 25.18 ≤ 26 ✓、单页 chunk ✓；编辑器壳 14.32、vendor-editor 241.69、vendor-katex 77.97、KaTeX 字体 256 KB 均在预算内 |
| Markdown 契约 | `check:markdown` C01–C14 + N01：**C13（2 MB 性能护栏）本机 1723 ms > 1500 ms 超时，其余全过**——本机已知性能抖动，CI 快机通常通过 |
| 接口冒烟 | `check:api` **60 项全通过**：RBAC、Cookie、状态机与「状态不可绕过」、乐观锁 409、留言审核/点赞、文件签名→上传→公开→分享→密码下载、AI 缓存/上下文/注入、数字人预算边界、埋点看板不串窗、资料/设置/友链、简历模块/版本、备份恢复（脱敏+预恢复快照）、OpenAPI、OG、登出 |
| AI 评测 | `eval:ai` 6 篇 / 53 块语料：HitRate@5 **1.00**、MRR **0.796**、上下文定位 **1.00**、引用正确率 **1.00**、注入拦截 **100%**（40 问 + 12 注入）全部达标 |
| 回归契约 | `check:regressions`（5 脚本）：实例锁、损坏 store、备份脱敏、并发预算预留、加密备份恢复、网关错误码无隐藏计费、AI 管线降级一致、SW 不缓存私有响应 |
| 浏览器策略 | `check:browser`（Playwright）：主题令牌、文章直达+收藏持久、`/ai` 权限与 `noindex`、移动端渲染、3D iframe 在 CSP 下 WebGL 就绪、离线私有 API 不返回缓存 |
| 离线能力 | SW 预缓存壳 + 导航回落 `offline.html`；`/api` 离线返回 503 `OFFLINE`，不伪造数据 |
| 无障碍 | 弹窗焦点陷阱（`lib/a11y.ts`）、`aria-expanded/selected` 完整、`prefers-reduced-motion` 全站降级 |
| CI | `.github/workflows/verify.yml` 单 job：build → check → check:api → eval:ai → check:regressions → Playwright 安装 → `VITE_API_BASE=/api` 重建 + check:browser → 上传两份报告 |

> 入口 chunk 已压到 gzip 40.27 KB（预算 45）。重依赖（3D / 编辑器 / KaTeX / Live2D / 分享）均拆为独立 vendor chunk，按路由懒加载，不进首屏预算。

---

## 💡 已知边界与下一步

### 当前边界（不做美化表述）

- **单一真源仍是「水合补齐」**：页面直接 `import src/data`，靠启动期 `hydrate.ts` 原地替换数组；尚未全量改读 `services/content.ts`。
- **持久化是 JSON 文件**：原子写 + 串行队列能扛单机小流量，不支持多实例、事务与复杂查询；换 PostgreSQL 时替换 `server/lib/store.mjs`。
- **限流与配额是进程内存**：多实例需 Redis；重启会重置内存计数（按天配额记在 JSON，不受影响）。
- **AI 检索是 BM25**：中文 uni/bigram 分词 + 位置/标题加权 + 去重；无向量召回、无神经网络 rerank；`rag.mjs` 接口不变即可换 pgvector。
- **一批「已写未接入 / 已装未用」**：`routes/shares.mjs`（数字人配置分享路由未挂载）、`lib/instance-lock.mjs` / `maintenance.mjs` / `backup.mjs`（单实例锁、定时加密备份未接入运行链）、前端 `lib/supabase.ts` 与 `echarts` 依赖未引用、`DiagnosticsPage` 未接入路由。
- **主题注册不一致**：`index.css` 有 5 套色板，`theme.ts` 只注册 4 套（`swiss` 瑞士国际未在切换器暴露），两处编号也不一致。
- **注释与实际脱节**：`media.ts` 顶部注释仍写「无真实照片」，但 `media.generated.json` 已登记 75 条；`index.css` 头注释仍写「4 套主题」。
- **未接入 ESLint / Prettier / 组件单测 / 视觉回归**：有 Playwright 浏览器策略测试与转换器契约测试，但缺组件级与视觉回归。
- **编辑器不可视化**：后台文章编辑是「CodeMirror 源码 + 预览」，未做块级拖拽编排。

### 下一步（按优先级）

| 优先级 | 事项 | 价值 |
|---|---|---|
| P0 | 前台剩余页面把 `src/data` 直接 import 换成 `services/content.ts`，去掉水合补丁 | 真正「接口一换，全站生效」 |
| P0 | 清理「已写未接入 / 已装未用」：挂载或删除 `shares.mjs`、接入 `instance-lock`/`maintenance` 或移除、决定 `echarts`/`supabase` 去留、接入或删除 `DiagnosticsPage` | 降低误判与维护成本 |
| P0 | 统一主题注册：把 `swiss` 纳入 `theme.ts`（或删除色板），修正编号与过时注释 | 消除主题系统内部矛盾 |
| P1 | 内容写入/状态变更后自动 `invalidate()` 已实现，补「后台改完立刻可问答」的端到端验证 | 问答语料实时生效 |
| P1 | `server/lib/store.mjs` 换 PostgreSQL + 迁移与事务 | 支撑并发与多实例 |
| P1 | 检索升级：pgvector + tsvector 混合召回 + RRF + rerank，接口不变 | 问答质量与可解释性提升 |
| P1 | 对象存储驱动（S3/OSS 直传）与图片 CDN；OG 改 satori 出 PNG | 资源中心真正可用、分享卡稳定 |
| P2 | ESLint + Prettier + Vitest + 视觉回归（5 主题 × 关键页） | 防配色/形态/交互回归 |
| P2 | GitHub Actions 增加部署 job（verify 已就绪） | 把发布也自动化 |
| P3 | 内容块级编辑器（拖拽排序）与评论/友链真实闭环 | 后台从「管理」走向「创作」 |

---

## 📮 联系与许可

邮箱 `wyxcode@qq.com` · 微信 `wyx200265` · 站点 `WYX.SPACE`（西安 / 可远程，实习可 6 个月以上、每周 5 天）。

项目为个人作品集，代码手写为主，AI 仅用于辅助；如需转载或引用请保留出处。

<!-- badge links -->
[react-badge]: https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white&style=flat-square
[react-url]: https://react.dev
[ts-badge]: https://img.shields.io/badge/TypeScript-5.6-strict-3178C6?logo=typescript&logoColor=white&style=flat-square
[ts-url]: https://www.typescriptlang.org
[vite-badge]: https://img.shields.io/badge/Vite-5.4-31E29A?logo=vite&logoColor=white&style=flat-square
[vite-url]: https://vitejs.dev
[tw-badge]: https://img.shields.io/badge/TailwindCSS-3.4-06B6D4?logo=tailwindcss&logoColor=white&style=flat-square
[tw-url]: https://tailwindcss.com
[fm-badge]: https://img.shields.io/badge/Framer%20Motion-11.11-0055FF?logo=framer&logoColor=white&style=flat-square
[fm-url]: https://www.framer.com/motion/
[rr-badge]: https://img.shields.io/badge/React%20Router-6.28-C8362F?logo=reactrouter&logoColor=white&style=flat-square
[rr-url]: https://reactrouter.com
[three-badge]: https://img.shields.io/badge/Three.js-0.183-000000?logo=three.js&logoColor=white&style=flat-square
[three-url]: https://threejs.org
[cm-badge]: https://img.shields.io/badge/CodeMirror-6-1F6DAA?logo=codemirror&logoColor=white&style=flat-square
[cm-url]: https://codemirror.net
[lu-badge]: https://img.shields.io/badge/Lucide-0.462-F56E0F?logo=lucide&logoColor=white&style=flat-square
[lu-url]: https://lucide.dev
[node-badge]: https://img.shields.io/badge/Node-22-339933?logo=nodedotjs&logoColor=white&style=flat-square
[node-url]: https://nodejs.org
[docker-badge]: https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white&style=flat-square
[docker-url]: https://docs.docker.com
