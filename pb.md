# WYX.SPACE 后续开发计划（pb）

> 文档版本：v1.0  
> 编制日期：2026-11-27  
> 文档性质：项目现状分析 + 后续新增功能开发计划  
> 分析依据：`README.md`、`doc/PRD.md`、`doc/TSD.md`、`doc/plan/数据库.md`、`doc/分析/fx.md`、`doc/分析/fx1.md`、`doc/分析/fx2.md`、`fx-completion-report.md`、当前工作区源码与最近提交记录  
> 验证边界：本次为静态代码与文档分析，未读取 `.env`，未读取 `server/data` 运行时业务数据，未调用外部模型 / ASR / TTS / 对象存储，未验证线上部署。文中结论均可回溯到代码或文档，不把推测写成事实。

---

## 0. 一页结论

### 0.1 总体判断

WYX.SPACE 已经从「个人主页模板」成长为**功能密度很高的个人品牌系统**：前台有 5 套主题、AI 知识库、长文阅读器、AI 分身、生活频道、留言与友链；后台有 8 大区块 23 个 Tab；服务端有真实的内容状态机、RBAC、留言审核、文件直传、分享短链、埋点、备份、OpenAPI 与 AI 网关。

当前项目的主要矛盾已经不是「缺页面」，而是以下四件事：

1. **数据真源尚未收口**：页面仍直接 `import src/data/*`，启动期水合只是过渡方案，「后台改 → 前台生效」还没有做到全量、可解释、可测试。
2. **结构性上限已经出现**：JSON 文件 + 单进程 + 进程内限流 / 配额 / 任务，能支撑单机小流量，但不支持多实例、事务、复杂查询与持久任务。
3. **工程门禁不完整**：有 build / data / contrast / budget / api / eval 脚本，但没有 ESLint、Prettier、单元测试、组件测试、E2E 与可访问性自动化。
4. **产品主线出现偏移**：PRD 的核心是「简历 + 作品集 + 博客 + AI」，但前台简历页已下线，默认入口改为百宝箱；求职作品集的叙事被削弱，需要明确「恢复简历 / 作品集」还是「彻底转向 AI 知识库 + 数字人」。

### 0.2 计划主线

后续开发按四条主线推进，不按「继续加页面」推进：

| 主线 | 目标 | 说明 |
|---|---|---|
| 可信 | 后台写的、前台看的、看板显示的、AI 回答的，必须是同一份真源 | 单一真源、数据库、契约测试、可观测 |
| 可运营 | 内容能发布、能审核、能通知、能搜索、能备份、能回滚 | 发布流水线、评论、搜索、通知、媒体中心 |
| 差异化 | AI 不只是聊天框，而是阅读、写作、求职、数字人四条可演示能力 | AI 阅读助手、AI 写作助手、JD 匹配、数字人 2.0 |
| 可扩展 | 从单机个人站演进为可多实例、可模板化、可嵌入的个人品牌基础设施 | PostgreSQL、Redis、对象存储、任务队列、主题工作室 |

### 0.3 优先级口径

| 优先级 | 定义 | 判断标准 |
|---|---|---|
| P0 | 上线前必须完成 | 不做会导致「承诺与实现不一致」、安全不可接受、核心体验不可用 |
| P1 | 上线后一个迭代内必须完成 | 不做会让运营效率低、内容不可治理、AI 能力无法形成差异化 |
| P2 | 增强项 | 有明显价值，但不阻塞主线；可在 P0/P1 稳定后推进 |
| P3 | 探索 / 商业化 | 需要额外资源、账号、运维体系或商业验证 |

---

## 1. 项目现状全面分析

### 1.1 产品与内容现状

| 维度 | 现状 | 证据 / 说明 |
|---|---|---|
| 产品定位 | 简历 + 作品集 + 博客 + 生活记录 + 管理后台 + 自建 API | `README.md` |
| 前台频道 | 首页、AI 分身、AI 知识库、百宝箱、资源中心、朋友圈、旅拍、恋爱记录、音乐盒、自媒体矩阵、留言墙、友链 | `src/App.tsx`、`src/data/nav.ts` |
| 前台页面数 | 实际 13 个页面 + 3 条频道重定向；不含已下线的简历页 | `src/App.tsx`；`nav.ts` 注释「原简历页已下线」 |
| 后台 | 8 大区块 23 个 Tab：总览、看板、内容、简历、文件、审核、AI 配置、个人中心、系统设置 | `src/admin/AdminShell.tsx` |
| 内容体量 | 6 篇长文、7 个项目、16 项荣誉、3 项研究 / 专利、9 条资源（5 条可下载）、11 座城市旅拍、恋爱记录 | `README.md`、`src/data/*` |
| 真实媒体 | 工作区已新增 `public/images/旅行/*` 等照片；但 `src/data/media.ts` 的 `mediaCatalog` 仍为空 | `git status`、`src/data/media.ts` |
| 音频 | 音乐盒仍以模拟播放为主，真实音频清单未接入 | `src/services/audio.ts`、`README.md` |
| 简历 | 前台 `/work/resume` 已下线；后台简历管理仍保留解析 / 模块 / 版本三 Tab | `src/App.tsx`、`nav.ts`、`AdminShell.tsx` |
| 文章评论 | 阅读页底部评论区仅写本机 localStorage，明确标注 `LOCAL ONLY` | `src/pages/Reader.tsx` |
| 留言 | 已服务端化：提交 → 待审 → 公开墙，支持点赞、举报、审核 | `server/routes/guestbook.mjs` |
| 搜索 | 标题 / 描述级搜索，支持归一化、同义词、高亮、最近搜索；正文级片段未做 | `src/lib/search.ts`、`doc/分析/fx2.md` |

### 1.2 技术架构现状

