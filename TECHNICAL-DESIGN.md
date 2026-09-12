# 文献聚合搜索 Web 首版技术设计

设计日期：2026-09-11

规模复核日期：2026-09-11

依据文件：

- `文献聚合搜索 Web 产品 PRD.md`
- `文献聚合搜索 Web 产品项目交接文档.md`
- `首版数据源能力验证.md`
- `OPEN-SOURCE-COMPARISON.md`

## 1. 设计目标

为每天约 10 位用户、每人约 10 次搜索的小规模首版选择一套：

- 组件少、初期成本低。
- 前后端尽量使用同一种语言。
- 适合代码初学者在 AI 辅助下理解、修改和排错。
- 能保护 OpenAlex 平台 Key，并遵守 OpenAlex、Crossref、arXiv 的限额。
- 支持匿名搜索、邮箱验证码登录、个人文献库和渐进返回结果。
- 不保存或代理 PDF，不增加 PRD 之外的产品功能。

## 2. 最终选择

复核结论：首版不需要微服务、Redis、付费搜索引擎、消息队列、WebSocket、SSE、独立任务进程或 Kubernetes。生产环境只保留一个部署在 Vercel 的 Next.js 应用、一个 Supabase 项目和用于验证码发信的 Resend SMTP。

| 层级 | 首选技术 | 用途 |
|---|---|---|
| 语言与运行时 | TypeScript 严格模式、Node.js 当前 LTS、pnpm | 前后端统一语言、依赖管理 |
| Web 框架 | Next.js App Router、React | 页面、服务端接口、登录会话和部署 |
| 前端样式与组件 | Tailwind CSS、原生 HTML 控件、少量项目内 React 组件、Lucide Icons | 按现有概念模板实现响应式界面，避免引入整套组件库 |
| 前端请求状态 | 原生 `fetch`、React `useReducer`、`AbortController` | 管理固定三个数据源的并行请求、分阶段加载和取消旧搜索 |
| 后端接口 | Next.js Route Handlers，使用 Node.js Runtime | 代理元数据请求、保护 Key、规范化和合并结果 |
| 输入校验 | Zod | 同时校验前端表单、API 参数和外部数据源响应 |
| 外部数据解析 | 原生 `fetch`、`fast-xml-parser` | 请求 OpenAlex/Crossref JSON，解析 arXiv Atom XML |
| 数据库 | Supabase PostgreSQL | 用户文献库、标签、笔记、缓存、限额和数据源调度 |
| 数据访问 | Supabase JavaScript SDK、SQL migrations、生成的 TypeScript 数据库类型 | 查询数据库、管理迁移和保持类型一致 |
| 登录 | Supabase Auth 邮箱 OTP、`@supabase/ssr` | 六位邮箱验证码登录和 Cookie 会话 |
| 发信 | Resend SMTP 接入 Supabase Auth | 发送登录验证码，不自建邮件系统 |
| 单元与组件测试 | Vitest、React Testing Library | 测试纯逻辑、组件和表单行为 |
| 外部接口测试 | 固定 JSON/XML 样本、Vitest 函数替身 | 模拟三个数据源，不增加独立接口模拟框架，也不消耗真实额度 |
| 端到端测试 | Playwright | 验证搜索、渐进返回、登录、收藏、笔记和导出主流程 |
| 持续检查 | GitHub Actions | 执行类型检查、格式检查、单元测试和关键端到端测试 |
| 部署 | Vercel + Supabase + Resend | 部署 Web/后端、数据库/认证和邮件发送 |

版本原则：实施时使用当时仍受支持的稳定版本，并通过 lockfile 锁定；不在首版追逐预览版、Canary 版或实验性运行时。

## 3. 总体架构

采用一个 Git 仓库、一个 Next.js 应用、一个 Supabase 项目，不拆分独立前端仓库、后端仓库或微服务。

浏览器只访问本产品的后端接口，不直接携带 OpenAlex 平台 Key 访问第三方 API。后端按数据源拆成三个独立连接器：OpenAlex、Crossref、arXiv。每个连接器负责请求、超时、限流、解析和转换为统一文献结构。

搜索页通过三个普通 HTTP 请求同时调用本产品的 OpenAlex、Crossref 和 arXiv 接口，哪个数据源先完成就先显示哪个状态和结果。前端使用同一套纯 TypeScript 规则进行去重、合并和当前候选集排序。知网、万方、Springer、IEEE Xplore 不建立连接器，只生成携带原关键词的官方搜索入口。

渐进返回不使用流式协议、WebSocket 或后台任务：三个独立请求各自结束后更新对应来源状态即可。用户更换关键词或页码时，浏览器取消上一轮尚未完成的请求，避免旧结果覆盖新结果。

