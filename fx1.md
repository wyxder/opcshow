# fx1.md · 功能菜单完善专项分析

> 分析对象：WYX.SPACE 个人 IP 复合站（同仓双端）
> 分析基线：`main` @ `2c33eea`（工作区含 3D 首页相关未提交改动，结论以此工作区为准）
> 分析范围：前台导航体系、后台导航体系、路由/接口/SEO 与菜单的一致性、菜单背后的功能缺口
> 分析方式：通读 `src/App.tsx`、`src/data/nav.ts`、`src/components/Layout.tsx`、`src/admin/AdminShell.tsx`、`src/admin/AdminApp.tsx`、`server/routes/*.mjs`、`server/ai/*.mjs`、`scripts/gen-seo.mjs`、`scripts/prerender.mjs`，并对"菜单入口 / 路由 / 后端接口 / 页面实现"做四向交叉核对
> 结论口径：全文严格区分 **已实现**、**部分实现**、**未实现**、**已实现但无入口** 四种状态，不把"后端有能力"写成"产品已具备"

---

## 0. 一页结论

**一句话**：这个项目已经不缺页面、不缺接口、也不缺 AI 能力，缺的是**入口的诚实性**——一批能力已经写完却没有菜单，一批菜单指向的东西已经下线，还有一批入口被三个 `hideIn*` 开关组合切得自相矛盾。

**五个判断**：

| # | 判断 | 依据 |
|---|---|---|
| 1 | 前台可见一级菜单实际是 **5 项**，但代码注释、图标表、页脚注释都按 **6 项**写 | `nav.ts:56-70` 给「百宝箱」加了 `hideInTopNav + hideInBottomNav + hideInFooter`；`Layout.tsx:655` 注释仍写 6 个主入口，`Layout.tsx:660` 仍保留 `work` 图标 |
| 2 | 一级菜单编号重号：`03` 同时属于「百宝箱」和「AI知识库」 | `nav.ts:56`（work index `03`）与 `nav.ts:75`（learn index `03`） |
| 3 | 后台 8 区块 23 Tab 与「后端已有能力」不匹配，至少 4 项能力**零入口** | 审计日志 `/api/admin/audit`、AI 评测 `/api/ai/eval`、系统指标 `/api/admin/metrics`、OpenAPI `/api/openapi.json` |
| 4 | 后台菜单**不按角色过滤**，`editor` 能看到管理员页，点进去只会收到 403 | `AdminShell.tsx:23-111` 静态渲染；`AdminApp.tsx:108-136` 无 role 分支 |
| 5 | 菜单、路由、sitemap 三者已经漂移：`/me/timeline` 在 sitemap 里但无路由；`/work/*` 有路由但已从 3 个导航容器隐藏 | `scripts/gen-seo.mjs:60-73`；`src/App.tsx:50-52`；`nav.ts:61-64` |

**最该先修的 8 件事**（诊断见第 3 章，方案见第 4 章）：

1. 消除一级菜单编号重号，重建 01—05 编号体系。
2. 把"百宝箱"从「隐身但有入口」改成"明确的二级归属"，并从 ⌘K 去重。
3. 删除死代码 `adminNav`，后台菜单只保留 `AdminShell.sections` 一份真源。
4. 后台补「审计日志」「AI 评测」「会话管理」三个已有接口的入口。
5. 后台菜单按 `role` 过滤，`editor` 不再看到账号/系统设置。
6. 阅读页补「收藏 / 分享 / 相关阅读」，评论从 localStorage 收口到服务端。
7. sitemap 与真实路由对齐，删除 `/me/timeline`。
8. 新增 `check-menu.mjs`，把"菜单↔路由"一致性纳入 `npm run check`。

---

## 1. 系统全景

### 1.1 运行形态（双轨降级）

| 层 | 未配 `VITE_API_BASE` | 已配 `VITE_API_BASE` |
|---|---|---|
| 内容读取 | `src/data/*.ts` 常量 | `services/content.ts` → `/api/content/:domain`，失败回落本地 |
| 后台写入 | 抛 `NotSupportedError`，UI 明确禁用 | 真实写 `server/data/*.json`，带 `If-Match` 乐观锁 |
| 留言 | localStorage（标注"仅你可见"） | 提交 → 待审 → 通过后上墙 |
| 文件 | `public/files/*` 静态下载 | 签名直传 + 公开/私密 + 短链分享 |
| 埋点 | 本机会话样本 | `POST /api/track` + 管理端聚合 |
| AI | 作者手写预置问答 | 模型 SSE → 检索摘录 → 预置，三级降级 |

这个双轨设计是项目最大的工程优点，也是菜单问题的来源：**同一个菜单项在两种模式下能力不同，但菜单本身没有任何视觉区分**（只有后台顶部一条 DEMO 横幅）。

### 1.2 三层职责边界

| 层 | 目录 | 职责 | 规模 |
|---|---|---|---|
| 前端 | `src/` | 页面、组件、5 套主题、适配层 `services/`、本地存储 `lib/storage.ts` | 前台 13 个页面组件（`pages/` 12 个 + AI 分身页）+ 后台 9 个页面组件（另有 `AdminApp` 壳） |
| 后端 | `server/` | 零依赖 `node:http`，11 个路由文件，JSON 原子写持久化 | 134 条接口（以 `route()` 注册计） |
| AI | `server/ai/` + `src/features/ai-avatar/` | 网关、RAG、Prompt、安全、用量、数字人四件套 | 服务端 7 个模块 + 前端 1 个 feature 目录 |

### 1.3 路由清单（前台 16 条 + 后台 1 条）

| 路径 | 组件 | 入口位置 | 备注 |
|---|---|---|---|
| `/` | `Home` | 底栏 01 / 顶栏 / 页脚 | 3D 房间 iframe，顶部菜单在首页隐藏 |
| `/ai` | `AICharacter` | 底栏 / 顶栏 / 页脚 | `?tab=chat\|voice\|avatar` 三个子态 |
| `/learn` | `Learn` | 底栏 / 顶栏 / 页脚 | 分类 + 标签 + 搜索 |
| `/learn/:id` | `Reader` | 文章卡片 | 无独立菜单入口（正确） |
| `/work` | → `/work/toolbox` | 已隐藏 | 重定向 |
| `/work/toolbox` | `Toolbox` | 仅页脚 / ⌘K | 一级项隐藏，入口寄居「AI知识库」组 |
| `/work/files` | `Files` | 仅页脚 / ⌘K | 同上 |
| `/life` | → `/life/moments` | 重定向 | — |
| `/life/moments` | `Moments` | 二级菜单 | 默认入口 |
| `/life/travel` | `Travel` | 二级菜单 | — |
| `/life/love` | `Love` | 二级菜单 | — |
| `/life/music` | `MusicBox` | 二级菜单 | — |
| `/me` | → `/me/guestbook` | 重定向 | — |
| `/me/media` | `Media` | 二级菜单 | — |
| `/me/guestbook` | `Guestbook` | 二级菜单 | 默认入口 |
| `/me/friends` | `Friends` | 二级菜单 | — |
| `/admin/*` | `Admin` | 顶栏齿轮 / 页脚 / 「我的」分组胶囊 | 8 区块 23 Tab |

### 1.4 规模数据（用于判断"菜单是否承载得住"）

| 指标 | 数值 | 对菜单的含义 |
|---|---|---|
| 前台可见一级项 | 5 | 桌面顶栏空间充裕，移动底栏刚好 |
| 前台二级入口 | 17（含隐藏组的 2 个） | 单个下拉最长 4 项，不需要分级 |
| 后台一级区块 | 8 | 侧栏一屏放得下，但移动抽屉偏长 |
| 后台 Tab | 23 | 二级导航全部塞在页面内部，无面包屑 |
| 后端接口 | 134 | 菜单只覆盖约 85%，剩余为运维/开发者接口 |
| AI 入口 | 3 个（右下助手 / 阅读页上下文 / AI 分身） | 入口分散，缺少统一"AI 中心" |

---

## 2. 菜单现状盘点

### 2.1 五个导航容器，共用一份 `navItems`

| 容器 | 代码位置 | 过滤规则 | 当前结果 |
|---|---|---|---|
| 桌面顶部主导航 | `Layout.tsx:337` | `!hideInTopNav` | 首页 / 生活 / AI知识库 / AI分身 / 我的（5 项） |
| 移动顶部分栏导航 | `Layout.tsx:291` | 只渲染当前分组 `children`，`noDropdown` 不渲染 | 首页不显示；`/work/*` 被映射到 learn 组 |
| 移动底部主菜单 | `Layout.tsx:678` | `!hideInBottomNav` | 首页 / 生活 / AI知识库 / AI分身 / 我的（5 项） |
| 页脚 5 组导航 | `Layout.tsx:966` | `!hideInFooter` | 首页 / 生活 / AI知识库 / AI分身 / 我的（5 组） |
| ⌘K 命令面板 | `Layout.tsx:522-529` | **无过滤**，`navItems.flatMap` | 6 个一级 + 17 个二级，共 23 条菜单命令 |

**第一个结构性问题**：前四个容器都做了过滤，唯独 ⌘K 没有。结果是「百宝箱」在界面上"不存在"，但在搜索里以 `百宝箱 · 首页` 的形式出现一次，又以「AI知识库」子项出现一次，共 **3 次重复**（一级项 + work.children + learn.children）。

### 2.2 前台菜单矩阵

| 一级 | 编号 | 默认落地 | 二级项 | 桌面顶栏 | 移动底栏 | 页脚 | ⌘K |
|---|---|---|---|---|---|---|---|
| 首页 | 01 | `/` | 今日概览 `#top` / 精选项目 `#projects` / 技能图谱 `#skills` / 竞赛荣誉 `#awards` | ✅（无下拉） | ✅ | ✅ | ✅ |
| 生活 | 02 | `/life/moments` | 朋友圈 / 旅拍相册 / 恋爱记录 / 音乐盒 | ✅ | ✅ | ✅ | ✅ |
| 百宝箱 | **03** | `/work/toolbox` | 百宝箱 / 资源中心 | ❌ | ❌ | ❌ | ✅ |
| AI知识库 | **03** | `/learn` | 知识库 / 百宝箱 / 资源中心 | ✅ | ✅ | ✅ | ✅ |
| AI分身 | 04 | `/ai` | 声音克隆 / 形象复刻 / 数字人对话 | ✅ | ✅ | ✅ | ✅ |
| 我的 | 05 | `/me/guestbook` | 自媒体矩阵 / 留言弹幕墙 / 友链 | ✅ | ✅ | ✅ | ✅ |

