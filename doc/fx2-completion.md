# fx2 开发完成报告与验收记录

日期：2026-11-29（Asia/Shanghai）  
范围：`doc/fx2.md` 的 1.1、4、5、6 节，共 42 个 FE / BE / AI 建议编号。  
环境：Windows、Node 22.16.0、本机 Chrome、隔离 API 数据目录、模拟 AI 供应商。

## 1. 交付结论

本轮已实际修改前端、管理后台、后端和 AI 网关，并新增回归测试、媒体衍生资源、部署模板及浏览器验证。1.1 中的服务崩溃、账号状态、私密缓存、预算绕过、分享撤回、分页截断、缓存会话和编辑器版本等阻断问题已修复。

**这不是“42 项全部达到原建议最终标准”的声明。** 表格逐项区分已实现的功能与仍未闭环的部分。原建议中涉及生产部署、真实收费供应商效果、人工标注金标、多机事务等内容，本轮不能以本地模拟验证替代。后面的剩余清单也是本报告的一部分。

状态口径：

- **完成**：该项主要修复已落入代码，具备相应代码检查、接口或浏览器证据；不表示任意部署环境均验收。
- **完成（有边界）**：采用原建议允许的保守方案，具体限制明确列出。
- **部分完成**：主要问题已有改动，但建议中仍有明确未实现的能力。

本轮不修改实际运行账号、内容和上传文件；测试在独立临时目录执行。3D 原始项目保持只读，修改发生在同步脚本与生成副本。

## 2. 1.1 最先处理事项

| 原顺序 | 项目 | 本轮结果 | 验证 |
|---|---|---|---|
| 1 | BE-01 异常路由 | URL 构造、编码检查、参数匹配进入异常边界；非法编码返回 400 | 异常请求后 healthz 仍成功 |
| 2 | BE-02 账号状态 | 登录检查启用状态；会话绑定 userId/authVersion；权限变更即时生效 | 停用登录拒绝、降级旧会话失权 |
| 3 | FE-01 私密缓存 | 所有 API 走网络；清理旧 API cache；退出通知 SW 清理 | SW 隔离回归及浏览器离线接口验证 |
| 4 | AI-01 预算 | 主助手、数字人、TTS、STT、图像统一预算预留、并发与用量账本 | 超预算五类入口均不调用供应商；模拟成功调用入账 |
| 5 | FE-02 生产策略 | `/ai` 允许同源麦克风；3D 内联脚本全部外置；去除外部字体依赖 | 主页面与 iframe 的 CSP 检查；模拟麦克风授权 |
| 6 | BE-03 / FE-03 分页 | Page 契约、游标遍历、摘要接口和独立详情请求 | 105 条目录完整读取，无静默截断 |
| 7 | BE-06 分享撤回 | 回收同时撤销分享；恢复不恢复旧分享 | 旧分享在回收后不可下载 |
| 8 | AI-02 / AI-03 会话 | 服务端签发令牌；缓存命中也保存会话并返回凭证 | 同 IP 无令牌拒绝；缓存命中新会话可恢复 |
| 9 | FE-05 / FE-06 编辑与评论 | 消费发布最终版本；失败保留草稿；修正本机评论校验与迁移 | TypeScript / API 回归；本机互动明确标识 |
| 10 | QA-01 转换性能 | 优化转换；大文档用 Worker；保留 1500 ms 原门槛 | 最终复验 1029 ms；一次整套运行 1451 ms，单独运行曾为 858 ms，仍受机器负载影响 |

## 3. 前端与管理后台逐项交付