开放 PDF 按钮只使用已经确认合法开放的原始地址，由用户浏览器直接访问。Next.js 接口不得下载、缓存、转发或保存 PDF。

## 4. 前端设计

### 4.1 页面实现

使用 Next.js App Router 实现已经确认的页面：

- 发现文献/搜索结果页。
- 右侧快速详情。
- 独立文献详情页。
- 我的文献库。
- 独立邮箱验证码登录页。

Tailwind CSS 负责布局和响应式样式，优先使用原生 HTML 表单控件，只为结果项、来源状态、快速详情和标签等已确认界面建立少量项目内组件，Lucide 提供图标。视觉样式继续以 `产品概念模板.html` 为准，不套用新的营销模板。

### 4.2 请求和状态

搜索页用一个 `useReducer` 保存 OpenAlex、Crossref、arXiv 三个固定来源的 `idle`、`loading`、`queued`、`success`、`error` 状态。提交搜索时同时发起三个 `fetch` 请求；每个请求完成后立即更新该来源并重新合并结果，因此 arXiv 较慢或排队不会阻塞另外两个来源。

前端不承担跨用户缓存。公开搜索缓存统一由后端和 PostgreSQL 管理，避免浏览器缓存、请求库缓存和数据库缓存三套规则并存。

搜索条件放在 URL 查询参数中，便于分页、刷新和返回时恢复当前页面。传统分页保持每页 20 条。

Markdown 笔记首版使用普通文本编辑区和 `react-markdown` 安全预览，关闭原始 HTML。首版不引入富文本编辑器、Markdown 扩展插件或单独的 HTML 清理链路。

## 5. 后端与数据源

### 5.1 后端形式

后端直接使用 Next.js Route Handlers，不建立 FastAPI、Spring Boot 或单独 Node 服务。所有第三方 Key、服务端数据库权限和邮件配置仅存在于服务端环境变量中。

每个数据源连接器遵守同一输入输出约定，但保留自己的能力标记，例如是否支持全文检索、引用量和开放 PDF。连接器之间不直接依赖，单个来源失败不会让整个搜索失败。

### 5.2 三个站内数据源

- OpenAlex：主聚合源。免费平台 Key 只存于服务端；记录每日预算和 `429`，不调用其缓存全文内容 API。
- Crossref：补充 DOI 和出版元数据。提供 `mailto` 和明确的 `User-Agent`，运行时读取响应头中的实际速率及并发限制，不硬编码网页上的数字。
- arXiv：解析 Atom XML。所有实例先查缓存；缓存未命中时通过 PostgreSQL 中的一行租约控制调用，保证总体每 3 秒最多一次且任一时刻只有一个连接。

### 5.3 缓存和限额

首版不增加 Redis。使用 PostgreSQL 保存小规模 JSON 搜索缓存、过期时间、匿名搜索计数和一行 arXiv 调用状态。

- 搜索缓存键由数据源、规范化关键词、筛选条件和页码组成。
- 每次请求先查缓存；命中后直接返回，不占用第三方 API 额度。arXiv 同一查询默认缓存至下一次日更新窗口，OpenAlex 和 Crossref 使用可配置的短期缓存。
- 匿名搜索限制按“日期 + 加盐后的客户端标识哈希”计数，不长期保存原始 IP。
- arXiv 状态行只保存 `in_flight`、`next_allowed_at` 和带过期时间的租约。Route Handler 通过一个原子 SQL 函数尝试取得租约；未取得时返回 `queued` 和建议重试时间，由当前浏览器稍后重试，不写入任务消息，也不启动后台进程。
- 取得租约的请求调用 arXiv，完成后释放连接并设置下一次允许时间。租约必须自动过期，避免函数异常退出后永久锁死。
- Crossref 和 OpenAlex 收到 `429` 时退避，并将来源状态返回前端。

这一规模下 PostgreSQL 足以承担这些工作。`source_rate_state` 只是单行互斥和时间状态，不是消息队列；系统不保存待执行任务列表，也不需要消费者进程。

## 6. 数据库设计

Supabase PostgreSQL 同时提供关系数据库、用户身份关联、行级权限和备份能力。首版使用少量清晰的数据表：

| 数据范围 | 建议表 | 说明 |
|---|---|---|
| 统一文献 | `papers`、`paper_sources` | 保存加入文献库后的统一元数据、原始链接和来源记录，不保存 PDF |
| 用户文献库 | `library_items` | 关联用户、文献和阅读状态 |
| 标签 | `tags`、`library_item_tags` | `tags.parent_id` 支持已确认的层级标签 |
| 笔记 | `notes` | 保存个人 Markdown 笔记 |
| 保存的检索条件 | `saved_searches` | 只保存条件，不发送主动提醒 |
| 技术缓存 | `search_cache` | 保存可过期的公开搜索响应 |
| 匿名限额 | `anonymous_search_usage` | 执行每天最多 20 次的规则 |
| arXiv 限流 | `source_rate_state` | 仅保存一行租约、连接状态和下一次允许请求时间，不保存任务队列 |

