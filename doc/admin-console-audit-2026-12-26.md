# 后台管理系统功能审计与补齐报告

- 审计日期：2026-12-26
- 审计范围：后台 8 大模块、24 个 Tab（首页总览 / 内容管理 / 简历管理 / 文件资源 / 互动审核 / AI 配置 / 个人中心 / 系统设置）
- 审计方式：菜单 → Tab → 前端组件 → `src/services/*` → `server/routes/*` → `server/lib/*` 逐项核对；以服务端真实能力为准，演示模式回退单独标注
- 结论：后台主体能力已基本齐全；本次补齐 9 处「UI 已露出但后端/交互未闭环」或「只能演示、真实模式不可用」的功能，剩余未实现项均为外部服务依赖或明确的安全边界

## 1. 总览结论

### 1.1 本次审计发现的主要缺口

| # | 模块 / Tab | 审计发现 | 本次处理 |
|---:|---|---|---|
| 1 | 内容管理 → 项目 | 只能编辑标题、分类、状态；技术栈、简介、亮点、指标、封面、GitHub 等仍写在前端数据文件里 | **已补齐完整项目编辑表单**，并补 `tags` 发布必填校验 |
| 2 | 内容管理 → 文章 | 编辑器没有标签字段，新建文章 `tags: []`，发布时会被服务端守卫拒绝 | **已补文章标签编辑**（Markdown 编辑器 + JSON 表单），保存时写入 `tags` |
| 3 | 简历管理 → 解析 | 服务端依赖已安装但 `/api/admin/capabilities.pdfParse` 被硬编码为不可用，前端 PDF/DOCX 按钮永远禁用；文件选择只接受 txt/md | **已修复能力探测并接通 PDF/DOCX base64 上传解析** |
| 4 | 互动审核 → 友链 | 「当前友链」来自前端静态数据；友链接口没有删除能力 | **已改为读取服务端 `content.friends`，新增删除接口与按钮** |
| 5 | 首页总览 → 数据看板 | 「访客地域」标注服务端暂不支持，永远空态 | **已增加时区埋点与地域聚合**（按浏览器时区粗分，不采集 IP / 精确位置） |
| 6 | 系统设置 → SEO | 「提交收录」没有 `onClick`，`searchConsole` 能力永远 `false`；运行时 sitemap 路径不符合前台真实路由，RSS 只有构建期文件 | **已实现 IndexNow 收录推送、运行时 sitemap/rss/robots 与 key 文件** |
| 7 | 个人中心 → 安全 | 两步验证卡片标注「不可用」，服务端 `twoFactor.available: false` | **已实现 TOTP 两步验证**：设置密钥、验证器动态码、恢复码、关闭、登录二次验证 |
| 8 | AI 配置 → 用量 | 服务健康面板是写死的「99.98% / 40ms」静态示意 | **已改为读取 `/api/ai/health` 的真实模型/索引/提示词状态** |
| 9 | 首页总览 → 总览 | AI 周报只能复制正文，无法留存文件 | **已增加 Markdown 下载**；邮件发送仍需要 SMTP 外部服务 |

### 1.2 24 个 Tab 状态矩阵

图例：✅ 已实现；🟡 主体已实现、存在外部依赖或设计边界；🔴 未实现。

