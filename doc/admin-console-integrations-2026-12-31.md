# 后台外部集成补齐报告

- 日期：2026-12-31
- 范围：`doc/admin-console-audit-2026-12-26.md` 第 3 节列出的全部「未实现 / 外部依赖项」，以及连带补齐的邮箱验证
- 原则：后台可配置、配置后真实可用；未配置时明确返回 503 或禁用，不伪造成功
- 新增入口：系统设置 → 集成（第 25 个 Tab）

## 1. 补齐清单

| # | 功能 | 入口 | 实现方式 | 状态 |
|---:|---|---|---|---|
| 1 | 周报邮件发送 | 首页总览 → 总览 → AI 周报 → 发送邮件 | SMTP 配置 + nodemailer 真实发信；失败原样报错 | ✅ |
| 2 | GitHub README 同步 | 内容管理 → 文章 → 同步状态 | GitHub Contents API：已发布文章 / 项目生成 README，创建或更新文件 | ✅ |
| 3 | 微信公众号草稿箱 | 内容管理 → 文章 → 同步状态 | access_token + `cgi-bin/draft/add`；Section[] 渲染为公众号 HTML | ✅ |
| 4 | CDN 缓存刷新 | 系统设置 → 主题 → 静态资源 | Cloudflare `purge_cache` / 通用 HTTP 端点；刷新按钮真实外呼 | ✅ |
| 5 | GitHub OAuth 绑定 | 个人中心 → 账号 → 第三方绑定 | 授权码流程 + state 一次性校验；支持绑定、解绑与 GitHub 登录 | ✅ |
| 6 | 转移站点所有权 | 个人中心 → 账号 → 危险操作 | owner 专用；密码确认；双方会话失效；审计留痕 | ✅ |
| 7 | 注销当前账号 | 个人中心 → 账号 → 危险操作 | 密码确认；最后一个 owner 拒绝；删除账号与会话 | ✅ |
| 8 | 简历摘要接入模型 | 简历管理 → 版本 → 摘要 | 读取「简历解析」提示词调用网关；失败降级规则模板并标注原因 | ✅ |
| 9 | 互动审核接入模型 | 互动审核 → 弹幕 / 留言 | 读取「互动审核」提示词分类；AI 判定垃圾信息时转人工 | ✅ |
| 10 | 邮箱验证 | 个人中心 → 账号 → 账号信息 | 6 位验证码邮件 + 10 分钟有效期 + 一次性确认 | ✅ |
| 11 | 上传限制热改 | 文件资源 → 上传 → 上传限制 | `settings.uploadRules`；签名接口每次读取，立即生效 | ✅ |
| 12 | 访客地域增强 | 首页总览 → 数据看板 | 优先读取 `CF-IPCountry` / `X-Vercel-IP-Country` / `X-Geo-Country`，浏览器时区兜底 | ✅ |

> 说明：第 12 项仍不采集原始 IP；城市级精度需要额外 GeoIP 库或边缘日志，属于后续可选增强。

## 2. 新增服务端接口

### 2.1 集成配置与测试

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/admin/integrations` | 读取脱敏后的全部集成配置与 ready 状态 |
| PUT | `/api/admin/integrations/:kind` | 保存 smtp / github / wechat / cdn / oauth / ai |
| POST | `/api/admin/integrations/:kind/test` | SMTP verify、GitHub 仓库、微信 token、CDN 探活、OAuth 配置校验 |
| GET/PUT | `/api/admin/upload-rules` | 上传限制读取与热改 |

### 2.2 业务动作

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/admin/report/send` | 生成规则周报并通过 SMTP 发送 |
| POST | `/api/admin/sync/github/readme` | 生成 README 并推送 GitHub |
| POST | `/api/admin/sync/wechat/:articleId` | 文章同步为公众号草稿 |
| POST | `/api/admin/assets/refresh` | CDN 已配置时真实 purge，否则只记录时间并说明 |
| POST | `/api/admin/email/verify/send` | 发送 6 位邮箱验证码 |
| POST | `/api/admin/email/verify/confirm` | 校验验证码并写入 users.emailVerified |