| 层 | 现状 | 说明 |
|---|---|---|
| 前端 | React 18 + TypeScript strict + Vite 5 + Tailwind + framer-motion + zustand | 路由级懒加载、5 套主题、PWA 壳 |
| 前端数据 | `src/data/*` 静态常量 + `src/services/hydrate.ts` 启动期原地替换 | 页面仍直接 import，单一真源未完成 |
| 后台 | 自研 UI + CodeMirror 6 Markdown 编辑器 + Section[] 双向转换 | 支持预览、KaTeX、图片上传、草稿、乐观锁 |
| 服务端 | Node 22 + `node:http`，零第三方依赖 | 单进程、内存限流 / 配额 / 幂等、JSON 原子写 |
| 数据存储 | 12 个 JSON store：content / users / sessions / guestbook / files / analytics / ai / jobs / audit / settings / resume | `server/lib/store.mjs` |
| AI 助手 | 服务端 OpenAI 兼容网关 + BM25 检索 + SSE + 引用 + 缓存 + 配额 + Prompt 版本 | 无密钥时降级为检索回答 |
| AI 分身 | 聊天 / ASR / TTS / 声音复刻 / 形象生成 / Live2D / 分享 | 已迁到服务端网关，浏览器不再持有供应商密钥 |
| 文件 | 签名直传、公开 / 私密、回收站、分享短链、密码、过期、Range | 本地磁盘，对象存储未接 |
| 埋点 | 页面 / AI / 停留时长、IP 哈希、7 / 30 天聚合、CSV 导出 | 设备分布 / 阅读深度仍是示意 |
| 工程 | build / gen:seo / prerender / check:* / check:api / eval:ai / verify | 无 lint、无 test、无 E2E |
| 部署 | Docker 只容器化 API；前端静态托管 + Nginx 反代 | 单实例，未验证多实例 |

### 1.3 已落地能力矩阵

| 能力 | 状态 | 备注 |
|---|---|---|
| 5 套主题 + 令牌系统 + 防闪烁 + 打印回落 | 已落地 | 对比度门禁 5×5 |
| 路由级懒加载 + 预渲染 + sitemap / RSS | 已落地 | 9 个静态页 + 6 张文章 OG（SVG） |
| 内容状态机 + 乐观锁 + 审计 | 已落地 | `draft → pending → published → hidden` |
| RBAC + HttpOnly Cookie + 登录限流 | 已落地 | admin / editor |
| 留言审核 + 点赞 + 举报 | 已落地 | 举报已做 IP 去重 |
| 文件签名直传 + 分享短链 | 已落地 | 本地存储驱动 |
| 后台 23 Tab 真实化 | 大部分已落地 | 少数按钮明确标注未接入 |
| Markdown 编辑器 + Section[] 双向转换 | 已落地 | 最近提交 `320e591` |
| AI 助手 SSE + 引用 + 缓存 + 配额 | 已落地 | 无模型密钥时检索降级 |
| 数字人服务端网关 | 已落地 | 聊天 / TTS / STT / 形象生成 |
| 备份 / 恢复 / 配置导入导出 | 已落地 | 备份默认脱敏，未加密 |
| 埋点看板 | 基本已落地 | 设备 / 阅读深度仍示意 |
| PWA 离线壳 | 已落地 | 图标仍为 SVG |
| ESLint / Prettier / Vitest / Playwright | 未落地 | `package.json` 无依赖与脚本 |
| PostgreSQL / Redis / 对象存储 / 队列 | 未落地 | 结构性改造 |

### 1.4 关键缺口与技术债

| 编号 | 问题 | 代码事实 | 影响 | 对应计划 |
|---|---|---|---|---|
| G-01 | 前台单一真源未完成 | 页面直接 `import @/data/*`；`hydrate.ts` 启动期原地替换 | 后台改完需刷新；空 / 失败状态难解释；构建混合导入 | B-01 |
| G-02 | 没有标准测试体系 | `package.json` 只有构建 / 脚本；CI 只跑脚本 | 主题、移动端、编辑器、AI 流式无回归保护 | B-03 |
| G-03 | 没有 lint / format | 无 ESLint / Prettier 依赖与脚本 | 代码风格漂移，历史 `any` / 调试日志可能回流 | B-03 |
| G-04 | JSON + 单进程上限 | 12 个 JSON store；限流 / 配额 / 幂等在内存 | 不支持多实例、事务、复杂查询、持久任务 | B-11、B-15、B-16 |
| G-05 | 任务队列不可恢复 | `server/routes/system.mjs` 用 `setImmediate` | 重启丢 running 任务；长任务占用 API 进程 | B-15 |
| G-06 | 对象存储未接 | `STORAGE_DRIVER=local`；上传落本地磁盘 | 无法 CDN、无法多实例共享、容量受限 | B-10 |
| G-07 | 搜索只有标题级 | `src/lib/search.ts` 只做标题 / 描述 / 同义词 | 长文正文难被发现；搜索体验弱于内容体量 | B-08 |
| G-08 | 文章评论仅本机 | `Reader.tsx` 评论区 `LOCAL ONLY` | 访客评论互不可见，无法形成内容互动 | B-07 |
| G-09 | 简历页下线 | `nav.ts` 注释「原简历页已下线」 | 求职作品集核心入口缺失，PRD 叙事断裂 | B-06 |
| G-10 | 图片已上传但未登记 | `public/images/旅行/*` 存在；`mediaCatalog = {}` | 页面可能仍走 Plate；没有压缩 / 尺寸 / alt 治理 | B-05 |
| G-11 | 音频缺失 | `services/audio.ts` 未配置真实源 | 音乐盒仍是模拟播放 | B-05 |
| G-12 | OG 仍为 SVG | `scripts/prerender.mjs` 注释 | 部分平台不识别分享卡 | B-13 |
| G-13 | PWA 图标仍为 SVG | `public/site.webmanifest` | Lighthouse 可安装性提示 | B-13 |
| G-14 | 字体未子集化 | `index.html` 多字族加载 | 首屏字体请求偏多 | B-13 |
| G-15 | 备份未加密、调度靠外部 | `adminx.mjs` 注释「需外部调度器」 | 备份外流风险；自动备份不可用 | B-22 |
| G-16 | SMTP / TOTP / OAuth 未接 | `/api/admin/capabilities` 返回 `available:false` | 通知、2FA、第三方登录缺失 | B-12、B-17 |
| G-17 | 多供应商 failover 不完整 | 当前只切换模型 ID，共用同一上游 / Key | 供应商故障时仍可能整体不可用 | S-05 / B-16 |
| G-18 | TTFT / P95 / 错误追踪缺失 | 只有均值、成功率、token 成本 | 线上问题难定位，AI 体验无量化 | B-04 |
| G-19 | 反馈审阅 UI 未做 | 后端 `/api/ai/feedback` 已就绪 | 负反馈无法进入评测闭环 | S-02 / B-18 |
| G-20 | 无内容版本对比 / 定时发布 | 有版本号与审计，无 revision diff / 定时任务 | 发布风险高，运营不灵活 | B-09 |