**读法**：表中「百宝箱」一行全为 ❌，但它是 `navItems` 的正式成员，仍参与页脚分组生成与 ⌘K 索引，所以"隐藏"只是隐藏了触发按钮，没有隐藏语义。

### 2.3 首页锚点菜单 vs 实际区块

| 首页实际 `<section>` | 是否有菜单入口 |
|---|---|
| `#projects`（`Home.tsx:264`） | ✅ 精选项目 |
| `#skills`（`Home.tsx:494`） | ✅ 技能图谱 |
| `#awards`（`Home.tsx:651`） | ✅ 竞赛荣誉 |
| `#scenes`（`Home.tsx:1051`） | ❌ 无入口 |
| 联系区（`Home.tsx:1280`） | ❌ 无入口（只有页脚「交个朋友」弹窗） |
| 3D 房间首屏 | ✅ 今日概览 `#top`（实际是锚到页顶，不是区块 id） |

首页缺 2 个入口，其中 `#scenes` 是"生活切片"，恰好是引导用户去 `/life/*` 的自然跳板，currently 完全靠底栏硬切。

### 2.4 后台菜单矩阵

| 区块 | Tab | 前端页面 | 主要后端接口 | 入口情况 |
|---|---|---|---|---|
| 首页总览 | 总览 / 数据看板 | `OverviewPage` / `AnalyticsPage` | `/api/admin/overview`、`/api/admin/analytics/*` | ✅ |
| 内容管理 | 文章 / 项目 / 动态 | `ContentPage` | `/api/content/:domain*` | ✅ 但「审核」混在文章 Tab 的状态筛选里 |
| 简历管理 | 解析 / 模块 / 版本 | `ResumeAdminPage` | `/api/admin/resume*`、`/api/resume/parse` | ✅ 但前台简历页已下线 |
| 文件资源 | 上传 / 分享 / 清理 | `FilesAdminPage` | `/api/files*`、`/api/admin/files/*` | ✅ |
| 互动审核 | 弹幕 / 留言 / 友链 | `ModerationPage` | `/api/guestbook*`、`/api/admin/friend-requests*` | ✅ |
| AI 配置 | 模型 / 提示词 / 用量 | `AiConfigPage` | `/api/ai/models`、`/api/ai/prompts`、`/api/ai/usage`、`/api/ai/feedback` | ⚠️ 评测 `/api/ai/eval` **无入口** |
| 个人中心 | 资料 / 账号 / 安全 | `ProfilePage` | `/api/admin/profile`、`/api/admin/users`、`/api/admin/tokens`、`/api/admin/security`、`/api/admin/sessions` | ✅ |
| 系统设置 | 主题 / SEO / 备份 | `SettingsPage` | `/api/admin/settings`、`/api/admin/seo/*`、`/api/admin/backup*`、`/api/admin/config/*` | ✅ |

**后台能力-菜单缺口清单**（接口存在、前端服务函数存在、页面无调用）：

| 后端接口 | 服务层函数 | 现状 | 建议落点 |
|---|---|---|---|
| `GET /api/admin/audit` | `getAudit()`（`admin.ts:67`） | **零调用** | 个人中心 → 新增「审计日志」Tab |
| `GET /api/ai/eval` | 无前端函数 | **零调用** | AI 配置 → 新增「评测」Tab |
| `GET /api/admin/metrics` | 无前端函数 | 零调用（运维用） | 系统设置 → 新增「运行状态」 |
| `GET /api/openapi.json` | 无前端函数 | 零调用 | 系统设置 → 「开放接口」下载 |
| `GET /api/admin/security/logins` | `getLoginLogs()` | 仅安全 Tab 内嵌 | 可保留 |
| `POST /api/admin/report` | `generateReport()` | 总览内嵌 | 可保留 |

### 2.5 四向核对结果（菜单 / 路由 / 接口 / SEO）

| 核对项 | 结果 | 证据 |
|---|---|---|
| 菜单 → 路由 | 17 条菜单目标全部有路由 | `App.tsx:44-63` |
| 路由 → 菜单 | `/learn/:id` 无菜单（合理）；`/work/*` 无可见菜单（问题） | 同上 |
| sitemap → 路由 | `/me/timeline` **无路由**；`/me` 与 `/work/*` 是重定向/隐藏页 | `gen-seo.mjs:60-73` |
| 后台菜单 → 后台页面 | 23 Tab 全部有对应页面分支 | `AdminApp.tsx:108-136` |
| 后台菜单 → 权限 | 无 role 过滤 | `AdminShell.tsx:23-111` |
| 前台菜单 → 后台内容域 | 前台 6 个内容域与后台 3 个可写域（articles/projects/moments）不对齐 | `server/routes/content.mjs:34-60` |

---

## 3. 问题诊断（16 项）

> 每条都给出证据行号、影响面、建议动作、优先级与改动面（S ≤ 10 行 / M ≤ 1 个组件 / L 跨模块）。
> 优先级：P0 影响可信度或直接误导访客；P1 影响可用性；P2 体验优化；P3 可选。

### MENU-01 一级编号重号（P0，S）

- **现象**：`03` 同时属于「百宝箱」和「AI知识库」，实际渲染出 `01 02 03 03 04 05`。
- **证据**：`src/data/nav.ts:56`、`src/data/nav.ts:75`。
- **影响**：桌面顶栏 hover 时序号可见（`Layout.tsx:372` 在 `xl` 断点显示 `item.index`），重号会被细心的访客发现，直接损伤"作品集"的严谨感。
- **建议**：编号只在"可见一级项"中分配。把 `work` 的 `index` 改为 `03A` 或移出编号序列；`learn` 保持 `03`，`ai` → `04`，`me` → `05`。

### MENU-02 百宝箱"隐形但处处有脚印"（P0，M）

- **现象**：三个 `hideIn*` 全为 true，但 `children` 仍被页脚与 ⌘K 消费；⌘K 里同一目标出现 3 次。
- **证据**：`nav.ts:61-69`、`Layout.tsx:337/678/966`（均有过滤）、`Layout.tsx:522`（无过滤）。
- **影响**：搜索是最容易被用来"验证站点结构"的功能，重复项会让 ⌘K 看起来像没维护。
- **建议**：给 `navItems` 增加 `surfaces: ('top'|'bottom'|'footer'|'palette')[]` 单一字段替换 3 个布尔；⌘K 只取 `surfaces.includes('palette')` 的项，并按 `to` 去重。

### MENU-03 移动底栏注释与实现不符（P1，S）

- **现象**：`Layout.tsx:655` 注释写「首页 / AI分身 / AI知识库 / 百宝箱 / 生活 / 我的（6 个）」，实现只渲染 5 个。
- **证据**：`Layout.tsx:660` 的 `tabIcons` 仍保留 `work: Box`，成为孤儿映射。
- **影响**：后续维护者会按注释去"找第 6 个图标"，误改过滤条件，把底栏挤成 6 列（375px 宽下每项 62px，`AI知识库` 四个字会换行）。
- **建议**：注释改为 5 项并说明"百宝箱下移到 AI知识库 二级"；删除 `tabIcons.work` 或改为注释说明保留原因。

### MENU-04 `adminNav` 是死代码（P1，S）

- **现象**：`nav.ts:109-116` 定义 6 项后台菜单（仪表盘/内容管理/文章审核/留言审核/资源管理/站点设置），全仓库 **零引用**。
- **证据**：全量 `grep adminNav` 仅命中定义处。
- **影响**：它和 `AdminShell.sections`（8 区块 23 Tab）是两套互不相同的后台 IA。任何人读 `nav.ts` 都会先被这 6 项误导。
- **建议**：直接删除；后台 IA 唯一真源放在 `AdminShell.sections`。

### MENU-05 「文章审核」无独立入口（P1，M）

- **现象**：内容管理 → 文章 Tab 内有 `STATUS_FILTERS = ['全部','已发布','待审核','草稿','已下线']`，但侧栏没有任何"待审"角标（只有「互动审核」有 badge）。
- **证据**：`ContentPage.tsx:85-93`；`AdminShell.tsx:134`（badge 只算 `review`）。
- **影响**：`pending` 状态的文章不会主动提示，站点的"发布流程"实际靠人肉巡检。
- **建议**：后台 badge 聚合 `guestbook pending + articles pending + friend-requests pending`，或在内容管理区块加角标。

### MENU-06 阅读页缺闭环入口（P0，L）

- **现象**：`Reader` 只有三级目录 + 阅读进度 + 评论（localStorage），**没有收藏、分享、相关阅读、订阅**。
- **证据**：`Reader.tsx:300-303` 注释明确"文章末尾评论区（本机存储）"；`Reader.tsx:366-372` 提交后提示"只你自己看得到"。
- **影响**：文章是站点最有价值的资产，读完没有任何"留下来"的动作；评论与站内留言板（已服务端化）能力不一致。
- **建议**：见 5.1.4 的 FE-06 落地卡；P0 先做「收藏 + 相关阅读（同分类按标签重合度）+ 海报」，复制链接已有，P1 再做评论服务端化。

### MENU-07 差异化分享资产没有入口（P1，L）

- **现象**：产品的两个差异化方向——数字人分享页 `/a/:token`、简历在线版 `/r/:token`——**路由不存在、后端无对应表**。现有 `/api/files/share` 只服务于文件。
- **证据**：`App.tsx:44-63` 无 `/a/*`、`/r/*`；`server/routes/` 无 share 实体。
- **影响**：AI 分身与简历都无法"发出去"，只能被站内访问，传播半径被锁死在域名内。
- **建议**：Q1/Q2 裁定后再动工；本期只做菜单占位不做实现（避免半成品入口）。

### MENU-08 首页区块入口缺失（P2，S）

- **现象**：`#scenes`、联系区无菜单锚点。
- **证据**：`Home.tsx:1051`、`Home.tsx:1280`。
- **建议**：首页 children 补 `{ label: '生活切片', to: '/#scenes' }`；联系区用 `ConnectModal` 而非锚点（当前已有全局「交个朋友」，可不加）。

### MENU-09 sitemap 与路由漂移（P0，S）

- **现象**：`/me/timeline` 被写进 sitemap，但路由表里没有；同时 `/me`、`/work/toolbox`、`/work/files` 是重定向或隐藏页。
- **证据**：`gen-seo.mjs:60-73` vs `App.tsx:50-63`。
- **影响**：搜索引擎抓到 404，直接影响收录质量；`/work/*` 是隐藏导航页却被标 `priority 0.9`，权重分配错误。
- **建议**：sitemap 改为从路由表派生；删除 `/me/timeline`，`/me` 不收录，`/work/*` 降为 `0.5`。