### 2.3 OAuth 与危险操作

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/oauth/status` | 公开：GitHub 登录是否启用 |
| GET | `/api/admin/oauth/github/start?mode=bind\|login` | 生成 GitHub 授权地址与一次性 state |
| GET | `/api/oauth/github/callback` | 授权码换 token、绑定或登录、302 回后台 |
| GET | `/api/admin/oauth/github/status` | 当前账号绑定状态 |
| POST | `/api/admin/oauth/github/unbind` | 解除绑定 |
| POST | `/api/admin/account/transfer` | 转移所有权（owner） |
| DELETE | `/api/admin/account` | 注销当前账号 |

## 3. 安全设计

1. **密钥加密**：SMTP 密码、GitHub Token、微信 AppSecret、CDN Token、OAuth ClientSecret 全部使用 `MODEL_SECRET` 派生的 AES-256-GCM 加密，接口只返回 `hasPassword` / `hasToken` / `hasSecret`。
2. **MODEL_SECRET 强制**：未配置时保存密钥返回 503 `MODEL_SECRET_REQUIRED`，不会明文落盘。
3. **OAuth state**：随机 32 字节、10 分钟过期、一次性消费；回调地址优先使用后台配置，避免开放重定向。
4. **危险操作**：转移所有权仅 owner；所有危险操作需要当前密码；最后一个 owner 不可注销；成功后双方会话失效。
5. **不伪造成功**：外部服务不可达、未配置、上游报错均原样返回错误；前端只在服务端成功响应后提示成功。
6. **备份兼容**：备份快照保留集成的密文配置与上传规则，恢复备份不会清空集成配置；非敏感备份仍不含明文密钥。

## 4. 前端改动

| 文件 | 说明 |
|---|---|
| `src/admin/pages/IntegrationsPanel.tsx` | 新增：SMTP / GitHub / 微信 / CDN / OAuth / AI 场景六个配置面板 |
| `src/admin/pages/SettingsPage.tsx` | 新增「集成」Tab 与真实 CDN 刷新提示 |
| `src/admin/AdminShell.tsx`、`AdminApp.tsx` | 系统设置副标题与 Tab 类型扩展 |
| `src/admin/pages/OverviewPage.tsx` | 周报弹窗内发送邮件、收件人输入、SMTP 状态 |
| `src/admin/pages/ContentPage.tsx` | 同步状态读取真实集成；新增 README 同步与公众号草稿按钮 |
| `src/admin/pages/ProfilePage.tsx` | 真实 GitHub 绑定/解绑、所有权转移/注销、邮箱验证弹窗 |
| `src/admin/pages/FilesAdminPage.tsx` | 上传限制热改表单（大小 MB + 扩展名白名单） |
| `src/admin/pages/ResumeAdminPage.tsx` | 摘要弹窗显示模型 / 规则来源与降级原因 |
| `src/admin/pages/ModerationPage.tsx` | 弹幕 / 留言展示 AI 预审分类与置信度 |
| `src/admin/pages/AiConfigPage.tsx` | 提示词场景说明更新为四场景已接入 |
| `src/admin/pages/AnalyticsPage.tsx` | 访客地域文案更新为代理头优先 |
| `src/admin/LoginPage.tsx` | GitHub 登录按钮与 OAuth 回调错误提示 |
| `src/services/*` | 对应类型与 API 方法 |

## 5. 配置指引

### 5.1 必填环境变量

```bash
MODEL_SECRET=<至少 32 位随机字符串>
```

### 5.2 SMTP

- 主机：如 `smtp.qq.com` / `smtp.163.com` / 企业邮箱 SMTP
- 端口：SSL 465 或 STARTTLS 587
- 用户名：通常为完整邮箱
- 密码：邮箱授权码（不是登录密码）
- 发件人：`WYX.SPACE <noreply@example.com>`
- 默认收件人：周报接收邮箱

### 5.3 GitHub

- Token 需要目标仓库 `Contents: Read and write` 权限
- 仓库、分支、README 路径按实际填写
- 点击「测试连接」会读取仓库信息；点击「同步 README」会创建或更新文件

### 5.4 微信公众号

- AppID / AppSecret：公众号后台 → 开发 → 基本配置
- `thumb_media_id`：公众号素材库图片的 media_id（草稿接口必填）
- 需要把服务器出口 IP 加入公众号 IP 白名单

### 5.5 CDN

- Cloudflare：Zone ID + API Token（Cache Purge 权限）
- 通用端点：POST JSON `{ "urls": [...] }`，Authorization: Bearer token

### 5.6 GitHub OAuth

1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App
2. Authorization callback URL 填 `/api/oauth/github/callback`
3. 把 Client ID / Client Secret 填入「系统设置 → 集成 → GitHub OAuth」
4. 到「个人中心 → 账号 → 第三方绑定」完成一次绑定
5. 登录页会出现「使用 GitHub 登录」

## 6. 验证结果

| 验证项 | 结果 |
|---|---|
| `npx tsc -b` | ✅ 通过 |
| `npm run build` | ✅ 通过（Vite 构建 + prerender 8 页 + 6 张 OG） |
| `npm run check` | ✅ 数据 / 对比度 / Markdown 通过；⚠️ 预算 2 项存量超（首屏 CSS 26.91 kB > 26 kB、MusicPlayerWidget 114.04 kB > 50 kB） |
| `npm run check:api` | ✅ 全部通过 |
| 集成契约测试（隔离实例） | ✅ 29 项：能力清单、上传热改、集成脱敏、周报、未配置 503、OAuth 状态、安全信息、所有权转移、最后 owner 保护 |
| 外部 mock 契约测试 | ✅ 19 项：GitHub 连接与 README 真实内容、微信 token 与草稿、CDN 探活与 purge URL、OAuth 完整回调绑定、能力动态可用 |
| SMTP mock 闭环 | ✅ 11 项：SMTP verify、周报邮件、验证码邮件、验证码确认、邮箱已验证状态 |
| AI mock 闭环 | ✅ 10 项：开关、简历摘要模型生成、用量记账、留言 AI 预审、审核用量记账 |

## 7. 仍需用户提供的凭据

代码已完成，以下能力需要在「系统设置 → 集成」填入真实凭据后才会从「未配置」变为「已就绪」：

| 能力 | 所需凭据 |
|---|---|
| 周报邮件 / 邮箱验证 | SMTP 主机、端口、账号、授权码、发件人 |
| GitHub README | GitHub PAT（Contents 读写）+ owner/repo |
| 微信公众号草稿 | AppID、AppSecret、thumb_media_id、IP 白名单 |
| CDN 刷新 | Cloudflare Zone ID + API Token，或通用刷新端点 |
| GitHub OAuth | OAuth App Client ID / Client Secret / 回调地址 |
| AI 摘要与审核 | 已有 AI 网关密钥；在集成页打开对应开关 |

## 8. 已知边界

1. OAuth state 存在服务端内存，符合当前单实例部署架构；多实例部署需改为共享存储。
2. 城市级访客地域仍需 GeoIP 或 CDN 边缘日志；当前提供国家/地区级地域头与浏览器时区兜底。
3. 公众号草稿要求封面 `thumb_media_id`，未填写时明确返回 422。
4. 邮件发送依赖 SMTP 服务商允许的发件人域与端口。
5. 集成密钥依赖 `MODEL_SECRET`；更换该变量会导致既有密文无法解密，需要重新填写密钥。