### 1.5 与 PRD / README 的偏差

| 项 | PRD / README 口径 | 当前代码事实 | 处理建议 |
|---|---|---|---|
| 简历页 | PRD 将「作品-简历」列为 P0 | 前台简历页已下线，后台简历管理仍在 | 先确认产品主线，再决定恢复 `/work/resume` 或明确转向 |
| 后端 | PRD 目标 Python 3.11 + FastAPI + PostgreSQL | 现状 Node 零依赖 + JSON | 保留 OpenAPI 契约，按阶段迁移；不要一次性重写 |
| 数据库 | TSD 建议 SQLite → PostgreSQL | 仍为 JSON | 先 SQLite（零依赖）再 PostgreSQL（多实例） |
| 页面数量 | README 写 15 个前台页面 | 实际 13 个页面 + 3 条重定向 | 更新 README，避免指标漂移 |
| 媒体 | README 写「真实媒体尚未接入」 | 工作区已新增旅行照片，但未登记 | 先完成 `mediaCatalog` 登记与压缩，再更新文案 |
| 文章编辑 | fx2 记录「正文块编辑器未接入」 | 最新提交已接 Markdown 编辑器 | 以最新代码为准，补发布前检查与版本对比 |
| AI 分身 | README 早期未展开 | 已有服务端网关、声音 / 形象 / Live2D / 分享 | 补充 README 与 PRD 的 AI 分身章节 |

### 1.6 现状判断

- **展示层成熟度**：高。主题、动效、阅读体验、后台信息架构都达到可对外展示的水平。
- **真实能力成熟度**：中高。内容、留言、文件、埋点、备份、AI 助手已有真实后端，不是空壳。
- **生产就绪度**：中。安全基线大部分已收口，但测试、可观测、数据库、对象存储、任务队列仍是缺口。
- **产品一致性**：中。PRD 的简历主线与当前前台导航不一致，需要一次产品决策。
- **下一步价值**：不在「再加一个页面」，而在「把已有承诺兑现 + 用 AI 形成可演示的差异化」。

---

## 2. 计划原则

| 原则 | 说明 |
|---|---|
| 先可信，再增长 | 数据真源、测试、可观测、数据库优先于新页面与新主题 |
| 先闭环，再扩展 | 评论、搜索、发布、通知、媒体先形成闭环，再做多租户 / 主题市场 |
| 保持诚实降级 | 未接入的能力必须禁用并说明原因，不弹「已保存 / 已发布」的假成功 |
| 契约优先 | 接口、类型、OpenAPI、迁移脚本先定，再改实现 |
| 渐进替换 | JSON → SQLite → PostgreSQL；Node → FastAPI 可按契约并行，不一次性重写 |
| 成本可控 | AI 功能必须带配额、缓存、预算、降级与评测，不裸调模型 |
| 移动端与无障碍不后置 | 新功能默认覆盖 375px、键盘操作、`prefers-reduced-motion` |
| 一条功能一条验收 | 每个条目必须有输入、输出、验收标准与回滚方案 |

---

## 3. 必备功能开发计划

> 说明：必备功能指「不做会影响上线可信度、内容运营或核心求职表达」的能力。  
> 表中「现状 / 缺口」用于区分「新增」与「补完」，不把已有能力重复算作新增。