| 编号 | 状态 | 已实现 | 证据入口与边界 |
|---|---|---|---|
| FE-01 | 完成 | API network-only，历史缓存清理、登出清理、运行缓存容量限制 | `public/sw.js`、`src/services/auth.ts`；离线私密请求不返回旧成功响应 |
| FE-02 | 完成（有边界） | 路由权限策略、3D 脚本外置、异步样式移除内联 onload、同源嵌入 | `_headers`、`async-styles.js`、`sync-room3d.mjs`；已模拟生产头，真实托管响应头待部署复核 |
| FE-03 | 完成（有边界） | 自动遍历游标；文章摘要与正文分离；详情按 ID 读取；服务端空数组覆盖旧数组 | `pagination.ts`、`hydrate.ts`、`Reader.tsx`；当前目录消费者聚合所有分页，尚非逐页“加载更多”UI |
| FE-04 | 部分完成 | 可订阅版本状态；loading/error/stale；路由按域请求；后台不水合首页；旧请求不覆盖新路由；写后刷新事件 | `content-state.ts`、`hydrate.ts`、`App.tsx`；仍保留模块数组兼容桥接，未全面迁移为独立实体仓库，也未实现跨浏览器实时推送 |
| FE-05 | 完成 | 保存与状态变更使用最终版本；草稿记录基准；dirty 基线仅成功保存后更新；成功后才关闭；大文本 Worker | `useArticleEditor.ts`、`BlogEditorDrawer.tsx`、`convert-async.ts`；连续操作人工浏览器回归仍建议上线前补验 |
| FE-06 | 完成（有边界） | 评论对象校验、旧字符串兼容迁移、坏记录局部丢弃、内容同步与本机互动标签 | `Moments.tsx`、`storage.ts`；采用本机评论方案，没有新增公开文章评论服务 |
| FE-07 | 完成 | 空歌单、缺字段、索引越界保护；无源不模拟播放；真实音频事件驱动时间；音源重试；切歌播放状态修正 | `MusicBox.tsx`、`audio.ts`；移动浏览器渲染通过，真实音源播放需提供有效音频 |
| FE-08 | 完成（有边界） | editor 导航过滤及直接路由拒绝；401 返回登录；增加系统/审计/任务/评测诊断页 | `AdminApp.tsx`、`AdminShell.tsx`、`DiagnosticsPage.tsx`；浏览器验证角色切换；诊断仍为结构化 JSON 展示 |
| FE-09 | 部分完成 | 路由元数据供导航标签和 SEO 使用；命令入口去重；移除无效 sitemap 路径；AI/admin noindex；analytics 开关生效 | `routes.json`、`nav.ts`、`seo.ts`、构建脚本；路由 JSX 与导航分组仍分别维护，发布后的自动重建未接生产平台 |
| FE-10 | 完成（有边界） | room:ready、origin/source 校验、超时/重试、静态浏览与减少动画降级、离屏暂停 | `Room3D.tsx`、生成的 `room-inline-*.js`；真实 WebGL ready 验证通过，极低性能真机未实测 |
| FE-11 | 部分完成 | 75 张大图生成 480/960 WebP；媒体目录、SmartImage/srcset 接入；vendor 增加预算；记录首页与 AI 资源指标 | `generate-media.py`、`media.generated.json`、`SmartImage.tsx`；75 张原图合计 84,960,926 bytes，衍生图合计 7,150,756 bytes；不是全站所有 img 都已替换，原图仍保留 |
| FE-12 | 完成 | 主动继续阅读、本机收藏、带锚点复制、相关文章、详情加载状态 | `Reader.tsx`；直达文章与收藏刷新浏览器通过 |
| FE-13 | 完成（有边界） | 数字人迁入版本化 IndexedDB；单类 16 MB 限制；导出、校验恢复、事务批量清空；原始音频不随分享 | `local-data.ts`、`LocalDataPanel.tsx`、`AICharacter.tsx`；当前未使用的 loveAlbum 服务未扩展为云相册；不提供跨设备同步 |
| FE-14 | 部分完成 | 在用弹窗接焦点限制/恢复、Esc、滚动锁；主站主题令牌覆盖 AI；减少动画样式 | `useDialog.ts`、各 Dialog、`index.css`；浏览器 Esc 和五主题令牌验证通过，未声称完整 WCAG 或全组件视觉验收 |

## 4. 后端与数据逐项交付