| 模块 | Tab | 状态 | 说明 |
|---|---|---|---|
| 首页总览 | 总览 | ✅ | KPI、7/30 天趋势、实时快照、规则周报、Markdown 下载、SMTP 邮件发送（2026-12-31 补齐） |
| 首页总览 | 数据看板 | ✅ | 趋势、来源、设备、阅读深度、漏斗、热门页面、AI 会话、实时、CSV、访客地域（代理/CDN 地域头优先，时区兜底） |
| 首页总览 | 运行诊断 | ✅ | 运行时长、内存、PID、任务队列、实例锁、备份计划、审计日志 |
| 内容管理 | 文章 | ✅ | CRUD、Markdown 编辑、结构化 Section、标签、状态机、乐观锁、发布预检、删除、GitHub README / 公众号草稿同步（2026-12-31 补齐） |
| 内容管理 | 项目 | ✅ | CRUD、完整字段编辑、标签/技术栈、首页推荐、状态机、发布预检 |
| 内容管理 | 动态 | ✅ | 图文、多个视频、视频封面、位置、标签、可见性、置顶、发布/下架 |
| 简历管理 | 解析 | ✅ | TXT/MD/PDF/DOCX、任务队列、字段置信度、失败/死信重试、能力探测 |
| 简历管理 | 模块 | ✅ | 开关、排序、保存、至少一个启用模块校验 |
| 简历管理 | 版本 | ✅ | 创建、发布、恢复、删除、摘要（当前规则模板生成）、保护当前生效版本 |
| 文件资源 | 上传 | ✅ | 签名直传、真实 XMLHttpRequest 进度、并发队列、待上传记录、可见性、上传限制后台热改（2026-12-31 补齐） |
| 文件资源 | 分享 | ✅ | 密码、有效期、访问计数、撤销、密码授权下载 |
| 文件资源 | 清理 | ✅ | 存储用量、分类、重复文件、回收站、孤立/临时/过期分享清理、彻底删除 |
| 互动审核 | 弹幕 | ✅ | 列表、筛选、单条/批量审核、删除、审核规则、侧栏待审计数 |
| 互动审核 | 留言 | ✅ | 待审队列、通过/驳回/删除、本机留言只读区、服务端落库 |
| 互动审核 | 友链 | ✅ | 全量申请、通过/拒绝、删除、当前已发布友链真实读取 |
| AI 配置 | 模型 | ✅ | 模型 CRUD、启停、默认模型、连接测试、故障切换、密钥脱敏 |
| AI 配置 | 提示词 | ✅ | 模板 CRUD、启停、版本回滚、全局约束；简历摘要与互动审核已接入模型（可开关、失败降级并记账，2026-12-31 补齐） |
| AI 配置 | 用量 | ✅ | Token/费用/延迟/成功率、按模型、日志、反馈、配额、缓存维护、真实健康面板 |
| 个人中心 | 资料 | ✅ | 资料、头像地址、关键词、社交链接、前台水合生效 |
| 个人中心 | 账号 | ✅ | 账号 CRUD、角色、启停、重置密码、最后管理员保护、登录设备 |
| 个人中心 | 安全 | ✅ | 改密、API Token、IP 白名单、登录日志、TOTP；GitHub OAuth 绑定/登录、邮箱验证、所有权转移/注销账号（2026-12-31 补齐） |
| 系统设置 | 主题 | ✅ | 主题预设、本机切换、站点默认主题、设计变量、资源刷新记录 |
| 系统设置 | SEO | ✅ | 基础 SEO、canonical/robots、sitemap、结构化数据、IndexNow 提交收录、运行时 `/sitemap.xml`、`/rss.xml`、`/robots.txt` |
| 系统设置 | 备份 | ✅ | 手动/自动备份、下载、导入、恢复、加密、保留策略、配置导入导出、清理 |
| 系统设置 | 集成 | ✅ | SMTP / GitHub / 微信公众号 / CDN / GitHub OAuth / AI 场景开关，密钥加密保存（2026-12-31 新增） |

## 2. 本次具体实现

### 2.1 项目内容完整编辑（内容管理 → 项目）

**问题**：项目表单只写 `title + category + status`，技术栈、简介、亮点、指标、封面、Demo、GitHub 等字段无法从后台维护；新建项目没有标签，发布时会被服务端内容守卫拒绝。

**实现**：

- `src/admin/pages/ContentPage.tsx`
  - 扩展 `ProjectRow` / `ProjectDraft`
  - 增加完整字段：英文名、角色、周期、奖项、简介、技术栈、标签、亮点、量化指标、封面、Demo、GitHub、主题色、封面图形、首页推荐
  - 新增项目保存前 `contents.validate('projects', ...)` 预检
  - 新建项目和编辑项目都走完整字段 payload
- 服务端沿用 `PUT /api/content/projects/:id` 的乐观锁与 `server/lib/content-schema.mjs` 的 `title + tags` 发布校验
- 修改后：新建项目时可以填写项目标签并正常发布，技术栈与指标不再依赖前端静态文件

### 2.2 文章标签编辑（内容管理 → 文章）

**问题**：服务端发布校验要求文章 `tags` 为数组，但 Markdown 编辑器和 JSON 表单都没有标签输入，新建文章发布会被 `INVALID_CONTENT` 拒绝。

**实现**：

- `src/admin/editor/useArticleEditor.ts`
  - `EditorForm` 增加 `tagsText`
  - 加载文章时回填 `article.tags`
  - 保存 payload 时解析为 `tags: string[]`
- `src/admin/editor/BlogEditorDrawer.tsx`
  - 增加「标签」输入框，支持逗号 / 顿号分隔
- `src/admin/pages/ContentPage.tsx`
  - JSON 编辑模式同步增加标签字段
  - 新建草稿默认 `tags: []`，编辑后可补全后发布

### 2.3 简历 PDF / DOCX 真实解析（简历管理 → 解析）