### 3.1 P0：上线前必须完成

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| B-01 | 前台单一真源与内容缓存层 | 页面直接 import `src/data`；水合是过渡 | 路由、内容域、缓存失效事件 | 统一 `useContent(domain)` / 领域 store；加载 / 空 / 错误三态；水合后无布局跳动 | React 18 + TS + zustand + `services/content.ts` | P0 | `src/pages/**` 无 `@/data` 直接 import；后台改完刷新即生效；空集合能覆盖本地种子；接口失败有明确来源标识 |
| B-02 | 生产配置与安全收口 | 部分安全项已做，仍需上线核对 | `.env`、域名、CORS、Cookie、CSP、备份策略 | 上线配置清单、启动自检、危险配置拒绝启动 | Node `env.mjs` + Nginx + Docker | P0 | 默认口令 / 通配 CORS / `COOKIE_SECURE=0` 在 production 下拒绝启动；CSP 无 `unsafe-inline`；备份默认脱敏 |
| B-03 | 测试与代码质量体系 | 无 lint / test / E2E | 业务代码、关键路径、主题矩阵 | ESLint / Prettier 配置；Vitest 单测；Playwright E2E；axe 可访问性检查；CI 门禁 | ESLint + Prettier + Vitest + Testing Library + Playwright + axe-core | P0 | `npm run lint`、`npm run test`、`npm run e2e` 可执行；核心服务覆盖率 ≥ 70%；5 主题 × 关键页 E2E 通过；CI 全绿 |
| B-04 | 可观测性与告警 | 只有均值 / 成功率 / token 成本 | 请求、AI 调用、任务、错误事件 | 结构化日志、请求 ID、TTFT / P95 / 5xx / 慢请求指标、错误追踪、告警规则 | Node 日志 + Prometheus 文本端点 / OpenTelemetry（可选）+ Sentry（可选） | P0 | `/metrics` 可抓取；AI 首 token P95、5xx 率、慢请求可看；错误带 requestId；阈值告警可配置 |
| B-05 | 媒体资产管线 | 图片已部分上传但未登记；音频缺失 | 原始图片 / 音频、alt、版权、分类 | AVIF / WebP / 缩略图 / LQIP；`media_assets` 记录；音频 manifest；OG PNG | `SmartImage` + 构建期 sharp / 自研编码 + `media.ts` + 对象存储 | P0 | 旅行 / 朋友圈出现真实图；无布局抖动；LCP 图 `eager`；alt / 版权完整；音乐盒有真实音频或明确「试听暂缺」 |
| B-06 | 简历 / 作品集入口恢复 | `/work/resume` 已下线，后台简历管理仍在 | 简历模块、版本、项目案例、打印配置 | `/work/resume` 页面；版本切换；打印 / PDF；项目 case study 入口 | React + `services/content.ts` + `resume` store + 预渲染 | P0 | 导航可进入简历；打印预览不截断；版本可切换；移动端可用；与后台简历模块同源 |
| B-07 | 文章评论服务端闭环 | 评论区仅本机 `LOCAL ONLY` | 文章 id、昵称、内容、邮箱可选、颜色 | 待审评论、审核队列、公开评论、点赞 / 举报、通知 | React + `/api/comments` + SQLite / JSON + 审核规则 | P0 | 提交进 pending；公开页只显示 published；后台可通过 / 拒绝 / 删除；点赞按 IP 去重；与留言审核体验一致 |
| B-08 | 全站全文搜索 | 只有标题 / 描述级搜索 | 查询词、内容域、分页、过滤 | 跨文章 / 项目 / 简历 / 资源的正文命中、片段高亮、空结果引导、搜索日志 | SQLite FTS5（阶段一）/ PostgreSQL tsvector（阶段二）+ 前端搜索面板 | P0 | 正文关键词可命中；片段高亮；同义词仍有效；P95 < 200ms；空结果有建议；搜索不返回草稿 |
| B-09 | 内容发布流水线 | 有状态机与乐观锁，缺定时发布 / 版本对比 / 预览 / 发布检查 | 草稿、定时时间、预览请求、检查规则 | revision diff、预览 token / URL、定时发布任务、发布检查报告 | React + `content_revisions` + worker + 签名预览 token | P0 | 可查看版本 diff；可生成仅自己可看的预览链接；可定时发布；空章节 / 坏链 / 图片缺失会拦截或警告 |
| B-13 | SEO / PWA 补完 | sitemap / RSS 已有；OG 为 SVG、PWA 图标为 SVG、字体未子集化 | 内容、站点配置、构建产物 | PNG OG、PNG PWA 图标、动态 sitemap、Search Console 推送、字体子集化 | `scripts/prerender.mjs` + satori / resvg（或自研 PNG 编码）+ `site.webmanifest` + 字体子集工具 | P0 | 分享卡为 PNG；PWA 可安装且 Lighthouse 无格式警告；sitemap 与内容一致；字体请求减少；LCP 不退化 |

### 3.2 P1：上线后一个迭代内完成

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| B-10 | 对象存储与文件中心升级 | 本地磁盘；无 CDN、无缩略图、无引用计数 | 文件、分类、可见性、访问策略 | 签名直传、S3 / OSS 兼容驱动、缩略图、断点续传、引用计数、分享短链 | S3 / OSS / R2 + SigV4 签名 + 图片处理 + CDN | P1 | 上传不经过 API 进程；多实例可共享；缩略图自动生成；删除前检查引用；分享可撤销 / 过期 |
| B-11 | 数据库迁移（SQLite 先行） | JSON 12 store；无事务 / 唯一约束 / 索引 | JSON 快照、表结构、迁移脚本 | SQLite 表、迁移日志、回滚点、双写 / 影子读校验 | Node 22 `node:sqlite` + SQL 迁移脚本 + 仓储接口 | P1 | 账户 / 会话 / 审计 / 内容 / 评论 / 搜索先落库；迁移可回滚；双写校验一致；API 契约不变 |
| B-12 | 通知中心 | 无站内通知；SMTP 未接 | 审核结果、评论回复、系统告警、订阅事件 | 站内通知、未读计数、邮件通知（可选）、通知偏好 | `notifications` 表 + 前端通知中心 + SMTP / Resend / SES | P1 | 审核通过 / 拒绝有通知；评论回复有通知；邮件可关闭；未读数准确；通知不泄露隐私 |
| B-14 | API 契约与文档 | OpenAPI 运行时生成；无文档页 / SDK / 版本策略 | 路由、类型、错误码 | OpenAPI 3.1 文档页、契约测试、TypeScript SDK、`/api/v1` 兼容策略 | OpenAPI + `check-contract.mjs` + 类型生成 | P1 | `/api/docs` 可浏览；契约测试拦截字段漂移；前端类型与服务端一致；破坏性变更走版本 |
| B-15 | 任务队列与 worker | `setImmediate`，重启丢任务 | 任务类型、载荷、重试策略 | `queued / running / completed / dead`；worker 心跳；重试退避；死信重放；定时任务 | SQLite 任务表 + 独立 worker 进程（阶段一）；Redis / BullMQ（阶段二） | P1 | 重启后任务可恢复或明确失败；死信可重放；定时发布 / 备份 / 索引重建走队列；API 进程不被长任务阻塞 |
| B-17 | 账号安全增强 | 有改密 / 会话撤销；无 2FA / 邮箱验证 / OAuth | TOTP、邮箱、OAuth 回调、恢复码 | TOTP 绑定 / 验证 / 恢复码；邮箱验证；OAuth 登录；会话设备列表 | Node `crypto` 自研 TOTP（零依赖）+ qrcode + SMTP / OAuth 2.0 | P1 | 可开启 / 关闭 2FA；恢复码一次性；邮箱验证可重发；OAuth 登录不创建重复账号；异常登录有提醒 |
| B-18 | 内容治理升级 | 有敏感词 / 举报 / 审核；缺证据链 / 申诉 / AI 预审 | 举报、内容、规则、审核动作 | 风险分、审核证据、申诉、批量操作、AI 预审建议 | 审核规则 + AI 分类（可选）+ 审计 | P1 | 举报有证据与时间线；误伤可恢复；批量审核幂等；AI 预审只给建议不自动下墙 |
| B-22 | 备份自动化与加密 | 备份需外部 cron；默认明文 | 备份计划、密钥、保留策略 | 加密快照、定时备份、保留 / 清理、恢复演练报告 | worker + AES-256-GCM + 对象存储 | P1 | 可按计划自动备份；备份加密；保留策略生效；恢复演练可复现；备份不含会话 / 邮箱明文 |