| 编号 | 状态 | 已实现 | 证据入口与边界 |
|---|---|---|---|
| BE-01 | 完成 | 请求预处理统一异常边界，非法编码返回 400 | `server/index.mjs`、路由回归 |
| BE-02 | 完成 | 当前账号状态/权限版本校验；最后管理员保护；API token 所有者、90 天有效期、角色限制 | `auth.mjs`、`adminx.mjs`；旧的无所有者令牌需要重新签发 |
| BE-03 | 完成（有边界） | `page=1` / `/api/v1` 返回 Page；旧数组兼容；无效游标明确失败 | `http.mjs`、`content.mjs`；翻页间内容被其他人改动时需重新加载，未提供数据库快照隔离 |
| BE-04 | 部分完成 | 按域校验发布必需字段，合并更新后校验，链接协议白名单，文章结构空值保护 | `content-schema.mjs`；尚未形成共享的全字段输入/输出 schema 与历史数据迁移器 |
| BE-05 | 完成（有边界） | 更新/发布/删除强制 If-Match；幂等键隔离方法、地址、身份和请求体；相同键串行执行并复用结果 | `content.mjs`、`http.mjs`；幂等结果在进程内保存 5 分钟，重启不保留 |
| BE-06 | 完成 | 文件状态与撤回一致；Range 后缀/416、HEAD；密码 POST 换短期 HttpOnly 凭证；完整下载成功才计数 | `files.mjs`、`file-share.js`；新增范围与密码回归 |
| BE-07 | 完成（有边界） | JSON 损坏停止读写并保留文件；数据目录单实例锁；拒绝第二个写进程 | `store.mjs`、`instance-lock.mjs`；不支持多副本共享目录，不具备跨 store 数据库事务或断电原子提交 |
| BE-08 | 完成（有边界） | 脱敏导出排除账号/会话/散列；灾备 AES-GCM 加密并包含上传实体；SHA 校验；恢复前校验、失败回滚、会话清理；UTC 自动计划和失败提示 | `backup.mjs`、`maintenance.mjs`；空目录恢复验证通过；离机备份复制仍由部署运维执行，恢复应在维护窗口进行 |
| BE-09 | 完成（有边界） | pending/running/completed/failed/cancelled；输入指纹去重、版本按 jobId 去重；重启遗留任务明确 failed；手工重试/待执行取消 | `system.mjs`、`maintenance.mjs`；当前同步短规则解析不能强制中断 running，租约字段不是通用超时 worker |
| BE-10 | 完成 | page_view / page_stay / AI 事件分离；pageViewId 去重；A 页停留仍归 A；UV 口径和时长分布说明 | `analytics.ts`、`analytics.mjs`、`hits.mjs`；浏览+停留只计一次 PV |
| BE-11 | 部分完成 | `/api/publication` 提供公开资料、内容、设置和版本；构建支持显式快照；合法空列表不回落；RAG 使用同一发布目录 | `snapshot.mjs`、`publication-snapshot.mjs`；生产发布后触发重建、跨节点快照分发仍未接部署平台 |
| BE-12 | 部分完成 | 从注册路由补齐 OpenAPI 路径；描述鉴权、If-Match、分页、错误、requestId、SSE；增加关键响应 schema | `system.mjs`、`router.mjs`；尚未逐个接口实现严格响应 schema 自动验证 |
| BE-13 | 完成（有边界） | 可信代理地址限制；生产 Secure Cookie/IP_SALT 检查；Nginx 同源模板；镜像排除运行数据与备份 | `env.mjs`、`http.mjs`、`deploy/nginx.conf`、`.dockerignore`；真实 TLS/代理/跨站 Cookie 部署未验收；推荐同源 |
| BE-14 | 完成（有边界） | 规则字段保留来源片段与规则说明；移除伪置信度；模块人工修改与确认版本；版本发布为公共 Markdown 下载 | `system.mjs`、`resume.mjs`、`ResumeAdminPage.tsx`；公开下载为 `/api/resume/public.md`，未生成 PDF/DOCX |

## 5. AI 服务逐项交付