### MENU-10 简历"幽灵菜单"（P0，M）

- **现象**：前台 `/work/resume` 已下线（`App.tsx:50` 直接重定向到 toolbox），但后台「简历管理」8→3 个 Tab 仍在，`gen-seo` 与 README 仍提简历页。
- **证据**：`App.tsx:50`；`AdminShell.tsx:45-55`；`prerender.mjs:321` 注释「简历页已下线」；`README.md:71` 仍写"生成 9 个静态页（含简历）"。
- **影响**：PRD 主线是"简历 + 作品集"，前台却把简历藏掉了，后台却还在维护简历解析/版本——叙事断裂，访客看不到最有说服力的内容。
- **建议**：Q1 裁定。若恢复，用 `/work/resume` 或 `/r/:token`；若确认不做，后台简历管理降级为"数据源"，菜单改名为「简历数据」，避免暗示前台存在。

### MENU-11 移动端 AI 页顶栏整条隐藏（P2，M）

- **现象**：`isAiPage` 时 `<header>` 加 `hidden lg:block`，移动端没有任何全局导航，只有底栏；AI 三个子态只能靠页内 tab。
- **证据**：`Layout.tsx:251`、`Layout.tsx:162`。
- **影响**：进入 AI 页后失去"回知识库/去留言"的横向路径，只能先回底栏。对沉浸式设计是合理取舍，但缺少一个"退出/返回"的显性出口。
- **建议**：保留沉浸式，但在页面右上角加一个半透明的「× 返回首页」或复用底栏（底栏 `z-80` 已在，实际可见）。重点是**页内 tab 与 URL 同步**，当前 `?tab=` 已同步，可保留。

### MENU-12 ⌘K 的信息密度与分组（P2，M）

- **现象**：结果按 `matchScore` 排序后平铺，`group` 只作为右侧小字；无"最近浏览"、无空态引导跳转到 AI 助手（有文案但无按钮）。
- **证据**：`Layout.tsx:532-647`。
- **建议**：结果按 group 分段（页面 / 文章 / 项目 / 快捷动作）；空态加「问 AI 助手」按钮直接 `openAssistant()`；补 `?` 快捷键说明。

### MENU-13 后台二级导航只在页内（P2，M）

- **现象**：侧栏只有 8 个一级区块，23 个 Tab 全靠页面内 tab 条；顶栏面包屑只有 `ADMIN / 区块名`，不含 Tab。
- **证据**：`AdminShell.tsx:228-232`；`AdminApp.tsx:91`。
- **影响**：深链接 `/admin/review/guestbook` 无法从面包屑判断位置；移动端抽屉里看不到 Tab。
- **建议**：面包屑补 `区块 / Tab`；移动抽屉展开当前区块的 Tab 列表。

### MENU-14 菜单无权限感知（P0，M）

- **现象**：`editor` 登录后侧栏与 `admin` 完全一致，包含「个人中心→账号（用户管理/Token/IP 白名单）」「系统设置」。
- **证据**：`AdminShell.tsx:23-111`（静态 `sections`）；`AdminApp.tsx:139`（只传 `section/pending`，不传 role）；后端多处 `requireRole(..., ROLE_ADMIN)`。
- **影响**：点进去满屏 403，是典型的"菜单骗人"。这也是安全体验问题：暴露了管理员功能的存在。
- **建议**：`sections` 增加 `roles: ('admin'|'editor')[]`；`AdminApp` 传入 `session.role` 过滤；对无权限路由做 `<Navigate>` 兜底。

### MENU-15 缺少帮助/快捷键/关于入口（P3，S）

- **现象**：全站只有 `⌘K` 一处快捷键提示（`Layout.tsx:445`）；后台无帮助入口。
- **建议**：页脚底行加「快捷键」按钮打开说明弹窗；后台侧栏底部加「帮助」。

### MENU-16 菜单与内容真源未统一（P1，L）

- **现象**：菜单里的计数（`figures.products`、`figures.awards`、`totalFollowers`）直接读 `src/data/*` 常量，后台改了内容不会反映到菜单描述里。
- **证据**：`nav.ts:33-35`、`nav.ts:102`。
- **影响**：菜单副标题是"第一眼事实"，写死会让"后台可运营"的承诺失效。
- **建议**：菜单描述里的数字改为水合后的派生值（`hydrate.ts` 已在做数组原位替换，可复用 `wyx:data-hydrated` 事件），或改为无数字的定性描述。

---

## 4. 完善方案

### 4.1 IA 原则（先定规则，再改代码）

| 原则 | 说明 | 反例（当前） |
|---|---|---|
| 一、入口必须有落点 | 每个菜单目标都能到达真实页面 | `/me/timeline` 在 sitemap 无路由 |
| 二、一个目标一个入口 | 同一 `to` 不在同一容器出现两次 | ⌘K 里百宝箱 3 次 |
| 三、可见性用白名单 | 用 `surfaces` 声明"出现在哪"，不用 3 个 `hide` 反推 | 3 个布尔组合出错 |
| 四、菜单即权限 | 菜单是权限的第一道可见边界 | editor 看到管理员页 |
| 五、编号只属于可见项 | 隐藏项不占编号 | `03` 重号 |
| 六、菜单描述可水合 | 数字来自运行时内容 | 粉丝数写死 |

### 4.2 前台 IA 三选一

| 方案 | 一级项 | 优点 | 代价 | 适配度 |
|---|---|---|---|---|
| **A. 收口为 5 项（推荐本期）** | 首页 / 生活 / AI知识库 / AI分身 / 我的 | 改动最小；移动底栏 5 列最稳；与现有实现一致 | 简历主线仍缺位 | ★★★★★ |
| **B. 恢复 6 项** | 首页 / 作品 / 博客 / 生活 / AI / 关于 | 与 PRD「简历+作品集」一致；叙事完整 | 底栏 6 列偏挤；需要恢复简历页与作品详情页 | ★★★☆☆ |
| **C. 重构为 5 项 + 简历二级** | 首页（含简历入口）/ 生活 / AI知识库 / AI分身 / 我的 | 不增一级项，又能把简历放回首页首屏 | 需要新增 `/work/resume` 或 `/r/:token` | ★★★★☆ |

**建议**：本期按 **A** 收口（清账），并把简历恢复列为 Q1 单独立项；若 Q1 判定恢复，直接走 **C**，不经过 B。

### 4.3 P0 前台改造清单（可直接排期）

| # | 动作 | 文件 | 验收 |
|---|---|---|---|
| F1 | `work` 的 `index` 改为 `03A` 或移出编号 | `src/data/nav.ts:56` | 顶栏序号 `01 02 03 04 05` 唯一 |
| F2 | 新增 `surfaces` 字段，替换 `hideInTopNav/hideInBottomNav/hideInFooter` | `src/data/nav.ts` + `Layout.tsx` 三处过滤 | 5 个容器行为不变；代码少 3 个布尔 |
| F3 | ⌘K 按 `surfaces` 过滤 + 按 `to` 去重 + 按 group 分段 | `Layout.tsx:521-541` | 搜索结果无重复；「百宝箱」只出现 1 次 |
| F4 | 更新底栏注释为 5 项，清理 `tabIcons.work` | `Layout.tsx:655-660` | 注释与渲染一致 |
| F5 | 首页 children 补 `#scenes` | `src/data/nav.ts:31-36` | 首页下拉 5 项 |
| F6 | sitemap 路由从路由表派生，删 `/me/timeline` | `scripts/gen-seo.mjs:60-73` | `sitemap.xml` 无死路由 |
| F7 | 阅读页补「收藏 / 分享 / 相关阅读」入口 | `src/pages/Reader.tsx` | 三按钮可用、分享可复制 |
| F8 | 后台角色过滤 | `AdminShell.tsx` + `AdminApp.tsx` | editor 看不到账号/系统 |
| F9 | 删除 `adminNav` | `src/data/nav.ts:109-116` | 全仓 grep 为 0 |
| F10 | 新增 `scripts/check-menu.mjs` 并接入 `check` | `package.json` | 故意改坏一个菜单能红 |

### 4.4 后台 IA 调整（8 → 9 区块 / 23 → 30 Tab）

| 区块 | 调整 | 新增 Tab | 依赖接口 |
|---|---|---|---|
| 首页总览 | 不变 | — | — |
| 内容管理 | 文章 Tab 增加「待审」角标 | — | `/api/content?scope=admin` |
| 简历管理 | 待 Q1；若确认为"仅数据源"则改名为「简历数据」 | — | — |
| 文件资源 | 不变 | — | — |
| 互动审核 | 增加「举报」子视图（当前举报只在留言详情里） | 举报 | `/api/guestbook?reported=1`（需新增查询参数） |
| AI 配置 | 增加「评测」 | 评测 | `GET /api/ai/eval`（**已有**） |
| 个人中心 | 增加「审计日志」 | 审计 | `GET /api/admin/audit`（**已有**） |
| 系统设置 | 增加「运行状态」「开放接口」 | 运行状态 / 开放接口 | `/api/admin/metrics`、`/api/openapi.json`（**已有**） |
| 帮助（新增，仅 admin） | 快捷键 / 关于 / 版本 | 2 | 无 |

> 注意：这 4 个新增 Tab **不需要新后端**，只是把已有接口接进菜单。这是本项目"投入产出比最高"的一类改动。

### 4.5 菜单单一真源设计

目标：菜单配置从"6 个布尔字段 + 5 处过滤 + 2 套后台 IA"收敛为 1 个类型 + 1 个渲染器。

```ts
// src/data/nav.ts（示意，落地时保持向后兼容）
export type Surface = 'top' | 'bottom' | 'footer' | 'palette'

export type NavChild = {
  label: string
  desc: string
  to: string
  icon?: string
  /** 不填 = 全部容器可见 */
  surfaces?: Surface[]
  /** 需要登录角色；不填 = 公开 */
  roles?: Array<'admin' | 'editor'>
}

export type NavItem = NavChild & {
  key: string
  en: string
  /** 仅可见一级项参与编号；隐藏项填 '' */
  index: string
  children: NavChild[]
  /** 桌面 hover 是否展开下拉 */
  dropdown?: boolean
}
```

渲染侧统一成一个纯函数，5 个容器只传 `surface`：