### 3.3 P2：规模化与可维护性

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| B-16 | 多实例基础设施 | 限流 / 配额 / 幂等 / 签名在内存 | 多实例配置、共享存储 | Redis 限流 / 配额 / 幂等；PostgreSQL；对象存储；会话共享 | Redis + PostgreSQL + 对象存储 | P2 | 两实例并发写一致；限流跨实例生效；重启不重置配额；部署文档完整 |
| B-19 | 数据导出 / 迁移工具 | 有 JSON 备份；无 JSON ↔ DB 双向工具 | JSON / SQLite / PostgreSQL | 全量导出包、导入校验、迁移报告、回滚脚本 | Node 脚本 + SQL + 校验和 | P2 | 导出可离线恢复；导入前校验 schema；迁移报告含条数 / 失败项；回滚可执行 |
| B-20 | 国际化 | 无 i18n | 语言包、内容双语字段、路由 | 中 / 英切换、`hreflang`、双语 SEO、语言持久化 | 自研轻量 i18n 或 react-i18next + 内容字段 | P2 | 中英可切换；刷新保持；SEO 有 `hreflang`；页面无硬编码中文遗漏（白名单除外） |
| B-21 | FastAPI 等价实现（按 PRD 目标） | 现状 Node；PRD 目标 FastAPI | OpenAPI、现有路由、数据模型 | FastAPI  routers / services / Pydantic 模型；契约对比报告 | Python 3.11 + FastAPI + SQLAlchemy + Alembic | P2 | 与 Node 实现契约一致；双跑对比通过；可灰度切换；回滚方案明确 |

---

## 4. 特色功能开发计划

> 特色功能的目标不是「多一个聊天框」，而是形成三条可演示、可衡量、可讲述的差异化能力：**AI 阅读 / 写作**、**AI 求职**、**数字人**。

### 4.1 P1：差异化起步

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| S-01 | AI 阅读助手 2.0 | 现有助手是浮窗问答 + 文章上下文 | 选中文本、当前文章 / 小节、问题 | 解释 / 翻译 / 摘要 / 引用 / 朗读；跨文章会话；追问建议 | React Selection API + SSE + RAG + TTS | P1 | 选中文本可提问；回答带小节引用；可朗读；会话可恢复；关闭即停止流 |
| S-02 | AI 写作助手 | 编辑器只有 Markdown 编辑与预览 | 草稿、标题、摘要、关键词、目标读者 | 续写、润色、摘要、标签、SEO 建议、事实核查提示 | CodeMirror + LLM 网关 + Prompt 场景 + 异步任务 | P1 | 编辑器内可调用；建议可采纳 / 忽略；不覆盖原文；生成结果有来源或明确「模型生成」 |
| S-03 | 语义搜索与混合检索 | 只有 BM25 + 标题级搜索 | 查询、内容块、向量 | BM25 + 向量 + RRF + rerank；引用片段；分数可解释 | pgvector + embedding API + RRF + rerank | P1 | HitRate@5 ≥ 0.9；MRR ≥ 0.75；引用 ≤ 3 条且不重复；无向量时自动回落 BM25 |
| S-04 | 简历 JD 匹配与岗位定制 | 简历解析是本地规则；无 JD 匹配 | JD 文本、简历版本、项目库 | 匹配分、能力缺口、定制简历、面试问题、投递建议 | LLM + 结构化抽取 + 简历版本 | P1 | 上传 JD 产出匹配报告；可生成定制版本；低置信字段高亮；不编造经历 |
| S-05 | 数字人 2.0 | 已有聊天 / 声音 / 形象 / 分享；资产与记忆仍偏本地 | 声音、形象、人设、会话 | 服务端资产、长期记忆摘要、分享短链、嵌入 widget、配额 | 对象存储 + 会话摘要 + RAG + iframe / postMessage | P1 | 资产跨设备可用；分享链接可撤销 / 过期；嵌入组件可配置；访客配额生效 |

### 4.2 P2：体验与内容增值

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| S-06 | 语音播客 | 文章只有文字；TTS 已存在 | 文章、音色、章节 | 文章音频、Podcast RSS、播放器、字幕 | TTS + 音频存储 + RSS | P2 | 每篇文章可生成音频；RSS 可订阅；播放器支持进度 / 倍速；无音频时明确标注 |
| S-07 | AI 内容流水线 | 发布后需手工写摘要 / 标签 / OG | 新发布内容 | 自动摘要、标签、OG 文案、多语言草稿、相关推荐 | 队列 + LLM + 图像生成 / 模板 | P2 | 发布后异步生成；人工可改；失败不阻塞发布；生成结果标注来源 |
| S-08 | Agent 工具箱 | 无 tools / tool_calls / 权限系统 | 自然语言指令、站点数据 | 工具调用计划、只读结果、审计记录 | LLM function calling + 工具白名单 + 只读 API | P2 | 只能调用白名单只读工具；每次调用有审计；越权请求被拒绝；结果可复现 |
| S-09 | 多模态问答 | 图片只作为本地附件，不发送模型 | 图片 / 截图 / PDF | OCR、界面理解、引用、结构化字段 | 多模态模型 + 文件预处理 | P2 | 可对截图提问；PDF 简历可结构化；图片不上传到第三方前明确告知；失败可降级 |
| S-10 | 个性化首页与推荐 | 首页是固定叙事 | 本地阅读历史、标签、项目 | 个性化区块、推荐理由、隐私开关 | localStorage + 标签匹配 + 可选向量 | P2 | 不登录也能个性化；可一键清除；推荐有理由；不牺牲首屏性能 |
| S-11 | 年度报告 / 数据故事 | 有埋点与内容，无年度总结 | 年度埋点、内容、项目、AI 使用 | 年度报告页、分享卡、数据故事 | 聚合 SQL + 可视化 + OG | P2 | 报告数据可追溯；可分享；移动端可读；无数据时不伪造 |
| S-12 | 主题工作室与主题市场 | 5 套内置主题；无自定义 / 导入导出 | 主题令牌 JSON、预览配置 | 实时预览、导出 / 导入、主题市场条目 | CSS 变量 + 令牌校验 + 主题包 | P2 | 自定义主题可保存；导入前校验；对比度门禁通过；不破坏现有 5 套主题 |