| 编号 | 状态 | 已实现 | 证据入口与边界 |
|---|---|---|---|
| AI-01 | 完成（有边界） | 五类收费入口统一日配额、月预算、并发 4 和持久化预留；无配置不预留；异常中断保守结算 | `usage.mjs`、`ai.mjs`、`avatar.mjs`；预算是 token 等价值，并非货币硬账单；已发生上游调用的失败不武断退款 |
| AI-02 | 完成 | 服务端生成会话 ID/token，7 天到期；读写/反馈校验；DELETE 撤销与前端清空接线；后台读取审计；跨域头支持 | `ai.mjs`、`services/ai.ts`；同 IP 无令牌和撤销后读取回归 |
| AI-03 | 完成 | 缓存仅复用答案，仍写会话与新 messageId；完整历史参与键；命中不扣收费调用额度；供应商失败不缓存 | `ai.mjs`；缓存恢复及失败后再次调用模拟验证 |
| AI-04 | 完成（有边界） | 月账本独立于 5000 条明细；预留防并发超额；配置模型单价和版本；多模态 cost=null / unreconciled | `usage.mjs`；文本单价估算、多模态待对账；不声称真实发票费用；升级前已截断的历史不能追溯重建 |
| AI-05 | 完成（有边界） | 明确缓冲输出和阶段；主备共用截止时间；空/畸形/半截/length 截断拒绝；断开取消；客户端取消隐式重试；JSON/SSE 降级一致 | `gateway.mjs`、两条 chat route；不提供逐 token 输出，采用完整证据校验后整段发送 |
| AI-06 | 完成（有边界） | 两个助手共用文章/项目/资源/个人资料/文章目录索引；去除分身 mock 与默认个人事实注入；变更后失效 | `indexer.mjs`、`aiService.ts`；事实回答仍受公开语料完整性与词面召回限制 |
| AI-07 | 完成（有边界） | 超长块限制 420 token；子小节独立切块；sectionId/subId；阅读范围在重排前加入候选 | `rag.mjs`；token 是本地估算，未使用供应商 tokenizer；对弱相关性的拒答阈值仍需人工标注校准 |
| AI-08 | 完成（有边界） | 引用绑定 chunkId/版本；两个助手对无法证实内容转为证据摘录；下架改变索引和缓存键 | `rag.mjs`、两个网关；采用严格原文匹配保守策略，不等于语义蕴含判别；宁可减少模型自由改写 |
| AI-09 | 部分完成 | 新增 10 个明确文档 ID 用例、正常 prompt 讨论、错误证据和供应商协议测试；修复 Windows source；保存语料 hash；评测与线上共用索引 | `eval-labels.json`、`eval-ai.mjs`、`check-gateway.mjs`；标注由开发者编写，尚无独立多人金标、真实模型幻觉率/误拒率评测 |
| AI-10 | 完成（保守方案） | 未接视觉模型时禁用看图承诺和入口，文本助手不假装看过图片 | `CharacterChat.tsx`、`aiService.ts`；形象生成仍是独立能力，不等于视觉问答 |
| AI-11 | 完成（有边界） | “参考音频准备”替代假克隆成功；2–60 秒/4 MB/格式约束；可编辑参考文本；取消 TTS、序号丢弃旧响应；录音停止释放麦克风；保存真实 MIME | `VoiceClone.tsx`、`sttService.ts`、`ttsService.ts`；文本由用户逐字确认，未自动核验声纹/转写一致性；真实合成效果未测 |
| AI-12 | 部分完成 | 本地任务 ID/token/到期归属；查询权限；提交/轮询/下载超时；5 分钟总期限；取消退避；成功图下载为本机资产 | `avatar.mjs`、`avatarCloneService.ts`；供应商图片需支持浏览器 CORS；未实现服务端受控图像仓库、持久化任务恢复和供应商取消接口 |
| AI-13 | 完成（有边界） | 画像改为可解释对话统计；7 天短链接、白名单、撤销；显式生成配置快照；撤销后不自动重建；隐藏无效嵌入承诺 | `MemoryBankDialog.tsx`、`ShareDialog.tsx`、`shares.mjs`；不提供人格推理或未实现的外站脚本嵌入 |
| AI-14 | 部分完成 | 模型管理明确同网关 model ID；文本/视觉能力说明；文章解读 Prompt 路由；反馈定位 messageId、回答与来源 | `AiConfigPage.tsx`、`ai.mjs`；独立供应商注册、全能力探测、反馈自动变评测及发布门禁仍未实现；简历/审核 Prompt 明确只保留配置 |