用户数据表启用 PostgreSQL Row Level Security，普通用户只能访问自己的文献库、标签、笔记和保存条件。公开搜索缓存与系统调度表只能由服务端访问。

笔记搜索在首版直接使用 PostgreSQL 对 Markdown 文本进行小规模包含匹配。预计数据量很小时先不部署 Elasticsearch、Meilisearch、Algolia 或向量数据库；只有出现实际性能证据后才重新评估。

## 7. 邮箱验证码登录

使用 Supabase Auth 的邮箱 OTP，不自行设计密码、验证码表、Token 签名或找回密码流程。

登录流程：用户输入邮箱，Supabase Auth 生成一次性验证码，Resend 通过 SMTP 发送，用户在独立登录页输入验证码，验证后由 `@supabase/ssr` 建立安全 Cookie 会话。

匿名搜索不创建账号。收藏、同步或管理文献时才跳转登录页；登录成功后不自动重放登录前的收藏操作，保持交接文档中的既定规则。

开发和自动化测试使用 Supabase 本地邮件收件箱或专用测试项目接收验证码，不在测试代码中加入生产登录后门。

## 8. 测试方案

### 8.1 必须覆盖的测试层级

- Vitest：关键词和筛选参数规范化、DOI 规范化、保守去重、综合排序、BibTeX/RIS 生成、开放 PDF 判断。
- React Testing Library：搜索表单、来源状态、筛选、分页、登录表单、标签、阅读状态和 Markdown 笔记交互。
- 固定样本：保存少量去敏后的官方 JSON/XML 响应样本，通过可替换的请求函数模拟成功、空结果、超时、格式异常、`429` 和部分失败。
- Playwright：匿名搜索、分阶段返回、查看详情、邮箱验证码登录、加入文献库、修改阅读状态、标签、笔记搜索和导出。

日常测试不得依赖实时第三方 API，否则测试会受网络波动、数据变化和速率限制影响。发布前只进行少量人工官方 API 冒烟验证。

### 8.2 提交前检查

每次合并前至少执行：TypeScript 类型检查、ESLint/Prettier 检查、Vitest 和关键 Playwright 流程。GitHub Actions 只做验证，不自动修改代码或数据库。

## 9. 部署方案

### 9.1 首版部署

- Vercel：部署 Next.js 页面和 Route Handlers，使用 Node.js Runtime。
- Supabase：托管 PostgreSQL、Auth、RLS 和数据库迁移。
- Resend：作为 Supabase Auth 的自定义 SMTP 发信服务。
- GitHub：保存代码；主分支通过检查后触发生产部署，其他分支生成预览环境。

环境变量至少分为本地、预览和生产三套。OpenAlex Key、Supabase 服务端密钥和 Resend SMTP 凭据不得写入仓库或发送到浏览器。

当前规模通常可先使用上述服务的低用量或免费额度，但免费政策会变化，正式上线前必须重新核对价格、商业使用条款、邮件额度和函数执行限制。若产品开始商业化且 Vercel 当前免费计划不允许相应用途，只更换为 Vercel 付费计划或 Railway 等 Node 托管，不改应用架构。

### 9.2 暂不部署的组件

- 不部署 Redis。
- 不购买或部署 Algolia、Elasticsearch、Meilisearch 或向量数据库。
- 不部署对象存储或 PDF CDN。
- 不部署 RabbitMQ、Kafka、BullMQ、QStash 等消息队列，也不部署独立消费者、定时任务或爬虫服务。
- 不使用 WebSocket 或 SSE；三个普通 HTTP 请求已经能完成多来源渐进返回。
- 不使用 Kubernetes，也不拆分微服务。

## 10. 选择理由

1. 前端、后端、校验和大部分测试统一使用 TypeScript，AI 修改代码时不需要在多种语言和数据模型间来回转换。
2. Next.js 把页面和服务端接口放在同一仓库，足以承载每天约 100 次搜索，无需维护第二个后端项目。
3. Supabase 同时解决 PostgreSQL、邮箱登录和行级权限，少于“独立数据库 + 独立登录平台”的组合。
4. PostgreSQL 可以承担当前规模的关系数据、笔记搜索、短期缓存和调用调度，避免过早增加 Redis 和搜索引擎。
5. 三个独立数据源接口配合原生 `fetch` 和简单来源状态，已经能够实现渐进返回和单来源故障隔离，不需要额外请求状态框架。
6. 主流框架、明确类型、SQL 迁移和固定测试样本，方便 AI 定位影响范围，也方便用户逐步验收。
7. Vercel、Supabase 和 Resend 均可独立替换，不会把产品业务逻辑锁死在一个云平台中。