```ts
export function navFor(surface: Surface, role?: 'admin' | 'editor' | 'demo') {
  return navItems
    .filter((i) => (i.surfaces ?? ['top', 'bottom', 'footer', 'palette']).includes(surface))
    .filter((i) => !i.roles || (role && i.roles.includes(role)))
    .map((i) => ({ ...i, children: i.children.filter((c) => !c.surfaces || c.surfaces.includes(surface)) }))
}
```

配套校验（4.5 与第 6 章脚本共用）：

| 校验 | 规则 |
|---|---|
| 编号唯一 | 非空 `index` 不重复 |
| 目标可达 | 每条 `to`（去 `?/#`）能匹配路由模式 |
| 反向覆盖 | 每个非 allowlist 路由至少有 1 条菜单引用 |
| 容器配额 | `surface=bottom` 的项数 ≤ 5 |
| 重复入口 | 同一 `surface` 内 `to` 不重复 |
| 权限一致 | `roles` 与后端 `requireRole` 不冲突（人工复核项） |

### 4.6 功能入口补齐矩阵

| 缺失能力 | 建议入口位置 | 后端是否已有 | 优先级 |
|---|---|---|---|
| 文章收藏 | 阅读页右上 / 文章卡片 | ❌ 需新增（可先 localStorage → 后服务端） | P0 |
| 文章分享 | 阅读页右上（复制链接 / 海报） | 部分（`html2canvas` + `qrcode` 已装） | P0 |
| 相关阅读 | 阅读页底部 | ❌（可用本地标签重合度先算） | P0 |
| 文章评论 | 阅读页底部（替代 localStorage） | ❌ 需新增 `/api/comments` | P1 |
| 订阅（RSS/邮件） | 页脚 / 阅读页 | RSS 已有（构建期） | P1 |
| 简历在线版 | `/r/:token` | ❌ | P1（待 Q1） |
| 数字人分享 | `/a/:token` | ❌ | P1（待 Q2） |
| 搜索历史云同步 | ⌘K | ❌ | P3 |
| 快捷键帮助 | 页脚底行 | 无后端 | P3 |
| 后台审计日志 | 个人中心 | ✅ | P0 |
| 后台 AI 评测 | AI 配置 | ✅ | P0 |
| 后台运行状态 | 系统设置 | ✅ | P1 |
| 后台开放接口 | 系统设置 | ✅ | P2 |

---

## 5. 功能完善建议（47 项细化版）

> v1.1 细化口径：每项补齐 **状态 / 代码位置 / 用户可见后果 / 可执行做法 / 验收口径**，P0 项再展开为"落地卡"。
> 状态：**已有** = 代码已实现且可用；**部分** = 有基础实现但缺关键一环；**缺失** = 无实现。
> 优先级沿用：P0 本期 / P1 下期 / P2 观察 / P3 可选。改动面：S ≤ 10 行 / M ≤ 1 个组件 / L 跨模块（不预估工期）。

### 5.0 分布统计与 v1.0 结论纠正

**按优先级与状态分布：**

| 层 | 项数 | P0 | P1 | P2 | P3 | 已有 | 部分 | 缺失 |
|---|---|---|---|---|---|---|---|---|
| 前端 | 20 | 7 | 6 | 5 | 2 | 0 | 19 | 1 |
| 后端 | 15 | 2 | 5 | 6 | 2 | 5 | 9 | 1 |
| AI 服务 | 12 | 1 | 4 | 6 | 1 | 0 | 12 | 0 |

> 读法：前端 20 项里 19 项是"部分"——**前端不缺功能，缺的是把已有能力连成闭环**；后端有 5 项"接口已有、页面零入口"，是本项目投入产出比最高的一类改动。

**v1.0 需要纠正的 6 条结论**（本次逐行核对代码后发现，落地时以本表为准）：

| # | v1.0 原判断 | 核对结果 | 证据 |
|---|---|---|---|
| 1 | BE-09「发布后不自动重建索引，新文章搜不到」 | **不成立**。新建 / 状态变更 / 删除都会 `invalidate()`，下次检索懒重建 | `server/routes/content.mjs:145/157/176` |
| 2 | FE-06「阅读页无分享」 | **不准确**。已有「复制链接」按钮 | `src/pages/Reader.tsx:224-229` |
| 3 | FE-13 / AI-10「AI 分身无分享」 | **不准确**。已有「分享分身」+ 本地分享表 + 白名单清洗；缺的只是公网 `/a/:token` | `AICharacter.tsx:635-642/187-236`、`ShareDialog.tsx:141-143` |
| 4 | FE-12「自媒体矩阵无外链跳转」 | **不成立**。`p.url` 存在即渲染外链 | `src/pages/Media.tsx:96-101` |
| 5 | FE-17「搜索仅标题级」 | **需区分**：⌘K 索引只含元信息，但 `/learn` 页内搜索已覆盖标题+摘要+标签；缺的是正文级检索 | `articles.index.ts:1-8`、`Learn.tsx:36-44` |
| 6 | AI-10「会话存 localStorage」 | **需区分**：数字人会话存 `ai_chat_sessions`；AI 助手另走服务端 `/api/ai/sessions` | `AICharacter.tsx:146`、`ai.mjs:14` |

### 5.1 前端（20 项）

按「入口与导航 → 内容闭环 → AI 与体验」拆三张表，避免单表 9 列过宽；P0 项在 5.1.4 另给落地卡。

#### 5.1.1 入口与导航（FE-01~05）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| FE-01 | 一级菜单编号 | 部分 | `work` 与 `learn` 都写死 `index: '03'`（`nav.ts:56/75`）；桌面 `xl` 断点直接渲染 `item.index`（`Layout.tsx:372`） | hover 看到 `01 02 03 03 04 05`，作品集"严谨感"直接受损 | `index` 改可选；渲染前由 `navFor()` 对**可见项**按数组顺序生成 `01..05`，隐藏项不参与编号 | P0·S |
| FE-02 | 百宝箱入口 | 部分 | 三个 `hideIn*` 全为 true（`nav.ts:62-64`），但 `children` 仍被页脚（`Layout.tsx:966`）与 ⌘K（`Layout.tsx:522`）消费，且 ⌘K 无过滤 | 搜「百宝箱」命中 3 条（一级 + `work.children` + `learn.children`），像没维护 | 引入 `surfaces`（取值 top / bottom / footer / palette 的数组）替代 3 个布尔；⌘K 只取含 `palette` 的项并按 `to` 去重（保留 `group=页面` 优先） | P0·M |
| FE-03 | 移动底栏 | 部分 | 注释写「6 个」（`Layout.tsx:655`），实际过滤后渲染 5 个（`678`）；`tabIcons.work` 成孤儿（`660`） | 维护者按注释找第 6 个图标，误改会把 375px 挤成 6 列（每项 62px，`AI知识库` 换行） | 注释改 5 项并写明「百宝箱已下移到 AI知识库 二级」；删除 `tabIcons.work` | P0·S |
| FE-04 | 首页锚点 | 部分 | 菜单只有 `#top/#projects/#skills/#awards`（`nav.ts:31-36`）；首页实际还有 `#scenes`（`Home.tsx:1047`） | 「现场瞬间」只能靠滚动发现，且它本是通往 `/life/*` 的自然跳板 | 首页 `children` 补 `{ label: '生活切片', to: '/#scenes' }`；联系区不加锚点（全局「交个朋友」已覆盖） | P0·S |
| FE-05 | ⌘K | 部分 | 结果按 `matchScore` 平铺（`Layout.tsx:522`），`group` 只作右侧小字；空态只有文案无按钮（`607-613`） | 结果不成组、空态"断头"（提示问 AI 但没有入口） | 结果按 `group` 分段（页面 / 文章 / 项目 / 快捷动作）；空态加「问 AI 助手」按钮调 `openAssistant()`；补 `?` 快捷键说明 | P0·M |

#### 5.1.2 内容闭环（FE-06~12、17、20）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| FE-06 | 阅读页 | 部分 | 目录 + 进度 + 字号三档 + 「复制链接」已有（`Reader.tsx:224-238`）；无收藏、无海报、无相关阅读、无订阅 | 读完没有"留下来"的动作，文章资产不沉淀 | P0 做三件套：收藏（先本地 `STORAGE_KEYS.articleStars`）+ 相关阅读（同分类按标签重合度 Top3，排除当前文）+ 海报（`html2canvas` 已装）；订阅归 P1 | P0·L |
| FE-07 | 文章评论 | 部分 | 本机评论，明确「只你自己看得到」（`Reader.tsx:300-303/366-372`）；服务端无 comments 路由 | 评论孤岛，与已服务端化的留言板能力不一致 | 新增 `/api/comments`，复用 `review-rules` 与留言审核状态机；前端沿用 `origin: local / server` 明示 | P1·L |
| FE-08 | 知识库列表 | 部分 | 仅分类 / 标签 / 标题+摘要搜索（`Learn.tsx:36-44`），无排序、无系列、无订阅 | 文章变多后找不到"最新"与"成体系" | 加排序（最新 / 最热）；系列=同 `category` 顺序阅读；订阅按钮指向 `/rss.xml` + 邮件占位 | P1·M |
| FE-09 | 资源中心 | 部分 | 搜索 + 分类 + 收藏（`Toolbox.tsx:106/157`）+ 复制正文（`237`）；文件有下载与收藏（`Files.tsx:16-30/117`）；无最近下载 | 重复下载靠记忆 | 本地记录最近下载（上限 20，含 id/时间），Toolbox 与 Files 共用；分享沿用现有复制链接 | P2·M |
| FE-10 | 留言墙 | 部分 | 真实/预置分层（`Guestbook.tsx:51`），点赞 + 举报（`93-118`）；无「我的」筛选 | 自己发的留言刷新后找不到 | 本地记录自己提交的 id + 时间，加「我的」筛选项；服务端留言用返回的 `status` 回显审核态 | P1·M |
| FE-11 | 友链 | 部分 | 提交后仅 toast「审核通过后会出现在这里」（`Friends.tsx:22-24/143`），刷新即丢 | 不知道进度，容易重复提交 | 提交成功后在表单上方保留「待审核」卡片（本地存 id + 时间）；不做查询接口 | P2·S |
| FE-12 | 自媒体矩阵 | 部分 | 外链已按 `p.url` 渲染（`Media.tsx:96-101`）；无内容系列聚合 | "一个人运营 N 个平台"缺证据链 | 每个平台卡下方加「系列」入口（复用 `articles.category`），或明示「系列见知识库」 | P2·M |
| FE-17 | 搜索索引 | 缺失 | ⌘K 索引只含元信息（`articles.index.ts:1-8`）；页内搜索覆盖标题+摘要+标签（`Learn.tsx:36-44`）；正文级检索未接 | 搜代码片段 / 正文结论搜不到 | 接服务端已有 BM25 索引（复用 `indexer.mjs`，不把正文塞回入口包）；`/learn` 加「全文」开关 | P1·M |
| FE-20 | 模式提示 | 部分 | 留言（`Guestbook.tsx:340`）与友链（`Friends.tsx:143`）有 local/server 文案；收藏、评论、阅读进度没有 | 同一页面三种"存哪"说不清 | 抽一个 `<DataOriginBadge>`（`local` / `server` / `mixed`），用于收藏、评论、最近下载 | P1·S |