**问题**：
1. `server/routes/adminx.mjs` 的 `pdfParse` 能力被硬编码为 `available: false`；
2. `ResumeAdminPage.pickFile` 只接受 `.txt / .md`，PDF/DOCX 按钮只禁用不可点击。

**实现**：

- `server/routes/adminx.mjs`
  - `GET /api/admin/capabilities` 动态调用 `parseCapabilities()`
  - 返回 `pdfParse.pdf`、`pdfParse.docx`、`available` 与真实原因
- `src/admin/pages/ResumeAdminPage.tsx`
  - 文件选择接受 `.pdf / .docx / .txt / .md`
  - 文本文件读 `file.text()`；PDF/DOCX 读 `arrayBuffer()` 后转 base64，提交 `POST /api/resume/parse`
  - 增加 4 MB 前端体积限制（服务端 JSON 上限 6 MB）
  - 文案与「上传简历文件 / 上传 PDF / DOCX」按钮同步更新
- 服务端已有 `server/lib/resume-parser/index.mjs` 的 pdfjs / mammoth 适配器，本次将其能力真正暴露给 UI

### 2.4 友链删除与真实当前友链（互动审核 → 友链）

**问题**：当前友链直接使用 `@/data/me` 的静态数组；服务端只有审核 PATCH，没有删除接口。

**实现**：

- `server/routes/settings.mjs`
  - 新增 `DELETE /api/admin/friend-requests/:id`
  - 从 `content.friends` 删除记录并写审计
- `src/services/settings.ts`
  - 新增 `deleteFriendRequest()`
- `src/admin/pages/ModerationPage.tsx`
  - `load()` 增加 `contents.list('friends')`，当前友链来自真实已发布数据
  - 申请列表和当前友链都支持删除（带二次确认）
  - 更新数据来源说明

### 2.5 访客地域（首页总览 → 数据看板）

**问题**：`/api/admin/analytics/breakdown` 固定返回 `regionShare: []`，`AnalyticsPage` 标注「服务端暂不支持」。

**实现**：

- `src/services/analytics.ts`
  - 页面埋点 payload 增加 `timezone`（`Intl.DateTimeFormat().resolvedOptions().timeZone`）
  - 不采集原始 IP / 经纬度
- `server/routes/analytics.mjs` + `server/lib/hits.mjs`
  - `/api/track` 接收并持久化 `timezone`
- `server/routes/adminx.mjs`
  - `breakdown` 按 `Asia/Shanghai`、`Asia/Tokyo`、`Europe/...` 等时区聚合为「中国大陆 / 港澳台 / 日韩 / 东南亚 / 南亚 / 欧洲 / 美洲 / 大洋洲 / 非洲 / 其他」
  - 返回 `regionShare` 与 `regionSamples`
- `src/admin/pages/AnalyticsPage.tsx`
  - 用真实 `regionShare` 渲染访客地域条形图
  - 无样本时说明历史样本没有时区、不反推

### 2.6 IndexNow 收录推送与运行时 RSS（系统设置 → SEO / 内容管理）

**问题**：
- 「提交收录」按钮没有 `onClick`，`searchConsole.available` 永远 false；
- 运行时 sitemap 使用 `/articles`、`/projects`、`/moments` 等不符合当前前台实际路由的路径；
- RSS 只有构建期 `public/rss.xml`，后台发布后不会实时反映。

**实现**：

- `server/routes/seo.mjs`
  - 重写运行时 `/sitemap.xml`，使用真实路径：`/`、`/learn`、`/work/toolbox`、`/work/files`、`/life/*`、`/me/*`，文章使用 `/learn/:id`
  - 新增运行时 `/rss.xml`，只输出已发布文章
  - 新增 `/indexnow-key.txt` 验证文件
  - 新增 `POST /api/admin/seo/indexnow`：生成/读取 IndexNow key，提交静态路由 + 已发布文章 URL，写审计
  - 支持 `INDEXNOW_ENDPOINT` 环境变量覆盖（便于测试与企业网关）
- `server/routes/settings.mjs`
  - `SITE_FIELDS` 增加 `indexNowKey`，保留 key 持久化
- `src/services/adminx.ts`
  - 增加 `submitIndexNow()`
- `src/admin/pages/SettingsPage.tsx`
  - 「提交收录」按钮接入真实接口，提交中转圈、成功/失败 toast
  - SEO 保存补齐 `canonical` / `robots`
  - 加载 SEO 设置时回填 canonical / robots
- `src/admin/pages/ContentPage.tsx`
  - 「RSS 订阅源」状态改为「服务端 /rss.xml 实时生成」

### 2.7 TOTP 两步验证（个人中心 → 安全）