### 4.3 P3：平台化与商业化探索

| 编号 | 功能 | 现状 / 缺口 | 输入 | 输出 | 技术栈 | 优先级 | 验收标准 |
|---|---|---|---|---|---|---|---|
| S-13 | 可嵌入 AI 名片 | 数字人仅站内 | 站点配置、人设、主题 | iframe / widget、postMessage API、配额 | iframe + 签名 + CORS + 配额 | P3 | 可嵌入外部站点；可配置主题；配额与来源校验；不泄露密钥 |
| S-14 | 内容 A/B 测试 | 无 | 标题 / 摘要变体、目标指标 | 曝光、点击、转化、胜出变体 | 埋点 + 分流 + 统计 | P3 | 分流稳定；指标可比较；胜出可一键启用；不伤害 SEO |
| S-15 | 多租户 / 模板市场 | 单租户个人站 | 租户、模板、计费 | 多租户隔离、模板市场、订阅 / 授权 | PostgreSQL 多租户 + 对象存储 + 计费 | P3 | 租户数据隔离；模板可复用；计费可追溯；自托管授权可交付 |

---

## 5. 阶段路线图

> 不写具体工期，按依赖与退出标准推进。每个阶段结束必须重跑 `npm run verify`，并更新本文件的状态列。

| 阶段 | 目标 | 包含条目 | 退出标准 | 依赖 |
|---|---|---|---|---|
| A：上线可信 | 让「后台写的、前台看的、AI 答的」一致且可验证 | B-01、B-02、B-03、B-04、B-05、B-06、B-07、B-08、B-09、B-13 | 单一真源迁移完成；测试 / lint / E2E 进 CI；媒体真实可用；简历入口恢复；评论闭环；正文搜索可用；发布流水线可用；SEO / PWA 补完 | 无 |
| B：运营闭环 | 让内容、文件、通知、备份、账号形成可运营闭环 | B-10、B-11、B-12、B-14、B-15、B-17、B-18、B-22 | 对象存储可用；SQLite 迁移完成；通知可用；API 文档 / 契约测试可用；任务可恢复；2FA / 邮箱验证可用；内容治理有证据链；备份自动加密 | A |
| C：AI 差异化 | 形成 AI 阅读、写作、求职、数字人四条可演示能力 | S-01、S-02、S-03、S-04、S-05 | 选中文本提问可用；编辑器 AI 可用；混合检索达标；JD 匹配可用；数字人资产 / 分享 / 嵌入可用 | B（至少 B-11、B-15） |
| D：平台化 | 从单机个人站走向可多实例、可模板化 | S-06 ~ S-15、B-16、B-19、B-20、B-21 | 多实例一致；导出 / 迁移可演练；国际化可用；播客 / Agent / 多模态 / 年度报告 / 主题工作室按优先级交付 | C |

### 5.1 建议的推进顺序（按依赖）

1. **先做 B-01 + B-03**：没有真源与测试，后续所有功能都会反复返工。
2. **再做 B-05 + B-06 + B-07 + B-08**：媒体、简历、评论、搜索是内容与求职体验的四块基石。
3. **然后 B-09 + B-13**：发布流水线与 SEO / PWA 补完，让内容运营与分发闭环。
4. **进入 B-11 + B-15**：SQLite 与任务队列是后续 AI 流水线、自动备份、定时发布的地基。
5. **再做 B-10 + B-12 + B-17 + B-18**：对象存储、通知、账号安全、内容治理。
6. **最后进入 C / D**：AI 差异化与平台化，不要与 P0 抢资源。

### 5.2 不建议现在做

| 事项 | 原因 |
|---|---|
| 继续新增前台页面 / 新主题 | 现有页面的数据真源、性能与测试尚未收口，新增会放大维护面 |
| 立即上多租户 / 模板市场 | 单租户的数据库、对象存储、计费都未稳定，过早平台化会拖垮主线 |
| 用更多 mock 替换展示型 mock | 会破坏项目目前最重要的「诚实」优势 |
| 一次性重写 FastAPI | 契约已收敛，应按 B-21 灰度替换，不要一次性重写 |
| 无评测地接向量检索 | 没有金标与阈值，无法判断是否真的变好 |

---

## 6. 验收与质量门禁

### 6.1 每阶段必跑

| 检查 | 命令 / 方式 | 通过标准 |
|---|---|---|
| 类型与构建 | `npm run build` | `tsc -b` 0 error；预渲染产物完整 |
| 数据门禁 | `npm run check:data` | 索引 / 正文 / 派生计数 / 种子同源一致 |
| 对比度 | `npm run check:contrast` | 5 套主题 × 5 条规则通过 |
| 包体预算 | `npm run check:budget` | 入口 ≤ 45 kB gzip；CSS ≤ 26 kB gzip；页面 chunk ≤ 50 kB |
| Markdown | `npm run check:markdown` | 转换用例通过 |
| API 契约 | `check-api.mjs` | 鉴权、RBAC、状态机、文件、AI、备份、评论 / 搜索新增用例通过 |
| AI 评测 | `eval:ai.mjs` | HitRate@5 ≥ 0.85；MRR ≥ 0.65；引用正确率 ≥ 0.9；注入拦截 100% |
| 全量 | `npm run verify` | 以上全部通过 |

### 6.2 新增门禁