#### 5.1.3 AI 与体验（FE-13~16、18、19）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| FE-13 | AI 分身 | 部分 | 页内 tab 与 `?tab=` 已同步（`AICharacter.tsx:103-114`）；「分享分身」已有（`635-642`）走本地分享表；移动端整条顶栏隐藏（`Layout.tsx:251`） | 分享链接只在本机有效；移动端进入后无横向出口 | 分享升级 `/a/:token`（待 Q2）；移动端加「× 返回」浮层；分享弹窗区分「仅本机可打开」与「生成公网链接」 | P2·M |
| FE-14 | 声音克隆 | 部分 | `cloneVoice` 先调 MOSS-TTSD 生成参考音频，再 `setTimeout 1500ms` 模拟"处理"（`VoiceClone.tsx:257-296`）；按钮写「开始克隆 / 正在提取声音特征」（`430/592`） | 用户以为训练了专属模型，实际每次都要参考音频 | 文案改「音色参考（零样本）」；进度改「生成参考音色…」；弹窗解释"不上传训练、不生成模型文件" | P0·S |
| FE-15 | 形象复刻 | 部分 | 真实异步任务（ModelScope FLUX）；失败后无重试入口 | 失败只能整页重来 | 失败卡片加「重试」「换风格」两个按钮，复用已有任务参数 | P2·S |
| FE-16 | 首页 / 简历 | 部分 | 首页有 3D + 项目/技能/荣誉/生活；`/work/resume` 已重定向（`App.tsx:50`），后台简历 3 Tab 仍在（`AdminShell.tsx:45-55`） | PRD 主线「简历 + 作品集」在前台缺位 | 待 Q1：恢复 `/work/resume`（走 4.2 的 C 方案，放首页二级）或后台改名「简历数据」 | P1·L |
| FE-18 | 主题 | 部分 | 5 套主题 + `data-theme`；无「跟随系统」显式项 | 夜间自动切换要手动 | 主题项加「自动」，监听 `prefers-color-scheme`，存 `auto` 时实时跟随 | P3·S |
| FE-19 | 可访问性 | 部分 | skip-link / aria / reduced-motion 已有；无自动化 a11y | 回归只能靠人工 | 先做零依赖「键盘走查清单」；axe-core 需先解除测试框架约束（Q3） | P3·M |

#### 5.1.4 P0 落地卡（FE-01/02/03/04/05/06/14）

**FE-01 编号唯一**
- 做法：`NavItem.index` 改可选；新增 `withIndex(items)`，只对 `surface` 过滤后的可见项按数组顺序生成 `01..05`；`FooterNavSection` 不再直接读 `item.index`。
- 验收：顶栏 hover 序号 `01 02 03 04 05` 唯一；⌘K 不显示序号；页脚分组标题与序号一致。
- 风险：`index` 目前还被页脚/移动端复用，需全仓 `grep '\.index'` 后统一改注入点。

**FE-02 百宝箱单一入口**
- 做法：`NavChild`/`NavItem` 增 `surfaces?: Surface[]`；5 个容器统一走 `navFor(surface, role)`；⌘K 额外按 `to` 去重（一级项与子项同 `to` 时保留子项）。
- 验收：⌘K 搜「百宝箱」只出 1 条；顶栏 / 底栏 / 页脚与改造前逐项一致（截图对比）；`check-menu` 的「容器配额」通过。
- 风险：`noDropdown`（只管是否展开下拉）与 `surfaces`（管出现在哪）语义易混，必须在类型注释里写清。

**FE-03 注释与实现对齐**
- 做法：改 `Layout.tsx:655` 注释为 5 项；删 `tabIcons.work`。
- 验收：`grep 'work: Box'` 为 0；375px 截图底栏每项 ≥ 68px 且不换行。

**FE-04 补首页锚点**
- 做法：`nav.ts` 首页 `children` 追加 `#scenes`（置顶顺序放在「竞赛荣誉」后）。
- 验收：点击后滚动到「现场瞬间」；3D 首页模式下锚点仍可达（3D 是 iframe，滚动由父页承担，需实测）。
- 风险：首页 3D 模式高度锁定，锚点跳转可能被 iframe 拦截，必要时在父页加 `scrollIntoView`。

**FE-05 ⌘K 分段与空态**
- 做法：`items` 先按 `group` 分桶再平铺渲染；空态加按钮 `onClick={openAssistant}`；补 `?` 打开说明。
- 验收：输入 `zzz` 出现按钮且点击打开助手；结果按「页面 / 文章 / 项目 / 快捷动作」分段。
- 风险：`openAssistant` 在 `/ai` 下不渲染（`Layout.tsx:1017`），需在 `/ai` 时隐藏该按钮。

**FE-06 阅读页三件套**
- 做法：①收藏：`STORAGE_KEYS.articleStars` 存 id 数组，header 加星标按钮；②相关阅读：`articleMeta` 按 `category` 相同 + `tags` 交集数量排序取 3；③海报：复用 `html2canvas` + `qrcode`，生成 3:4 卡片（标题/作者/二维码）。
- 验收：收藏刷新后仍在；相关阅读 3 条且不含当前文；海报下载成功、二维码指向当前 URL。
- 风险：`html2canvas` 对自定义字体与 CSS 变量支持不稳，先在 1 套主题验证，再扩到 5 套。

**FE-14 声音克隆文案**
- 做法：改 4 处文案（按钮 / 进度 / 空态 / 弹窗说明），保留"克隆"但限定为"零样本音色克隆"。
- 验收：`grep '训练\|模型文件' VoiceClone.tsx` 仅剩解释性文案；不改任何接口参数与 1.5s 逻辑。
- 风险：这是"诚实性"修复，不是能力升级；文档与首页文案需同步，避免另一处仍写"训练"。

#### 5.1.5 P1+ 关键约束（避免做歪）

| 项 | 约束 |
|---|---|
| FE-07 评论服务端化 | 必须复用 `review-rules` 与留言同一套审核标准；落库前做 PII 过滤（沿用 `safety.mjs` 的 `filterOutput`） |
| FE-08 排序 | 「最热」依赖 BE-11；先做「最新」，不要用静态 `views` 冒充热度 |
| FE-16 恢复简历 | 必须同时改 `gen-seo.mjs` 与 `prerender.mjs`，否则又造一个"有页面无 SEO" |
| FE-17 全文检索 | 走服务端索引，不得把正文导回入口包（违反 `articles.index.ts` 既定分包约束） |
| FE-20 模式角标 | 文案必须与实际一致，禁止出现"已同步"但数据只在本机 |

### 5.2 后端（15 项）

分四组：**已有能力缺入口**（4 项，最划算）→ **存储与并发**（5 项，受 Q3/Q4 约束）→ **内容与数据**（4 项）→ **身份与质量**（2 项）。

#### 5.2.1 已有能力缺入口（BE-02~05）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| BE-02 | 审计日志 | 已有 | `GET /api/admin/audit`（`admin.mjs:179`，仅 admin）；服务函数 `getAudit()`（`admin.ts:65-68`）**零调用** | 后台看不到谁改了什么，出问题只能翻日志文件 | 个人中心加「审计」Tab：时间倒序 + `action` 筛选 + 只读 | P0·S |
| BE-03 | AI 评测 | 已有 | `GET /api/ai/eval` 读 `server/eval-report.json`（`ai.mjs:583-592`，仅 admin）；前端无函数 | 评测结果只躺在磁盘 | AI 配置加「评测」Tab：总分 / 分项 / 失败用例；404 时显示「先跑 `npm run eval:ai`」 | P0·S |
| BE-04 | 运行指标 | 已有 | `GET /api/admin/metrics`（`system.mjs:196`，仅 admin） | 运维只能 curl | 系统设置加「运行状态」：内存 / 存储体积 / jobs / 索引版本 | P1·S |
| BE-05 | 开放接口 | 已有 | `GET /api/openapi.json`（`system.mjs:334`，公开，缓存 1h） | 外部不知道本站有 OpenAPI | 系统设置加「开放接口」：下载 JSON + 复制 `servers` 地址 | P2·S |

#### 5.2.2 存储与并发（BE-01/06/07/08/13）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| BE-01 | 存储 | 部分 | JSON 文件 + 原子写 + 串行队列（`store.mjs`） | 无事务、无多实例、无复杂查询；数据量大后写放大 | SQLite 先行（Q3）；`getStores()` 返回的 `read/update` 接口保持不变，调用方零改动 | P1·L |
| BE-06 | 限流 / 配额 | 部分 | 进程内令牌桶 + JSON 计数（`usage.mjs`） | 重启清零；多实例各自计数 | Redis 版 `checkBudget/reserveQuota`；未配 Redis 时回退进程内并在后台显式标注"单实例" | P2·M |
| BE-07 | 任务队列 | 部分 | jobs 存 JSON（`system.mjs:60-95`，含 attempts / dead 标记） | 重启丢任务；无重试可视化 | jobs 落 SQLite；后台加「任务」视图（状态 / 尝试次数 / 错误） | P2·M |
| BE-08 | 对象存储 | 部分 | `env.upload.driver` 仅 local 实现（`files.mjs:101`） | 无 S3/OSS；多机部署文件不共享 | 加 S3 兼容驱动（Q4），签名直传 URL 改由驱动返回 | P2·L |
| BE-13 | 备份 | 部分 | 本地快照 + 计划任务 | 无异地容灾 | 备份产物直传对象存储，本地只留最近 3 份 | P3·M |