**问题**：安全页只有「两步验证不可用」的静态卡片，服务端 `twoFactor.available: false`。

**实现**：

- 新增 `server/lib/totp.mjs`
  - RFC 6238：SHA-1 / 6 位 / 30 秒 / ±1 窗口
  - Base32 编解码、恢复码生成（8 个，SHA-256 存储，一次性消费）
- 新增 `server/routes/security.mjs`
  - `GET /api/admin/2fa` 状态
  - `POST /api/admin/2fa/setup` 生成密钥 + otpauth URI
  - `POST /api/admin/2fa/enable` 验证动态码并返回一次性恢复码
  - `POST /api/admin/2fa/disable` 当前密码确认后关闭
  - `POST /api/admin/2fa/recovery/reset` 动态码或恢复码验证后重置恢复码
- `server/lib/auth.mjs`
  - 登录在密码校验后校验 TOTP；支持一次性恢复码登录并立即删除该恢复码
  - 未提供验证码返回 `TOTP_REQUIRED`，错误验证码返回 `INVALID_TOTP`
- `server/routes/admin.mjs`
  - `/api/admin/security` 返回真实 `twoFactor` 状态（enabled/pending/recoveryCodesLeft）
- `src/services/admin.ts`
  - 新增 `setupTwoFactor / enableTwoFactor / disableTwoFactor / resetTwoFactorRecovery`
- `src/admin/LoginPage.tsx`
  - 登录遇到 `TOTP_REQUIRED` / `INVALID_TOTP` 时显示动态码输入框并重新提交
- `src/admin/pages/ProfilePage.tsx`
  - 安全页新增启用/关闭/重置恢复码弹窗
  - 使用 `qrcode` 生成验证器二维码
  - 启用后一次性展示恢复码，可复制全部

### 2.8 真实 AI 服务健康（AI 配置 → 用量）

**问题**：「服务健康」面板是写死的 99.98% / 40ms / 3 次，和真实 `/api/ai/health` 脱节。

**实现**：

- `src/services/adminx.ts` 新增 `getAiHealth()` 与 `AiHealth` 类型
- `src/admin/pages/AiConfigPage.tsx`
  - 加载页面时读取 `/api/ai/health`
  - 健康面板显示：模型模式、索引块数、索引文章数、生效提示词场景数
  - 无数据时显示真实空态说明

### 2.9 周报 Markdown 下载（首页总览 → 总览）

- `src/admin/pages/OverviewPage.tsx`
  - 周报弹窗增加「下载 Markdown」按钮
  - 文件名 `wyx-weekly-YYYY-MM-DD.md`

## 3. 外部依赖项补齐状态（2026-12-31）

> 2026-12-31：本节原始审计列出的外部依赖项已全部补齐为「后台可配置、配置后真实可用」，不再存在「未实现」入口。完整实现与配置步骤见 [admin-console-integrations-2026-12-31.md](./admin-console-integrations-2026-12-31.md)。

| 项目 | 所在位置 | 2026-12-31 状态 | 说明 |
|---|---|---|---|
| 周报邮件发送 | 首页总览 → 总览 | ✅ 已实现 | SMTP 配置 + nodemailer 真实发送；需 SMTP 主机、账号、授权码 |
| OAuth 账号绑定 | 个人中心 → 账号 → 第三方绑定 | ✅ 已实现 | GitHub OAuth 绑定 / 解绑 / GitHub 登录；需 OAuth App Client ID 与 Secret |
| GitHub README 同步 | 内容管理 → 文章 → 同步状态 | ✅ 已实现 | GitHub Contents API 创建 / 更新 README；需 PAT（Contents 读写） |
| 公众号草稿箱 | 内容管理 → 文章 → 同步状态 | ✅ 已实现 | `cgi-bin/draft/add`；需 AppID / AppSecret / thumb_media_id / IP 白名单 |
| CDN 缓存刷新 | 系统设置 → 主题 → 静态资源 | ✅ 已实现 | Cloudflare purge_cache 或通用 HTTP 刷新端点；需 CDN 凭据 |
| 转移站点所有权 / 注销账号 | 个人中心 → 账号 → 危险操作 | ✅ 已实现 | owner 转移、当前账号注销、最后 owner 保护、密码确认与审计 |
| 简历 / 审核场景提示词接入模型 | AI 配置 → 提示词 / 系统设置 → 集成 | ✅ 已实现 | 简历摘要与互动审核读取场景提示词调用模型；失败降级并写入用量账本 |
| 精确访客地域 | 首页总览 → 数据看板 | ✅ 已增强 | 代理/CDN 国家地域头优先、浏览器时区兜底；城市级精度仍需 GeoIP |
| 文件上传限制热改 | 文件资源 → 上传 | ✅ 已实现 | `settings.uploadRules` 后台保存，签名接口每次读取立即生效 |
| 邮箱验证 | 个人中心 → 账号 | ✅ 已实现 | 6 位验证码邮件、10 分钟有效期、一次性确认 |