| 门禁 | 做法 | 拦截问题 |
|---|---|---|
| Lint / Format | `npm run lint` / `npm run format:check` | 风格漂移、未使用变量、危险模式 |
| 单元测试 | Vitest + Testing Library | store / hydrate / SSE 状态机 / 分享白名单 / 迁移脚本 |
| E2E | Playwright：5 主题 × 首页 / 阅读 / 简历 / 后台登录 / AI 分身 / 移动底栏 | 主题、交互、移动端回归 |
| 可访问性 | axe-core + 键盘走查 | 焦点陷阱、`aria-*`、对比度、跳转主内容 |
| 契约测试 | `check-contract.mjs` | 前后端字段漂移 |
| 迁移演练 | JSON → SQLite → 回滚 | 数据丢失、字段错位 |
| 安全扫描 | `npm audit` + 依赖许可检查 + 启动配置检查 | 已知漏洞、默认口令、通配 CORS |
| 性能 | Lighthouse / Web Vitals | LCP、CLS、INP、首屏字体请求 |
| 数据隐私 | 备份脱敏用例 + 日志扫描 | 邮箱、IP、会话、密钥泄漏 |

### 6.3 完成定义（DoD）

- 功能有明确的输入、输出、验收标准与回滚方案。
- 新增接口进 OpenAPI，错误码沿用统一错误体。
- 写操作有审计；敏感字段不入日志。
- 移动端 375px 无横向滚动，触控目标 ≥ 44px。
- 键盘可完成核心操作；`prefers-reduced-motion` 有降级。
- 未接入能力必须禁用并说明原因，禁止假成功。
- 文档（README / PRD / TSD / pb）同步更新。
- `npm run verify` 与新增门禁全绿。

---

## 7. 风险、依赖与边界

| 风险 | 影响 | 对策 |
|---|---|---|
| 引入数据库 / Redis / 对象存储打破「零依赖」 | 运维复杂度上升，部署变重 | 分阶段：SQLite 先行；Redis / PostgreSQL 只在多实例阶段引入；保留 JSON 回滚 |
| 前端单一真源迁移工作量大 | 页面多、状态多，容易回归 | 按首页 → 阅读器 → 简历 → 生活 → 后台逐域迁移；每域补 E2E |
| 评论 / 留言合规风险 | 公开内容不可控 | 先审后发、举报、证据链、批量审核、申诉 |
| AI 成本失控 | 毛利被侵蚀 | 配额 + 月预算硬拦截 + 缓存 + 检索降级 + 评测 |
| 供应商锁定 / 故障 | AI 能力不可用 | 多供应商配置、failover、检索降级、明确来源角标 |
| 2FA 锁死 | 管理员无法登录 | 恢复码、备用管理员、紧急恢复流程 |
| 对象存储密钥泄漏 | 数据被读写 | 密钥只在服务端；短期签名；最小权限；审计 |
| 数据迁移丢失 | 内容 / 账号不可恢复 | 迁移前快照、双写 / 影子读、回滚脚本、演练 |
| 简历 / 作品集主线不清晰 | 功能投入分散 | 先完成第 8 节确认事项，再排 B-06 的页面形态 |
| 特色功能分散求职叙事 | 面试官看不懂主线 | 对外叙事收敛为「AI 阅读 / 写作 / 求职 / 数字人」四条，其他作为支撑 |

### 7.1 外部依赖清单

| 依赖 | 用途 | 是否必须 | 备注 |
|---|---|---|---|
| AI 供应商 Key | 全站助手 / 数字人 / 写作 / 匹配 | 必须 | 服务端环境变量，禁止 `VITE_` 前缀 |
| Embedding 供应商 | 语义搜索 / 向量检索 | 阶段 C 必须 | 可用同一供应商，需预算 |
| 对象存储账号 | 图片 / 音频 / 文件 / 备份 | 阶段 B 必须 | S3 / OSS / R2 均可 |
| SMTP / 邮件服务 | 通知 / 订阅 / 验证 | 阶段 B 可选 | 可先做站内通知 |
| Redis | 多实例限流 / 配额 / 队列 | 阶段 D 必须 | 单机可先用 SQLite |
| PostgreSQL | 多实例 / 事务 / pgvector | 阶段 D 必须 | 阶段 B 先用 SQLite |
| 域名 / HTTPS | Cookie、CSP、分享 | 上线必须 | 已有站点域名则复用 |

---

## 8. 待确认事项

> 以下事项会影响计划范围与优先级。未确认前，文档中的默认方案按「建议值」执行；确认后再更新本表与对应条目。

| 编号 | 待确认问题 | 当前默认 / 建议 | 影响 |
|---|---|---|---|
| Q-01 | 简历 / 作品集页是否恢复？还是彻底转向「AI 知识库 + 数字人」？ | 建议恢复 `/work/resume`，并新增项目 case study | 决定 B-06 的页面形态与导航结构 |
| Q-02 | 后端是否按 PRD 迁移 FastAPI？还是继续 Node，只换存储？ | 建议保留 Node 主线，FastAPI 作为 B-21 灰度分支 | 决定 B-21 的优先级与资源 |
| Q-03 | 数据库首选 SQLite 还是直接 PostgreSQL？ | 建议 SQLite 先行，PostgreSQL 在多实例阶段引入 | 决定 B-11 / B-16 的顺序 |
| Q-04 | 是否允许引入 Vitest / Playwright / ESLint / Prettier？ | 建议允许；这是 B-03 的前提 | 此前存在「不引入 vitest」的约束，需要明确是否解除 |
| Q-05 | 对象存储选型：本地 / S3 / OSS / R2？ | 建议 S3 兼容（R2 / OSS 均可） | 决定 B-10 的签名与 CDN 方案 |
| Q-06 | 是否需要邮件通知 / Newsletter？ | 建议先站内通知，邮件作为可选 | 决定 B-12 的范围 |
| Q-07 | 2FA / OAuth 是否上线前必须？ | 建议 2FA 为 P1，OAuth 为 P1 / P2 | 决定 B-17 的优先级 |
| Q-08 | 文章评论是否要做？还是只保留留言板？ | 建议做，与留言审核统一 | 决定 B-07 是否进入 P0 |
| Q-09 | 国际化范围：全站中英，还是仅简历 / 项目？ | 建议先做简历 / 项目，再扩展全站 | 决定 B-20 的范围 |
| Q-10 | 数字人是否公开给访客？配额与成本上限？ | 建议公开但强配额，默认每日限额 | 决定 S-05 的开放策略 |
| Q-11 | 是否接受多实例 / Redis / PostgreSQL 的运维复杂度？ | 建议在阶段 D 再引入 | 决定 B-16 的启动时机 |
| Q-12 | 主题工作室 / 多租户是否属于商业化目标？ | 建议作为 P3 探索 | 决定 S-12 / S-15 的投入 |
| Q-13 | 真实图片已放入 `public/images`，是否先完成登记与压缩？ | 建议立即做 B-05 的媒体登记子集 | 决定首页 / 旅拍是否能尽快用真实图 |
| Q-14 | P0 是否以「上线可信」为先，暂缓新页面 / 新主题？ | 建议是 | 决定资源分配与阶段 A 的范围 |