## 6. 实际验证记录

| 验证 | 结果 | 解释 |
|---|---|---|
| `npm run build` | 通过 | TypeScript、SEO、Vite、预渲染；2834 modules，17 条 sitemap，8 页预渲染，6 张文章 OG |
| `npm run check` | 通过 | data、5 主题×5 色对、包体与 Markdown 检查；大文本门槛没有放宽 |
| 包体 | 入口 gzip 约 41.20 kB，CSS 25.08 kB | 入口门槛45 kB/CSS26 kB；重依赖仍有 Vite 大块提示，不能等同于整页流量 |
| `node scripts/check-api.mjs` | 全部通过 | 登录/权限/内容状态/文件/留言/AI/简历/设置/备份 |
| `npm run check:regressions` | 通过 | 分页、停用降级、会话隔离、撤回、并发幂等、账本、损坏文件、恢复、任务重启、计划备份等 |
| `check-ai-pipeline.mjs` | 通过，已加入回归命令 | 模拟供应商验证 JSON/SSE 一致、会话先持久化、错误证据降级、图像凭证和多模态记账 |
| `node scripts/eval-ai.mjs` | HitRate@5 1.0、MRR 0.796、上下文1、引用路径1、12个注入样本拦截1 | 40题，当前运行时语料6篇文章、总53块；新增项目/资料等使语料口径变化，不能与旧文章单域指标直接对比 |
| 明确文档 ID 集 | 10题命中率1.0 | 开发者回归集，不是独立人工金标 |
| 浏览器 | 10组检查通过，pageErrors为空 | 减少动画首页、直达详情与收藏、麦克风/noindex、弹窗Esc、5主题令牌、登录、角色切换、移动音乐、3D主/子页CSP、离线私密API |
| 空目录灾备恢复 | 通过 | 验证账号密码、内容、实体字节、会话清理；缺实体/篡改备份拒绝 |
| 3D 无源码副本重复同步 | 连续2次通过语法检查 | `ROOM3D_USE_COPY=1` 模拟 CI 使用已提交副本 |
| 图片重新生成 | 75张，7,150,756 bytes衍生资源 | `scripts/generate-media.py` 已实际执行；依赖 Pillow |

浏览器机器可读记录见 `doc/fx2-browser-results.json`。当前记录在本机无压缩静态服务下：首页资源约4.18 MB、AI页面约12.30 MB；DOMContentLoaded约109/92 ms。这里只是本机观测，含缓存与减少动画设置，**不是公网首次加载、LCP或移动网络性能承诺**。

CI 增加回归脚本和浏览器步骤及结果上传；远端 Actions 是否成功需以推送后的执行结果为准。本地浏览器通过已安装 Playwright 与 Chrome 执行，没有调用收费 AI 服务。

## 7. 升级、运行与回滚说明