> 说明：以上能力均以服务端真实响应为准；未配置凭据时返回明确的 503 / 禁用状态，前端不伪造成功。演示模式仍保持只读并明确标注。

## 4. 实现文件清单

| 文件 | 变更 |
|---|---|
| `server/lib/totp.mjs` | 新增 TOTP / Base32 / 恢复码实现 |
| `server/routes/security.mjs` | 新增 2FA 状态、初始化、启用、关闭、恢复码接口 |
| `server/lib/auth.mjs` | 登录增加 TOTP / 恢复码校验 |
| `server/routes/auth.mjs` | 登录接口接收 `totp` |
| `server/routes/admin.mjs` | `/api/admin/security` 返回真实 2FA 状态 |
| `server/routes/adminx.mjs` | PDF/DOCX 能力探测、访客地域聚合、AI 能力真实化 |
| `server/routes/settings.mjs` | 友链删除接口、indexNowKey 设置字段 |
| `server/routes/seo.mjs` | 运行时 sitemap / RSS / robots / IndexNow key 与推送 |
| `server/routes/analytics.mjs`、`server/lib/hits.mjs` | 埋点增加 timezone |
| `src/admin/pages/ContentPage.tsx` | 项目完整编辑、项目标签必填、文章标签、RSS 文案 |
| `src/admin/editor/useArticleEditor.ts`、`BlogEditorDrawer.tsx` | 文章标签字段 |
| `src/admin/pages/ResumeAdminPage.tsx` | PDF/DOCX 上传、能力状态、真实解析流水线 |
| `src/admin/pages/ModerationPage.tsx` | 友链真实已发布列表 + 删除 |
| `src/admin/pages/AnalyticsPage.tsx` | 访客地域可视化 |
| `src/admin/pages/AiConfigPage.tsx` | 真实 AI 健康面板 |
| `src/admin/pages/SettingsPage.tsx` | IndexNow 提交、canonical/robots 保存 |
| `src/admin/pages/ProfilePage.tsx`、`LoginPage.tsx` | TOTP 设置与登录二次验证 |
| `src/services/admin.ts`、`adminx.ts`、`settings.ts`、`analytics.ts`、`auth.ts` | 对应服务层接口与类型 |
| `scripts/check-api.mjs` | 2FA 契约从「不可用」更新为「可用且默认未启用」 |

## 5. 验证结果

| 验证项 | 结果 |
|---|---|
| `npx tsc -b` | ✅ 通过 |
| `npm run build` | ✅ 通过（Vite 构建 + prerender） |
| `npm run check:api` | ✅ 全部通过 |
| `npm run check:data` | ✅ 全部通过 |
| `npm run check:markdown` | ✅ 全部通过 |
| `npm run check:contrast` | ✅ 5 套主题 × 5 条规则全部通过 |
| 自定义后台契约测试 | ✅ TOTP setup/enable/login/恢复码、PDF/DOCX 能力、友链删除、时区地域、IndexNow（本地 mock）、项目创建与发布预检均通过 |
| `npm run check:budget` | ⚠️ 存量超预算：首屏 CSS 26.79 kB > 26 kB、MusicPlayerWidget 114.04 kB > 50 kB；本次 CSS 增量约 0.11 kB |

## 6. 后续建议

1. 先补 SMTP 与 OAuth 配置后，再实现周报邮件和第三方账号绑定。
2. 若要让「简历解析 / 互动审核」提示词真正参与模型调用，建议先抽出 AI 调用记账层，接入 `server/ai/usage.mjs` 的套餐/额度/日志，避免绕过用量统计。
3. 访客地域若需要城市级精度，优先在反向代理或 CDN 层采集国家/地区后传给已存在的 `timezone` 字段；不要直接保存原始 IP。
4. 文件上传限制可迁移到 `settings.site`（后台热改），签名接口每次读取并校验，避免重启才能生效。

---

**审计结论**：后台 8 大模块、24 个 Tab 中，核心运营功能已全部可用；本次补齐了内容编辑、简历多格式解析、友链删除、数据看板地域、SEO 收录、TOTP 安全、AI 健康度等闭环。剩余项均为外部服务依赖或明确的安全边界，不应在前端伪造成功。