---

## 9. 附录

### 9.1 建议新增 / 调整的目录与文件

| 路径 | 用途 |
|---|---|
| `src/services/contentStore.ts` | 领域内容 store + 缓存 + 失效订阅 |
| `src/hooks/useContent.ts` | 页面统一数据入口 |
| `src/lib/i18n/*` | 语言包、语言切换、SEO `hreflang` |
| `src/admin/pages/CommentsPage.tsx` | 文章评论审核 |
| `src/admin/pages/NotificationsPage.tsx` | 站内通知中心 |
| `server/db/*` | SQLite / PostgreSQL 连接、迁移、仓储 |
| `server/lib/search.mjs` | FTS5 / tsvector 搜索 |
| `server/lib/notify.mjs` | 站内通知 + 邮件适配 |
| `server/lib/totp.mjs` | 零依赖 TOTP |
| `server/lib/storage/*` | 本地 / S3 / OSS 驱动 |
| `server/worker/*` | 持久任务 worker |
| `scripts/migrate-json-to-sqlite.mjs` | JSON → SQLite 迁移 |
| `scripts/check-contract.mjs` | 前后端契约测试 |
| `tests/unit/*` | Vitest 单测 |
| `tests/e2e/*` | Playwright E2E |
| `docs/adr/*` | 架构决策记录（数据库 / 存储 / 队列 / 后端） |

### 9.2 建议新增接口（草案）

| 方法 | 路径 | 用途 | 权限 |
|---|---|---|---|
| GET | `/api/search?q=&domain=&limit=` | 全站全文搜索 | 公开 |
| GET / POST | `/api/comments` | 文章评论列表 / 提交 | 公开 + 限流 |
| POST | `/api/comments/:id/approve` / `reject` | 评论审核 | admin / editor |
| POST | `/api/comments/:id/like` / `report` | 点赞 / 举报 | 公开 |
| GET | `/api/resume` | 公开简历模块 / 版本 | 公开 |
| POST | `/api/content/:domain/:id/preview` | 生成预览 token | admin / editor |
| POST | `/api/content/:domain/:id/schedule` | 定时发布 | admin / editor |
| GET | `/api/content/:domain/:id/revisions` | 版本列表 / diff | admin / editor |
| POST | `/api/media/sign` | 媒体直传签名 | admin / editor |
| GET | `/api/notifications` | 通知列表 / 未读数 | 会话 |
| POST | `/api/notifications/:id/read` | 标记已读 | 会话 |
| POST | `/api/auth/totp/setup` / `verify` | 2FA 绑定 / 验证 | 会话 |
| POST | `/api/auth/email/send` / `verify` | 邮箱验证 | 会话 |
| POST | `/api/ai/reading` | 选中文本解释 / 翻译 / 摘要 | 公开 + 配额 |
| POST | `/api/ai/writing` | 写作助手 | admin / editor |
| POST | `/api/ai/jd-match` | JD 匹配 | admin / editor |
| POST | `/api/agent/run` | Agent 工具调用 | admin / editor |
| POST | `/api/embed/token` | 嵌入组件 token | admin |

### 9.3 建议新增数据表

| 表 | 关键字段 | 用途 |
|---|---|---|
| `users` | id, username, role, password_hash, totp_secret, email_verified_at | 账号与 2FA |
| `sessions` | id, user_id, created_at, expires_at, device | 会话 |
| `audit_logs` | id, actor, action, target, before_json, after_json, ts | 审计 |
| `content_items` | id, domain, status, version, data_json, published_at | 内容真源 |
| `content_revisions` | id, content_id, version, data_json, actor, created_at | 版本对比 |
| `comments` | id, article_id, user, text, status, ip_hash, created_at | 文章评论 |
| `comment_reports` | id, comment_id, ip_hash, reason, created_at | 举报证据 |
| `media_assets` | id, storage_key, kind, width, height, alt, source, license | 媒体资产 |
| `notifications` | id, user, type, target, read_at, created_at | 通知 |
| `search_index` | doc_id, domain, section, text, tokens | FTS5 / tsvector |
| `jobs` | id, type, status, attempts, input, result, error, created_at, finished_at | 任务队列 |
| `resume_versions` | id, name, modules_json, source, created_at | 简历版本 |
| `ai_usage` | id, day, ip_hash, model, prompt_tokens, completion_tokens, cost, latency, source | AI 用量 |
| `ai_feedback` | id, session_id, rating, reason, created_at | AI 反馈 |
| `analytics_hits` | id, path, kind, referrer, session_hash, stay_ms, ip_hash, ts | 埋点 |

### 9.4 建议更新的现有文档

| 文档 | 更新点 |
|---|---|
| `README.md` | 页面数量、图片 / 音频现状、AI 分身、Markdown 编辑器、当前门禁 |
| `doc/PRD.md` | 简历页下线后的产品主线、AI 分身章节、评论 / 搜索 / 通知 |
| `doc/TSD.md` | 数据库分阶段、对象存储、任务队列、可观测、测试体系 |
| `doc/plan/数据库.md` | 标记「已落地 / 待落地」，补 SQLite 迁移脚本与回滚 |
| `doc/分析/fx2.md` | 用本文件第 1.4 节替换已过期缺口，保留历史追溯 |

---

## 10. 变更记录

| 版本 | 日期 | 变更 |
|---|---|---|
| v1.0 | 2026-11-27 | 首版：项目现状分析、必备 / 特色功能表、阶段路线图、验收门禁、风险与待确认清单 |