1. 部署前备份原数据目录，并离机保存 `BACKUP_KEY`。原未绑定 ownerId 的 API token 需要重新签发；身份变更会使旧会话失效。
2. 内容更新/发布/删除必须传 `If-Match`；旧客户端需一起更新。新版列表使用 `page=1` 或 `/api/v1`，保留旧数组读取兼容。
3. 密码分享先调用 `POST /api/files/share/:token/grant`，密码放 JSON 请求体；查询字符串不再作为授权。凭证为5分钟HttpOnly Cookie。
4. 生产设置 `COOKIE_SECURE=1`、至少16字符 `IP_SALT`，并配置可信代理地址 `TRUSTED_PROXY_IPS`。只有已知代理可影响来源IP。优先采用同源前端/API，参考 `deploy/nginx.conf`。
5. 灾备密钥 `BACKUP_KEY` 至少32字符。计划按UTC每分钟检查，失败15分钟后重试；应把备份文件与密钥分别离机保存。脱敏导出不能代替灾备恢复。
6. 每个数据目录只运行一个API进程。恢复时停止业务写入并保留恢复前快照；跨文件恢复有应用级回滚，但不能保证断电时跨store原子性。
7. 发布快照：保存 `/api/publication` 响应，构建时设置 `PUBLICATION_SNAPSHOT` 为该文件路径，再运行 `npm run build` 并发布 `dist/`。后台动态内容/RAG会更新，静态HTML、RSS、sitemap必须重建后才更新。
8. 多模态共用token等价预算。`AI_MODEL_PRICES` 为模型价格映射，字段 `inputPer1k` / `outputPer1k` 必须为非负数；`AI_PRICE_VERSION` 标记估算版本。多模态未知费用需供应商账单对账。
9. 数字人本机旧数据首次读取迁入IndexedDB；提供导出/恢复/删除。分享只公开白名单配置，原录音和原照片不进入公开链接。清空浏览器站点数据前先导出。
10. 回滚代码时同时评估旧版客户端的If-Match、会话与新备份协议兼容性；不要把新版加密备份交给不支持该格式的旧恢复接口。

## 8. 尚未闭环的开发与外部验收

| 事项 | 具体缺口 | 对应编号 |
|---|---|---|
| 内容状态迁移 | 模块数组桥接尚存；目录聚合分页；跨标签精确失效和完整实体仓库未做 | FE-03/04 |
| 契约统一 | 领域schema覆盖主要发布约束；OpenAPI未逐接口严格校验全部响应 | BE-04/12 |
| 自动发布 | 尚未绑定生产平台的发布触发器、快照分发和静态产物原子上线 | FE-09、BE-11 |
| 图片与体验 | 不是所有列表图片均使用衍生资源；AI首屏资源仍较重；未完成真机低性能、完整键盘/读屏与视觉对比度验收 | FE-10/11/14 |
| AI质量体系 | 独立人工金标、无答案/过期事实/长历史分层评测、真实生成质量与反馈自动回流 | AI-07/09/14 |
| 图像资产闭环 | 服务端受控图像仓库、任务重新进入页面后的恢复、供应商侧取消 | AI-12 |
| 多模态真实验收 | 真实STT/TTS/图像效果、失败账单退款与金额对账、供应商CORS、录音文本一致性 | AI-01/04/11/12 |
| 生产运维 | 实际HTTPS安全头、代理、跨域部署、离机备份恢复与断电演练 | FE-02、BE-07/08/13 |

以上事项未被伪装成已实现。若以原建议所有“完成标准”作为最终项目验收，本轮属于主要修复与基础完善交付，仍需按本表继续收口。

## 9. 主要新增文件

- `server/lib/content-schema.mjs`、`backup.mjs`、`instance-lock.mjs`、`maintenance.mjs`、`snapshot.mjs`。
- `server/routes/shares.mjs`、`server/eval-labels.json`。
- `src/services/content-state.ts`、`pagination.ts`；编辑器Worker与异步转换适配。
- `src/features/ai-avatar/lib/local-data.ts`、`hooks/useDialog.ts`、`components/ai/LocalDataPanel.tsx`。
- `scripts/check-regressions.mjs`、`check-ai-edges.mjs`、`check-core.mjs`、`check-gateway.mjs`、`check-ai-pipeline.mjs`、`check-browser.mjs`。
- `scripts/generate-media.py`、`publication-snapshot.mjs`、媒体清单及衍生图。
- `deploy/nginx.conf`、`public/async-styles.js`、`public/file-share.js`、3D外置脚本。

Git提交与同步按仓库协作规则执行；保留任务前已有的无关 `ai.md`，不提交环境密钥和运行数据。