#### 5.2.3 内容与数据（BE-09~12）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| BE-09 | 内容索引 | 已有 | 新建 / 状态变更 / 删除均调用 `invalidate()`（`content.mjs:145/157/176`），下次 `getIndex()` 懒重建 | 重建开销落在首个请求；后台看不到索引版本 | 发布后 `setImmediate` 预热；`/api/ai/health` 暴露 `builtAt` + 文档数 + 耗时 | P1·S |
| BE-10 | 评论 | 缺失 | 无 `/api/comments` 路由 | 阅读页评论孤岛 | 新增路由：`GET` 公开只返回 published、`POST` 匿名 + 限流、`PATCH` 审核；模型复用 guestbook 的审核与举报字段 | P1·L |
| BE-11 | 文章统计 | 部分 | `/api/track` 只落 path / referrer / sessionHash / stayMs（`analytics.mjs:17`）；文章 `views` 是静态字段 | 阅读数不真实，排序"最热"没有依据 | 按 `articleId` 聚合 track 或新增 `POST /api/content/articles/:id/view`；保留静态值作基线 | P1·M |
| BE-12 | sitemap / RSS | 部分 | 构建期生成（`gen-seo.mjs`）；后台明确写「由构建期脚本生成」（`adminx.mjs:800`） | 发布后 sitemap 不更新，收录滞后 | 服务端 `GET /sitemap.xml`、`/rss.xml` 读运行时快照；保留静态文件作兜底 | P2·M |

#### 5.2.4 身份与质量（BE-14/15）

| ID | 模块 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| BE-14 | 登录 / 2FA | 部分 | scrypt + Cookie + RBAC；`twoFactor.available=false` 且给出原因（`admin.mjs:146`）；后台有「两步验证」面板（`ProfilePage.tsx:940`） | 无 TOTP | 维持「明确不可用」，不做假开关；若要接，先评审密钥托管方案 | P3·L |
| BE-15 | 契约测试 | 部分 | `check-api.mjs` 43 项手写 | 无 schema 版本化，接口改动靠人肉同步 | 用 `openapi.json` 生成 GET 用例；手写用例保留作行为断言 | P2·M |

#### 5.2.5 P0 落地卡（BE-02/03）

**BE-02 审计入口（与 MENU-14 角色过滤一起做）**
- 做法：`AdminShell.sections` 的 `profile.tabs` 加 `{ key: 'audit', label: '审计' }`；`AdminApp` 的 `profile` 分支把新 tab 透传给 `ProfilePage`；新增 `AuditPanel`（列：时间 / 操作者 / 动作 / 目标）。
- 验收：admin 能看到最近 40 条并按动作筛选；editor 看不到该 Tab（依赖 4.3 的 F8）。
- 风险：`/api/admin/audit` 只允许 admin；若先加 Tab 后做角色过滤，editor 点进去仍会 403——两项必须同批上线。

**BE-03 评测入口**
- 做法：`ai.tabs` 加 `{ key: 'eval', label: '评测' }`；新增 `EvalPanel` 调 `GET /api/ai/eval`；无报告时按 404 文案引导跑命令。
- 验收：无报告显示引导；有报告显示总分、12 个注入用例是否全部拦截、5 个上下文用例通过率。
- 风险：先读一份真实 `eval-report.json` 对齐字段，避免前端按想象写 schema。

### 5.3 AI 服务（12 项）

分四组：**问答主链**（5 项）→ **合规与配额**（2 项）→ **配置与运维**（3 项）→ **数字人**（2 项）。

#### 5.3.1 问答主链（AI-01~04、06）

| ID | 能力 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| AI-01 | 全站问答 | 部分 | SSE + JSON 双模；模型增量被"安全缓冲"，完整过滤后一次性 `write`（`ai.mjs:230-235/264-270`） | 首字延迟 ≈ 全量生成时间，长回答尤其明显 | 改「分块过滤」：按句 / 段边界切 delta，累积到安全边界即下发；保留一个 `STREAM_BUFFER=full` 开关用于回归对比 | P1·M |
| AI-02 | 检索 | 部分 | BM25 + 位置加权 + 标题重排（`rag.mjs`） | 无向量召回、无 rerank，同义问法召回差 | 接 embedding + RRF 融合，`retrieve()` 入参与返回结构保持不变 | P2·L |
| AI-03 | 引用 | 部分 | `verifyReferences` 覆盖率 < 0.5 标 `degraded`（`ai.mjs:266-268`） | 前端只显示角标，用户不知道下一步做什么 | 引用为空时给两个按钮：「换问法」/「看原文」，并附建议关键词 | P2·S |
| AI-04 | 上下文 | 部分 | 文章 / 小节注入（`Reader.tsx:53-63`）+ 追问感知（`ai.mjs:198-200`） | 无跨文章上下文 | 「接着上一篇」需用户显式选择，不做隐式推断（避免误导引用） | P3·M |
| AI-06 | 缓存 | 部分 | 6h + 500 条淘汰（`ai.mjs:99-103/192`）；key 含 `historyHash`（`183-190`） | 同一问题多轮后 history 变化 → 缓存难命中 | 缓存键只取**首问** + context + prompt 版本 + index 版本；history 只影响生成、不进键 | P2·S |

#### 5.3.2 合规与配额（AI-05/07）

| ID | 能力 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| AI-05 | 安全 / 合规 | 部分 | 注入拦截 + PII 过滤 + 输出过滤（`safety.mjs`）；拦截话术固定 | 无「AI 生成」标识，转发出去无法分辨 | 回答气泡加固定角标；`done` 事件带 `generatedBy: 'ai'`；导出 / 分享时保留标识 | P1·S |
| AI-07 | 配额 | 部分 | IP 日配额 + 月度 token 预算（`usage.mjs`） | 无用户级配额（无登录体系） | 维持匿名配额；后台用量 Tab 加「今日 / 本月剩余」只读卡片 | P2·S |

#### 5.3.3 配置与运维（AI-08/09/12）

| ID | 能力 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| AI-08 | Prompt | 部分 | 版本 + 回滚 + 多场景（`prompts.mjs`） | 无 diff，回滚前看不出改了什么 | 版本列表加 side-by-side 文本 diff（逐行对比，不引依赖） | P2·M |
| AI-09 | 模型 | 部分 | 自定义模型 + 主备 failover（`gateway.mjs`） | 无「场景 → 模型」绑定 | 增 `scene → model` 映射表（`prompt.scene` 已存在，直接复用） | P2·M |
| AI-12 | 评测 | 部分 | 40 问答 + 12 注入 + 5 上下文；报告落 `server/eval-report.json` | 只有当前一次，无趋势 | 每次 eval 追加 `eval-history.jsonl`（时间 + 总分 + 分项），后台展示近 5 次折线 | P1·M |

#### 5.3.4 数字人（AI-10/11）

| ID | 能力 | 状态 | 现状（代码事实） | 缺口（用户可见） | 建议（落地） | 优先级·面 |
|---|---|---|---|---|---|---|
| AI-10 | 数字人 | 部分 | 聊天 / STT / TTS / 形象四接口（`avatar.mjs:79/122/170/203`）；分享为本地表 + 白名单清洗（`ShareDialog.tsx:141-143`、`AICharacter.tsx:187-236`）；会话存 `ai_chat_sessions`（`146`） | 分享链接只在本机有效；会话不跨端 | `/a/:token` 服务端分享（待 Q2）：只存公开配置，禁 raw audio / face / `data:` / `blob:`；会话落库可选 | P1·L |
| AI-11 | 声音克隆 | 部分 | 零样本 MOSS-TTSD；前端 `setTimeout 1500ms` 模拟处理（`VoiceClone.tsx:257-296`）；按钮文案「开始克隆 / 正在提取声音特征」 | 文案暗示训练了专属模型，与实际能力不符 | 同 FE-14：统一改为「零样本音色参考」，弹窗解释"每次生成都基于参考音频" | P0·S |

#### 5.3.5 P0 落地卡（AI-11）

**AI-11 话术诚实化（与 FE-14 同一批改动，只改文案）**
- 做法：改 4 处——主按钮、进度文案、等待空态、分享 / 说明弹窗；统一口径「零样本音色克隆：用参考音频生成，不训练模型、不保存声纹」。
- 验收：`VoiceClone.tsx` 内不再出现「训练模型 / 专属模型」等表述；请求参数、1.5s 模拟逻辑、接口路径均不变。
- 风险：这是"诚实性"修复，不是能力升级；若产品后续确要真实训练，需另立项目（成本、合规、声纹授权）。

### 5.4 路线图（三阶段，带前置依赖）

| 阶段 | 主题 | 包含项 | 前置 / 依赖 | 完成标志 |
|---|---|---|---|---|
| **P0 · 清账** | 菜单不再骗人 | FE-01/02/03/04/05/06/14、BE-02/03、AI-11、MENU-14 | FE-02 的 `surfaces` 必须先于 `check-menu` 定稿；BE-02 必须与 F8 角色过滤同批 | `check-menu` 全绿；后台新增 2 个 Tab 有真实数据；editor 看不到管理员页；阅读页收藏可用 |
| **P1 · 闭环** | 内容有去处、数据有真源 | FE-07/08/10/16/17/20、BE-01/09/10/11、AI-01/05/10/12 | FE-07 依赖 BE-10；FE-08「最热」依赖 BE-11；FE-16 依赖 Q1；AI-10 依赖 Q2 | 评论跨端可见；发布后索引可观测；阅读页有收藏/相关阅读/海报；AI 输出带生成标识 |
| **P2 · 增长** | 传播与工程化 | FE-09/12/13/15、BE-04/06/07/08/12/15、AI-02/03/06/07/08/09、Q1/Q2 分享页 | BE-08 依赖 Q4；BE-06/07 依赖 Q3；AI-02 依赖索引规模足够 | `/a/:token`、`/r/:token` 可用；向量检索上线；sitemap 发布即更新 |

> P0 内部建议顺序：**FE-01 → FE-03 → FE-02 → FE-04 → FE-05 → FE-06 → FE-14 → BE-02 → BE-03**。先清"编号/注释/白名单"这类无争议项，再动阅读页与后台入口。

### 5.5 跨项依赖与阻塞

