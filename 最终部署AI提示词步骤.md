# 最终部署 AI 提示词步骤

当前起点：WSL、Docker Desktop、Supabase CLI、本地数据库 migration 和 12 项数据库测试已经完成。以下步骤从本地环境变量配置继续，直到生产部署和最终验收。

使用方法：每次只复制一个步骤给 AI。成功后再复制下一步；失败时停在当前步骤。任何密钥、验证码、密码、服务端 Key 和用户隐私都不要粘贴到聊天中。

## 第 1 步：恢复本地服务

复制给 AI：

~~~text
请检查并恢复本地验证环境：确认 Docker Desktop 正在运行，使用项目已有命令执行 pnpm db:start 和 pnpm db:status。不要安装其他软件、不要创建项目、不要连接或使用生产数据库、不要用临时脚本绕过数据库迁移。只报告 Docker 和本地 Supabase 的状态，完成后停止。
~~~

## 第 2 步：配置本地环境变量

复制给 AI：

~~~text
请根据 .env.example 和 pnpm db:status 安全创建或补全 .env.local。只使用本地 Supabase 的 URL、anon key、service_role key，以及项目已确认的 ANONYMOUS_SEARCH_HASH_SALT、CROSSREF_MAILTO 和可选 OPENALEX_API_KEY；不要修改 .env.example，不要在聊天、日志或 Git 中输出任何值。完成后只报告变量名称是否齐全并停止。
~~~

## 第 3 步：验证本地应用

复制给 AI：

~~~text
请使用当前本地 Supabase 和 .env.local 启动 pnpm dev，并进行一次最小本地冒烟测试：首页、一次匿名搜索、登录页、登录访问限制。不要修改代码；成功后返回本地地址和结果，失败时只报告第一个原因，然后停止。
~~~

## 第 4 步：检查并提交部署文档

复制给 AI：

~~~text
请检查 Git 工作区和已跟踪文件，确认没有密钥、验证码、账号、隐私数据、缓存 PDF、本地数据库或无关大文件。确认安全后，只提交 FINAL-DEPLOYMENT-GUIDE.md、OPERATIONS.md 和《最终部署AI提示词步骤.md》这些部署文档，提交信息使用中文；不要提交其他未确认文件。完成后返回提交编号并停止。
~~~

## 第 5 步：连接 GitHub

复制给 AI：

~~~text
请检查 GitHub remote。若没有 remote，指导我在 GitHub 创建私有仓库并绑定当前仓库；登录和授权由我在官方页面完成，不要求我提供密码或令牌。绑定后将当前 main 分支正常推送，不强制推送、不改写历史。完成后返回仓库地址、分支和提交编号并停止。
~~~

## 第 6 步：创建 Supabase 云项目

复制给 AI：

~~~text
请指导我创建一个 Supabase 生产项目，并核对当前计划的数据库、Auth、带宽、备份和商业使用限制是否适合每天约 20 人、每人约 20 次搜索。遇到登录、验证码、付费或密钥页面时让我手动操作，不要求我把密钥发到聊天中。只完成项目创建和额度核对，然后停止。
~~~

## 第 7 步：启用邮箱验证码

复制给 AI：

~~~text
请指导我在 Supabase Authentication 中启用邮箱 OTP，并确认本项目使用六位邮箱验证码。不要修改代码，不添加 OAuth，不收集知网、万方、Springer 或 IEEE Xplore 的账号、密码、验证码或会话。完成后停止。
~~~

## 第 8 步：配置 Resend

复制给 AI：

~~~text
请指导我创建或检查 Resend 账号、验证我拥有的发件域名，并把 Resend SMTP 配置到 Supabase Auth。登录、DNS、SMTP 密码和验证码都由我在官方页面手动填写，不得出现在聊天、Git、截图或浏览器前端变量中。发送一次测试验证码邮件并只报告成功或去敏错误，然后停止。
~~~

## 第 9 步：检查生产迁移

复制给 AI：

~~~text
请运行 supabase login，并使用我在本机安全提供的 Project Ref 运行 supabase link。随后查看当前 CLI 的官方帮助，以支持的 dry-run 方式检查待执行 migration；不要真正推送迁移，不回显密钥。列出待执行 migration 文件名和绑定状态后停止。
~~~

## 第 10 步：执行生产迁移

复制给 AI：

~~~text
请再次确认绑定的是正确的 Supabase 生产项目，然后只运行 supabase db push。不得运行 pnpm db:reset，不删除表、不覆盖历史 migration。完成后只读核对 migration 记录、RLS，以及 papers、paper_sources、library_items、tags、notes、saved_searches、source_rate_state 和 search_cache 是否存在，然后停止；失败时立即停止并保留去敏错误摘要。
~~~

## 第 11 步：登录并绑定 Vercel

复制给 AI：

~~~text
请运行 vercel login，登录和授权由我在官方页面完成，不要求我提供令牌。随后检查并使用官方 vercel link 绑定正确的 Vercel 项目；不要部署。完成后只返回账号名称、项目名称和绑定状态并停止。
~~~

## 第 12 步：配置 Vercel 环境变量