## 11. 替代方案及放弃理由

| 替代方案 | 优点 | 首版不选择的原因 |
|---|---|---|
| React/Vue 前端 + FastAPI 后端 | Python 数据处理生态成熟 | 需要维护两种语言、两套类型和两个部署单元；当前数据量不需要 Python 数据管道 |
| Django 单体应用 | 后台、ORM、认证成熟 | 要实现高交互的渐进搜索仍需额外前端状态层；与现有 React 类 Web 原型的实现路径更远 |
| Nuxt/Vue 全栈 | 开发体验好，Paperlib 和 Inciteful 使用 Vue | 能完成任务，但相较 Next.js 没有足以抵消当前 React/Next 部署、认证和测试资料优势的收益 |
| Firebase | 登录和托管简单 | 文献、来源、层级标签和用户库是明显的关系数据；Firestore 的查询、去重和迁移不如 PostgreSQL 直接 |
| SQLite/Turso | 便宜、结构简单 | 邮箱认证仍需另一套服务；在多实例下处理缓存、匿名计数和 arXiv 全局调用时隙更麻烦 |
| Prisma + PostgreSQL | ORM 生态成熟、类型友好 | 首版已使用 Supabase SDK、RLS 和 SQL migration；再加 Prisma 会形成两套数据库访问和迁移方式 |
| Clerk 或 Auth.js | 登录组件和提供商丰富 | Clerk 增加独立供应商和费用；Auth.js 的邮箱验证码、邮件发送和数据库适配需要更多自建逻辑 |
| Upstash Redis | 限流和缓存方便 | 当前规模可由 PostgreSQL 完成；增加 Redis 会增加密钥、账单、数据一致性和排错入口 |
| TanStack Query 或 SWR | 请求缓存、重试和状态管理成熟 | 首版只有三个固定来源，原生 `fetch`、`useReducer` 和后端统一缓存已经足够；引入后会形成第二套缓存规则 |
| shadcn/ui 或大型组件库 | 可快速获得常用控件 | 当前页面和控件数量有限，整套组件模板会增加文件和样式覆盖；首版使用原生控件和少量项目内组件 |
| MSW | 接口模拟能力完整 | 首版连接器数量固定，静态 JSON/XML 样本和 Vitest 函数替身足够，减少一层测试配置 |
| Supabase Edge Functions | 与 Supabase 部署集中 | 会形成 Next.js 与 Edge Function 两套运行时和部署流程，Node 连接器直接放在 Route Handlers 更简单 |
| Cloudflare Workers/Pages | 边缘成本低、全球分发好 | Next.js 完整兼容、Node 包、流式请求和调试路径更复杂；当前用户规模不需要边缘架构 |
| Railway/Render 单机 Node 服务 | 可运行常驻进程，内存队列简单 | 首版部署和预览体验不如 Vercel 直接，通常也更早产生固定费用；保留为商业化或函数限制不合适时的托管替代 |
| Algolia/Elasticsearch/Meilisearch/向量数据库 | 搜索能力强 | 个人笔记和文献库规模很小，PostgreSQL 已足够；付费或独立搜索服务还会引入同步、账单和运维成本 |
| 直接 fork Zotero、JabRef 或 Paperlib | 已有大量文献管理功能 | 都是大型桌面应用，功能和架构远超首版；GPL/AGPL 项目还涉及额外许可证义务 |
| 微服务、消息队列、Kubernetes | 扩展能力强 | 与每天约 100 次搜索完全不匹配，会显著增加 AI 和用户的理解、部署及排错成本 |

## 12. 维护与复用边界

- 优先独立实现当前有限功能，不直接 fork 调研中的大型项目。
- 如确需借鉴代码，只选择已经逐文件确认许可证的 MIT 代码并保留声明；GPL/AGPL 项目只参考公开设计和行为。
- 每个数据源单独维护固定响应样本、字段映射和条款链接，外部字段变化不会扩散到页面组件。
- 数据库结构只通过已提交的 SQL migration 修改，不在生产控制台手工改表后遗漏记录。
- 不把第三方 API 响应直接传给页面；先经过 Zod 校验和统一文献模型。
- 不把开放获取标记直接等同于可下载 PDF；下载按钮必须经过许可和地址判断。
- `source_rate_state` 只用于 arXiv 互斥租约，不得逐步扩展成通用任务队列；若请求未取得租约，由浏览器按返回时间重试。
- 技术栈选择不改变任何已锁定产品范围，新增能力必须先回到 PRD 确认。