| 前置 | 被阻塞项 | 原因 |
|---|---|---|
| Q1 简历是否恢复 | FE-16、BE-12、MENU-10 | 不恢复就不该做 `/work/resume` 的 SEO 与 sitemap |
| Q2 是否做分享页 | FE-13、AI-10 | 无 `shares` 表时做 `/a/:token` 会变半成品 |
| Q3 数据库路线 + 测试框架是否解除 | BE-01、BE-06、BE-07、FE-19、BE-15 | SQLite / Redis / 单测 / a11y 自动化都被这条约束卡住 |
| Q4 对象存储选型 | BE-08、BE-13 | 驱动接口需先定 S3 兼容还是各家 SDK |
| Q5 评论是否服务端化 | FE-07、BE-10 | 不做则阅读页评论维持"本机可见"，必须在 UI 继续明示 |
| Q7 后台新增 Tab 范围 | BE-02~05 的排期 | 建议先做审计 + 评测，指标 / 开放接口延后 |
| FE-02 `surfaces` 定稿 | FE-01、FE-03、`check-menu` | 编号与容器过滤都依赖同一份渲染函数 |
| BE-11 真实阅读数 | FE-08「最热」、文章卡片排序 | 没有真实 views 时不能拿静态值冒充热度 |

### 5.6 本期明确不做（范围守则）

| 不做 | 原因 |
|---|---|
| `/a/:token`、`/r/:token` | Q2 未定；先做会造"入口但半成品" |
| 真实声音训练 / 声纹存储 | 成本与合规都高；本期只做话术诚实化 |
| 2FA 假开关 | 后端明确 `available=false`，加开关等于骗人 |
| 多实例 / Redis / 对象存储 | 依赖 Q3/Q4；单实例阶段不预先抽象 |
| 新增一级导航或新主题 | Q8 已确认：先清菜单账，不扩展示面 |
| 把正文塞进入口包做全文搜索 | 违反 `articles.index.ts` 的分包约束，改走服务端检索 |

### 5.7 第 5 章新增待裁定（D1—D6）

> 与第 7 章 Q1—Q8 不重复，属于"细化到实现层"才暴露的选择点；未确认前按"建议"列执行。

| ID | 问题 | 选项 | 建议 |
|---|---|---|---|
| D1 | 阅读页"分享"做到哪一步 | A 仅复制链接（现状）；B 加海报（html2canvas + 二维码）；C 加系统分享 API | **B**；移动端优先调 `navigator.share`，失败回落复制 |
| D2 | 阅读页"收藏"存哪 | A 本地 `articleStars`；B 服务端（需登录）；C 两者同步 | **A**（本期）；B 待有账号体系 |
| D3 | 相关阅读算法 | A 同分类 + 标签重合；B 仅同分类；C 接向量相似度 | **A**（零依赖、可解释）；C 随 AI-02 一起 |
| D4 | 后台是否加「帮助」区块 | A 不加，只在侧栏底部放入口；B 新增第 9 区块 | **A**（避免 8→9 区块的移动抽屉更长） |
| D5 | ⌘K 是否加「最近浏览」 | A 加（本地存 5 条）；B 不加 | **A**，与 FE-20 的本地/服务端角标一起做 |
| D6 | 声音克隆最终措辞 | A 「零样本音色参考」；B 「音色克隆（零样本）」 | **B**：保留用户熟悉的"克隆"，但必须带"零样本"限定 |

---

## 6. 门禁与验收

### 6.1 新增 `scripts/check-menu.mjs`（完整草案，零依赖）

作用：把"菜单 ↔ 路由 ↔ sitemap ↔ 后台 IA"的一致性从人工核对变成门禁。故意改坏任一菜单应能让 `npm run check` 变红。

```js
/**
 * 菜单一致性门禁（fx1 第 6.1 节）。
 * 校验：编号唯一 / 菜单目标可达 / 路由被菜单覆盖 / 底栏配额 / sitemap 无死路由 / 后台 IA 唯一。
 * 用法：node scripts/check-menu.mjs
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (p) => readFileSync(join(root, p), 'utf8')
const errors = []
const warn = []
const fail = (m) => errors.push(m)
const soft = (m) => warn.push(m)

/* ------------------------------ 1. 路由 ------------------------------ */
const app = read('src/App.tsx')
// 前台 Route 都是 Layout 下的相对路径；首页是 index。
const routes = new Set(['/'])
for (const m of app.matchAll(/<Route\s+path="([^"]+)"/g)) {
  const p = m[1]
  if (p === '*') continue
  if (p.startsWith('/admin')) { routes.add('/admin/*'); continue }
  routes.add('/' + p.replace(/^\//, ''))
}
// allowlist：不需要菜单入口的路由
const ROUTE_ALLOWLIST = new Set(['/learn/:id', '/admin/*', '/work', '/life', '/me', '/work/resume'])

/* ------------------------------ 2. 前台菜单 ------------------------------ */
const navSrc = read('src/data/nav.ts')
const navTargets = []
for (const m of navSrc.matchAll(/\bto:\s*'([^']+)'/g)) {
  const raw = m[1]
  const base = raw.split(/[?#]/)[0]
  if (base && base !== '/') navTargets.push(base)
}
// 路由模式匹配（:id → 任意段）
const patternHit = (target) =>
  [...routes].some((r) => {
    if (r === target) return true
    const re = new RegExp('^' + r.replace(/:[^/]+/g, '[^/]+').replace(/\//g, '\\/') + '$')
    return re.test(target)
  })
for (const t of navTargets) {
  if (!patternHit(t)) fail(`菜单目标无路由：${t}`)
}

/* ------------------------------ 3. 编号唯一 ------------------------------ */
const indexes = [...navSrc.matchAll(/\bindex:\s*'([^']*)'/g)].map((m) => m[1]).filter(Boolean)
const dupIndex = indexes.filter((x, i) => indexes.indexOf(x) !== i)
for (const d of new Set(dupIndex)) fail(`一级编号重复：${d}`)

/* ------------------------------ 4. 底栏配额 ------------------------------ */
const bottom = [...navSrc.matchAll(/\{[^{}]*?hideInBottomNav[^{}]*?\}/g)].length
const itemCount = (navSrc.match(/\bkey:\s*'[a-z]+'/g) ?? []).length
const bottomVisible = itemCount - bottom
if (bottomVisible > 5) fail(`移动底栏可见项 ${bottomVisible} > 5，375px 宽会换行`)

/* ------------------------------ 5. 后台 IA 唯一 ------------------------------ */
if (/export const adminNav\b/.test(navSrc)) {
  const used = new RegExp('adminNav').test(read('src/admin/AdminShell.tsx') + read('src/admin/AdminApp.tsx'))
  if (!used) fail('发现未使用的 adminNav 定义，后台 IA 存在两套真源')
}

/* ------------------------------ 6. sitemap 无死路由 ------------------------------ */
const seoSrc = read('scripts/gen-seo.mjs')
const seoPaths = [...seoSrc.matchAll(/\{\s*path:\s*'([^']+)'/g)].map((m) => m[1])
for (const p of seoPaths) {
  if (p === '/') continue
  if (!patternHit(p)) fail(`sitemap 路由无对应页面：${p}`)
}
for (const p of seoPaths) {
  if (['/work/toolbox', '/work/files', '/me'].includes(p)) soft(`sitemap 收录了隐藏/重定向页：${p}`)
}

/* ------------------------------ 7. 反向覆盖 ------------------------------ */
const covered = new Set(navTargets)
for (const r of routes) {
  if (ROUTE_ALLOWLIST.has(r) || r === '/') continue
  if (!covered.has(r)) soft(`路由无菜单入口（确认是否合理）：${r}`)
}

/* ------------------------------ 输出 ------------------------------ */
for (const w of warn) console.warn('⚠️  ' + w)
if (errors.length) {
  for (const e of errors) console.error('❌ ' + e)
  console.error(`\ncheck-menu 失败：${errors.length} 项`)
  process.exit(1)
}
console.log(`✅ check-menu 通过：路由 ${routes.size} 条，菜单目标 ${navTargets.length} 条，sitemap ${seoPaths.length} 条`)
```

接入 `package.json`：

```json
"check:menu": "node scripts/check-menu.mjs",
"check": "npm run check:data && npm run check:contrast && npm run check:budget && npm run check:markdown && npm run check:menu"
```

> 说明：脚本刻意用正则解析 TS 源码，不引入 AST 依赖（符合"新增依赖红线"）。若后续允许 ESLint，可换成 AST 版本。

### 6.2 验收清单

| # | 验收项 | 判定方式 |
|---|---|---|
| 1 | 一级编号唯一 | 顶栏 hover 序号 `01 02 03 04 05` |
| 2 | 百宝箱入口唯一 | ⌘K 搜「百宝箱」只出 1 条 |
| 3 | 底栏 5 项不换行 | 375px 视口截图 |
| 4 | 页脚 5 组 | 桌面 `lg` 断点计数 |
| 5 | 所有菜单可达 | `check-menu` 绿 |
| 6 | sitemap 无死路由 | `sitemap.xml` 每条可访问 |
| 7 | 后台 23 → 30 Tab 全部有页面 | 逐个点击 |
| 8 | editor 看不到账号/系统 | 用 editor 登录截图 |
| 9 | 后台 4 个新增 Tab 有真实数据 | 非 DEMO 模式 |
| 10 | 阅读页收藏/分享可用 | 手动操作 |
| 11 | 声音克隆文案不含"训练" | 文案检索 |
| 12 | `npm run verify` 通过 | CI |

### 6.3 回归命令

```bash
npm run check:menu          # 新增门禁
npm run check               # 数据 / 对比度 / 包体 / Markdown / 菜单
npm run verify              # build + check + API 契约 + AI 评测
```

---

## 7. 待确认清单（需你裁定后才动代码）

> 按项目既有习惯：分析文档先落盘，逐条列编号，确认后再实施。以下 Q1—Q8 是本文档中**必须由你拍板**的部分，其余内容均可直接执行。

### Q1 简历/作品集页是否恢复？

- 现状：`/work/resume` 已下线并重定向到百宝箱；后台简历管理仍保留 3 个 Tab。
- 选项：
  - **A（建议）** 恢复到 `/work/resume`，作为首页二级入口，不做一级项。
  - **B** 走 `/r/:token` 在线版（需要后端 share 表 + 访问统计）。
  - **C** 确认不做，后台菜单改名为「简历数据」，README 同步删掉简历页描述。
- 影响：MENU-10、FE-16、BE-12、AI-10。

### Q2 是否本期做数字人/简历分享页？

- 现状：`/a/:token`、`/r/:token` 均无路由、无表结构。
- 建议：不在 P0 做，避免出现"入口但半成品"。若接，需要新增 `shares` 表 + 只写公开配置白名单（沿用既有安全基线）。

### Q3 数据库路线与测试框架约束是否解除？