复制给 AI：

~~~text
请指导我在 Vercel 分别配置 Preview 和 Production 环境变量：NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_ANON_KEY、SUPABASE_SERVICE_ROLE_KEY、ANONYMOUS_SEARCH_HASH_SALT、CROSSREF_MAILTO，以及可选 OPENALEX_API_KEY。所有值由我在官方控制台输入，不得显示在聊天或命令行。只核对变量名称是否齐全，不下载生产变量到 Workspace，然后停止。
~~~

## 第 13 步：运行发布门禁

复制给 AI：

~~~text
请按顺序运行 pnpm install --frozen-lockfile、pnpm format:check、pnpm lint、pnpm typecheck、pnpm test、pnpm test:e2e 和 pnpm build。不要升级依赖、删除测试、降低规则或通过修改断言获得通过。全部通过后返回测试数量和构建结果；任一失败时停止在第一个失败项。
~~~

## 第 14 步：验证真实数据源与 PDF 边界

复制给 AI：

~~~text
请低频顺序运行一次 OpenAlex、Crossref 和 arXiv 的现有真实接口测试，再执行一次最小三来源搜索验证。严格遵守 arXiv 间隔，不并发、不压力测试。对本次结果中所有标记为 PDF 可用的地址逐个核对明确开放字段、安全协议和原始公开地址，不下载或保存 PDF；记录结果后停止。
~~~

## 第 15 步：部署 Preview

复制给 AI：

~~~text
请使用当前已绑定的 Vercel 项目执行一次 Preview 部署，不部署 Production，不在命令中传入密钥。完成后返回 Preview 地址、部署编号和状态，并指导我把该真实地址加入 Supabase Authentication 允许的 URL；完成 URL 核对后停止。
~~~

## 第 16 步：验证 Preview 公开流程

复制给 AI：

~~~text
请对 Preview 环境执行低频公开流程冒烟测试：首页、一次匿名搜索、筛选、分页、来源状态、快速详情、完整详情、开放 PDF 原始链接和付费来源官网入口。不要登录、不压力测试、不修改代码；记录通过项和第一个失败原因后停止。
~~~

## 第 17 步：验证 Preview 登录与文献库

复制给 AI：

~~~text
请使用测试邮箱验证 Preview 的验证码发送、验证和退出，再测试收藏、重复收藏提示、标签、阅读状态、Markdown 笔记、文献库搜索、保存检索、BibTeX/RIS 导出和两个测试账号的数据隔离。不要输出邮箱、验证码或隐私数据；记录结果后停止。
~~~

## 第 18 步：修复 Preview 失败项

复制给 AI：

~~~text
请汇总 Preview 冒烟测试结果。如果存在失败，只处理第一个失败原因，做最小修复并运行对应回归测试；不要处理第二个问题、不重构、不增加功能。完成后停止。重复使用本提示词，直到所有 Preview 流程通过；全部通过时不要修改代码，只明确标记 Preview 可发布。
~~~

## 第 19 步：部署 Production

复制给 AI：

~~~text
请确认 Preview 全部通过、Production 环境变量完整、Supabase migration 已完成且当前提交已验证，然后执行 vercel deploy --prod。不要修改代码、环境变量或数据库。部署完成后检查状态必须为 READY，返回生产地址、部署编号和 Git 提交，并指导我把真实生产地址设置为 Supabase Authentication Site URL，然后停止。
~~~

## 第 20 步：执行生产冒烟测试

复制给 AI：

~~~text
请对生产环境执行一次低频最小冒烟测试，不进行压力测试：首页、一次匿名搜索、一个筛选、一个详情、一个官网入口、测试邮箱验证码登录、收藏一篇测试文献、添加一个标签、修改一次阅读状态、保存一条测试笔记、导出一次并退出。随后只查看最近一小时去敏错误日志。记录通过项和失败项后停止。
~~~

## 第 21 步：失败时回滚

复制给 AI：

~~~text
请根据生产冒烟测试结果决定：如果有任一失败，立即使用 Vercel 官方 rollback 恢复到上一个已验证且与当前数据库兼容的 READY 部署；不要回滚、删除或重置生产数据库。如果全部成功，不执行回滚。只返回当前生产地址、部署状态和采取的操作，然后停止。
~~~

## 第 22 步：最终验收与交付

复制给 AI：

~~~text
请完成最终交付检查：确认生产地址可访问、部署为 READY、核心流程通过、文档和测试齐全、密钥未泄露、合规边界未改变、没有代理或保存 PDF。根据真实结果更新 FINAL-ACCEPTANCE.md，不能把部分完成标记为通过。最后只返回最终完成项、仍存在的限制、生产地址、版本编号和重要文件链接，不再修改代码。
~~~

## 必须遵守

- 已完成的工具安装和本地数据库测试不再重复，除非检查显示当前服务停止。
- 生产数据库永远不能运行 `pnpm db:reset`。
- Preview 未全部通过前不能部署 Production。
- 任何密钥、验证码和用户隐私都不能发送到聊天或提交到 Git。
- 生产失败时只回滚 Vercel 应用版本，不删除表、不重置生产数据库。