- 现状：JSON 文件 + 单进程；无 Vitest/Playwright/ESLint/Prettier。
- 建议：SQLite 先行；测试框架需你明确解除"不引入 Vitest"的历史约束后才接（否则 FE-19、BE-15 无法落地）。

### Q4 对象存储选型？

- 现状：`STORAGE_DRIVER=local`，S3 驱动未实现。
- 建议：S3 兼容（R2/OSS/MinIO 均可）。

### Q5 文章评论是否服务端化？

- 现状：localStorage，访客互不可见；留言板已服务端化。
- 建议：做，复用留言审核规则与 `review-rules`，新增 `/api/comments`（P1）。

### Q6 声音克隆的对外话术？

- 现状：前端"克隆"按钮 + 1.5s 模拟 + 零样本 TTS。
- 选项：**A（建议）** 文案改为"音色参考（零样本）"；**B** 接真实训练服务（成本高、合规要求高）。
- 影响：AI-11，P0 内可完成（纯文案）。

### Q7 后台新增 4 个 Tab 是否本期做？

- 说明：审计日志、AI 评测、运行状态、开放接口——后端全部已有，只差 UI。
- 建议：**做前两个（审计 + 评测）**，后两个归 P1/P2。

### Q8 是否同意"本期不新增页面/主题，先清菜单账"？

- 建议：同意。理由见第 0 章：当前瓶颈不是页面数量，而是入口可信度。

---

## 8. 附录

### 8.1 证据索引

| 主题 | 文件 | 关键行 |
|---|---|---|
| 前台菜单定义 | `src/data/nav.ts` | 22-107 |
| 后台死菜单 | `src/data/nav.ts` | 109-116 |
| 编号重号 | `src/data/nav.ts` | 56 / 75 |
| 桌面顶栏过滤 | `src/components/Layout.tsx` | 337 |
| 移动底栏过滤 + 注释 | `src/components/Layout.tsx` | 655-660 / 678 |
| 页脚过滤 | `src/components/Layout.tsx` | 966 |
| ⌘K 无过滤 | `src/components/Layout.tsx` | 521-541 |
| 后台 IA | `src/admin/AdminShell.tsx` | 23-111 |
| 后台页面映射 | `src/admin/AdminApp.tsx` | 108-136 |
| 无角色过滤 | `src/admin/AdminShell.tsx` / `AdminApp.tsx` | 139 |
| 阅读页本机评论 | `src/pages/Reader.tsx` | 300-303 / 366-372 |
| 首页区块 | `src/pages/Home.tsx` | 264 / 494 / 651 / 1051 / 1280 |
| sitemap 路由 | `scripts/gen-seo.mjs` | 60-73 |
| 简历页下线 | `src/App.tsx` / `scripts/prerender.mjs` | 50 / 321 |
| AI 安全缓冲牺牲首字 | `server/routes/ai.mjs` | 232-235 |
| AI 索引手动重建 | `server/routes/ai.mjs` | 565-571 |
| 数字人四接口 | `server/routes/avatar.mjs` | 79 / 122 / 170 / 203 |
| 声音克隆模拟 | `src/features/ai-avatar/components/ai/VoiceClone.tsx` | 257-300 |
| 审计接口无入口 | `src/services/admin.ts` | 67 |
| 后台 4 个新增 Tab 依赖 | `server/routes/adminx.mjs` / `system.mjs` / `ai.mjs` | — |

### 8.2 本文档不覆盖的内容

- 视觉设计稿与主题细节（属于 `theme/*` 与 `index.css`）。
- 3D 房间 iframe 的加载与交互（属于 `public/room-3d/*`，另有专项）。
- 部署与 Nginx 配置（属于 README 第 5 章）。
- 具体代码实现（待 Q1—Q8 裁定后按 P0 清单逐项落地）。

### 8.3 变更记录

| 版本 | 日期 | 内容 |
|---|---|---|
| v1.0 | 2026-11-29 | 首版：菜单现状盘点、16 项诊断、三层功能建议表、`check-menu` 门禁草案、8 项待确认 |
| v1.1 | 2026-11-29 | 第 5 章细化：47 项逐项补状态/位置/后果/验收；新增 5.0 分布与 6 条结论纠正、5.1~5.3 分组表与 P0 落地卡、5.4 依赖列、5.5 阻塞表、5.6 不做清单、5.7 D1—D6；修复 MENU-06 悬空引用 |

---

## 9. v1.1 细化完成报告

> 本节只对「第 5 章文档细化」负责，不代表 47 项建议已落地；本次改动未触碰任何业务代码。

### 9.1 已完成（文档层）

| # | 交付物 | 位置 | 说明 |
|---|---|---|---|
| 1 | 47 项逐项细化 | 5.1 / 5.2 / 5.3 | 每项补齐状态、代码位置、用户可见后果、可执行做法、优先级与改动面；ID 与 v1.0 完全一致，便于与第 3/4/6 章对照 |
| 2 | 分布统计 | 5.0 | 优先级 × 状态交叉表；结论：前端 19/20 为"部分"，后端 5 项"已有但零入口" |
| 3 | 结论纠正 | 5.0 | 列出 6 条 v1.0 与当前代码不符的判断，并给出证据行号 |
| 4 | P0 落地卡 | 5.1.4 / 5.2.5 / 5.3.5 | 共 10 张（FE 7 + BE 2 + AI 1），每张含做法 / 验收 / 风险 |
| 5 | P1+ 约束 | 5.1.5 | 5 条"避免做歪"的硬约束（审核复用、索引分包、SEO 同步等） |
| 6 | 路线图增强 | 5.4 | 三阶段加「前置 / 依赖」列，并给出 P0 内部执行顺序 |
| 7 | 阻塞矩阵 | 5.5 | 8 条前置 → 被阻塞项的对应关系 |
| 8 | 范围守则 | 5.6 | 6 项本期明确不做，防止范围蔓延 |
| 9 | 实现层待裁定 | 5.7 | D1—D6，与 Q1—Q8 不重复 |
| 10 | 引用修复 | 3 章 MENU-06 | 原「见 5.5 节」为悬空引用，改为指向 5.1.4 的 FE-06 落地卡 |

### 9.2 本次核对到的代码事实

| 事实 | 证据 | 对第 5 章的影响 |
|---|---|---|
| 索引在新建 / 状态变更 / 删除时已 `invalidate()` | `content.mjs:145/157/176` | BE-09 从"缺失"改为"已有"，缺口改为可观测性 |
| 阅读页已有「复制链接」与字号三档 | `Reader.tsx:224-238` | FE-06 缺口收敛为"收藏 / 海报 / 相关阅读 / 订阅" |
| 数字人已有「分享分身」+ 本地分享表 + 白名单清洗 | `AICharacter.tsx:635-642/187-236`、`ShareDialog.tsx:141-143` | FE-13 / AI-10 改为"缺公网分享页"，不是"无分享" |
| 自媒体矩阵已渲染平台外链 | `Media.tsx:96-101` | FE-12 缺口改为"系列聚合" |
| 页内搜索覆盖标题 + 摘要 + 标签 | `Learn.tsx:36-44` | FE-17 缺口改为"正文级检索" |
| 数字人会话存 `ai_chat_sessions`，助手会话走服务端 | `AICharacter.tsx:146`、`ai.mjs:14` | AI-10 表述改为"数字人会话不跨端" |
| 后台 23 Tab 中无审计 / 评测 / 指标 / 开放接口 | `AdminShell.tsx:23-111`、`AdminApp.tsx:108-136` | 支撑 BE-02~05 的"已有接口、零入口" |
| 内容 API 支持 10 个域，后台 UI 只暴露 3 个 | `content.mjs:24` | 佐证 2.5 节"前后台内容域不对齐" |
| sitemap 为 13 条静态路由，含 `/me/timeline` | `gen-seo.mjs:60-73` | 佐证 MENU-09 |
| `package.json` 无 `check:menu` | `package.json` scripts | 佐证第 6 章门禁尚未接入 |

### 9.3 未完成（本轮明确未做）

| # | 未做项 | 原因 / 后续 |
|---|---|---|
| 1 | 任何业务代码改动（`src/`、`server/`、`scripts/`） | 本轮只做文档；47 项仍是建议，运行时行为不变 |
| 2 | 创建 `scripts/check-menu.mjs` | 仍是第 6 章草案；需在 P0 排期时落地 |
| 3 | 跑 `npm run check` / `npm run verify` | 未触发构建，且新门禁尚未接入；P0 完成后必须跑 |
| 4 | 浏览器实测 FE-04 锚点、FE-06 海报 | 3D 首页 iframe 与 `html2canvas` 兼容性需真机验证 |
| 5 | Q1—Q8 的裁定 | 全部仍待你拍板，未擅自假定 |

### 9.4 待确认（按阻塞面排序）

| 排序 | 待确认 | 阻塞项 | 未回复时的默认动作 |
|---|---|---|---|
| 1 | Q3 数据库路线 + 是否解除测试框架约束 | BE-01/06/07、FE-19、BE-15 | 不做存储与自动化改造 |
| 2 | Q1 简历 / 作品集是否恢复 | FE-16、BE-12、MENU-10 | 按"仅数据源"处理，不改前台 |
| 3 | Q2 是否本期做分享页 | FE-13、AI-10 | 只做文案澄清，不做 `/a/:token` |
| 4 | Q5 评论是否服务端化 | FE-07、BE-10 | 维持本地评论 + 继续明示 |
| 5 | Q4 对象存储选型 | BE-08、BE-13 | 保持 local 驱动 |
| 6 | D1 分享形态（复制 / 海报 / 系统分享） | FE-06 实现范围 | 按"海报"实现，移动端优先系统分享 |
| 7 | D6 声音克隆最终措辞 | FE-14、AI-11 | 按「音色克隆（零样本）」实现 |
| 8 | D2—D5 | 收藏存储 / 相关阅读算法 / 后台帮助 / ⌘K 最近浏览 | 全部按 5.7 的"建议"列执行 |

### 9.5 建议下一步

1. **先回 D1、D6**：这两项只影响 P0 内的两个小改动，确认后即可动工。
2. **按 5.4 顺序做 P0**：FE-01 → FE-03 → FE-02 → FE-04 → FE-05 → FE-06 → FE-14 → BE-02 → BE-03。
3. **补门禁**：落地 `check-menu.mjs` 并把 `check:menu` 接入 `check`，再跑一次 `npm run verify`。
4. **P0 收尾时复审**：5.1.5 的约束、5.5 的依赖矩阵是否随 Q1—Q8 裁定发生变化。