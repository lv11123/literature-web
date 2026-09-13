# 文献聚合搜索 Web 最终部署步骤

这份文档面向代码小白，目标是把当前已经完成本地开发的项目部署到生产，并完成一次最小可用验证。

所有命令都在 Windows PowerShell 中执行，当前目录必须是：

~~~powershell
Set-Location "C:\Users\夕忆\Documents\ChatGPT\Workspace"
~~~

每完成一节，再进行下一节。遇到“停止条件”时先不要继续发布。

## 一、先了解当前状态

当前发布基线是：

- Git 提交：`5f35032ac0198427fa655da0a5660c438e708edd`
- 本地格式检查、ESLint、TypeScript、生产构建已通过。
- 单元测试：30 个测试文件、156 个测试通过。
- 端到端测试：32 个测试通过。
- 产品还没有可确认的生产地址。
- Vercel CLI 之前显示 `Logged out`，当前项目没有 `.vercel/project.json` 绑定文件。
- Supabase CLI 和 Docker 之前不可用，真实数据库、RLS、认证和 Resend SMTP 链路尚未验证。
- arXiv 真实请求之前发生过网络超时。
- 实际 PDF 地址还没有逐个完成公开合法性核验。

这些限制必须在本指南中逐项处理，不能把本地模拟测试当作生产测试结果。

## 二、确认本机工具

执行以下命令：

~~~powershell
node --version
pnpm --version
git --version
vercel --version
supabase --version
docker --version
~~~

预期结果：

- Node.js 可用；项目技术设计要求使用受支持的 Node.js 稳定版本。
- `pnpm` 为 11；当前 `package.json` 声明 `pnpm@11.26.0`。
- Git 可用。
- Vercel CLI 可用。
- Supabase CLI 可用。
- Docker Desktop 已安装并正在运行；它只用于本地 Supabase 验证。

停止条件：如果 `supabase --version` 或 `docker --version` 失败，先安装并启动对应工具，再继续。不要用临时脚本绕过数据库迁移，也不要用生产数据库替代本地验证。

## 三、确认代码和工作区

执行：

~~~powershell
git status --short --branch
git log -1 --format="%H %s"
~~~

确认：

- 当前分支和发布提交符合你的预期。
- 未出现 `.env.local`、密钥、密码、验证码、账号信息、数据库文件或无关大文件。
- 不要删除现有文档、测试、概念文件或迁移文件。

如果 `git status` 显示你不认识的修改，先停止并确认来源。不要使用 `git reset --hard` 或 `git checkout --` 清理工作区。

## 四、准备 Supabase 生产项目

1. 在 Supabase 创建一个项目。
2. 记下项目控制台中的 Project Ref、项目 URL 和匿名公钥。
3. 在 Authentication 中启用邮箱 OTP。
4. 确认邮箱验证码只用于本产品登录，不收集知网、万方、Springer 或 IEEE Xplore 的账号、密码、验证码和会话。

先在本地验证迁移工具，而不是直接改生产库：

~~~powershell
pnpm db:start
pnpm db:status
pnpm db:reset
pnpm db:test
~~~

预期结果：本地 Supabase 启动，迁移能够执行，数据库测试通过。

本地验证完成后停止本地服务：

~~~powershell
pnpm db:stop
~~~

停止条件：本地迁移或数据库测试失败时，不要继续生产迁移。先保留错误信息并修复迁移问题。

## 五、准备 Resend 邮箱验证码

1. 注册 Resend。
2. 验证一个你拥有的发件域名和发件邮箱。
3. 按 Resend 控制台要求配置 DNS。
4. 在 Supabase Authentication 的 SMTP 设置中填写 Resend 提供的 SMTP 主机、端口、用户名、密码、发件邮箱和发件人名称。
5. 使用一个测试邮箱确认能收到 Supabase Auth 发出的验证码。

SMTP 变量属于 Supabase Auth 设置，不要把 `RESEND_SMTP_PASSWORD` 写入 Git、截图、聊天或浏览器环境变量。

停止条件：测试邮箱收不到验证码时，先检查域名验证、发件地址、SMTP 设置和邮件额度，不要把验证码写进代码或测试后门。

## 六、准备生产环境变量

项目模板文件是 `.env.example`。生产环境需要在 Vercel 控制台的 Project Settings > Environment Variables 中配置以下变量：

| 变量 | 是否必须 | 只能在哪里使用 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 必须 | 浏览器和服务端 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 必须 | 浏览器和服务端 |
| `SUPABASE_SERVICE_ROLE_KEY` | 必须 | 仅服务端 |
| `ANONYMOUS_SEARCH_HASH_SALT` | 必须 | 仅服务端 |
| `CROSSREF_MAILTO` | 必须 | 仅服务端 |
| `OPENALEX_API_KEY` | 可选 | 仅服务端 |

分别在 `Preview` 和 `Production` 环境填写对应值。生产密钥不要复制到公开的 Preview 环境，除非你明确接受该环境的访问范围。

安全规则：

- 不要把真实值写入 `.env.example`。
- 不要把真实值写入命令行、Git、截图或聊天。
- 普通用户不能填写 OpenAlex Key。
- 不要新增 `DATABASE_URL`、PDF 存储或第三方数据库账号变量。

配置完成后，只查看变量名称是否存在：

~~~powershell
vercel env list production
~~~

不要用 `vercel env pull` 把生产密钥下载到 Workspace。

## 七、登录 Vercel 并绑定项目

1. 执行：

~~~powershell
vercel login
~~~

2. 按浏览器页面完成登录。
3. 回到 PowerShell，确认登录状态：

~~~powershell
vercel whoami
~~~

4. 在项目根目录绑定已有 Vercel 项目：

~~~powershell
vercel link
~~~

如果要连接已有项目，选择正确的账号、团队和项目，不要创建错误的重复项目。

5. 确认绑定文件已生成：

~~~powershell
Test-Path .vercel\project.json
~~~

停止条件：`vercel whoami` 仍显示未登录，或无法确认项目名称和账号时，不要部署。

## 八、在生产前重新运行本地门禁

先安装已锁定的依赖：

~~~powershell
pnpm install --frozen-lockfile
~~~

然后逐条运行：

~~~powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
~~~

不要把以下实时接口测试加入普通门禁：

~~~powershell
pnpm test:openalex
pnpm test:crossref
pnpm test:arxiv
~~~

它们只在需要时低频手动运行，并且会访问外部数据源。

停止条件：任一门禁失败时，不要继续预览或生产部署，也不要删除测试来获得通过。

## 九、把迁移推送到生产数据库

迁移前先登录并绑定生产 Supabase 项目：

~~~powershell
supabase login
supabase link --project-ref <真实Supabase项目Ref>
~~~

确认 Project Ref 无误后，执行：

~~~powershell
supabase db push
~~~

当前仓库的迁移顺序为：

1. `20260912000000_create_migration_probe.sql`
2. `20260912010000_create_library_schema.sql`
3. `20260912020000_harden_library_constraints_and_rls.sql`
4. `20260913000000_add_source_rate_state.sql`
5. `20260913000001_add_search_cache.sql`

在 Supabase 控制台确认迁移记录、RLS 和以下表存在：`papers`、`paper_sources`、`library_items`、`tags`、`notes`、`saved_searches`、`source_rate_state`、`search_cache`。

生产环境禁止执行：

~~~powershell
pnpm db:reset
~~~

停止条件：迁移失败时停止，不删除生产表，不重置生产数据库，不覆盖已经执行的 migration。数据库修复应使用新的前向 migration。

## 十、部署 Preview 并验证

在已经登录且绑定项目后执行：

~~~powershell
vercel deploy
~~~

记录命令输出的 Preview 地址，不要把它当作生产地址。

打开 Preview 地址，至少验证：

1. 首页能打开。
2. 匿名用户可以搜索。
3. 年份、来源、开放获取、全文搜索和分页条件能保留。
4. OpenAlex、Crossref、arXiv 的来源状态能显示。
5. 快速详情和完整详情能打开。
6. 开放 PDF 只跳转原始公开地址。
7. 付费或权限不明文献只打开官方详情页。
8. 邮箱验证码登录能发送、验证和退出。
9. 登录用户可以收藏、使用标签、修改阅读状态、保存笔记、搜索文献库并导出 BibTeX/RIS。

如果 Preview 使用的是真实 Supabase 和 Resend 配置，应使用专门的测试邮箱和测试数据，不要使用不必要的个人隐私数据。

停止条件：Preview 的核心流程失败时，不要部署 Production。先修复并重新验证 Preview。

## 十一、部署 Production

只有 Preview 验证通过后，在项目根目录执行：

~~~powershell
vercel deploy --prod
~~~

部署完成后记录：

- Production 地址。
- Vercel 部署编号或部署地址。
- 对应的 Git 提交。

查看部署状态：

~~~powershell
vercel inspect <生产部署地址> --json
~~~

状态必须是可用的 `READY` 部署。若构建失败，停止，不要继续冒烟测试。

## 十二、运行最小生产冒烟测试

只用少量请求，不做压力测试，不批量搜索。

### 匿名访问

1. 浏览器打开生产首页。
2. 不登录，输入一个普通关键词并搜索一次。
3. 确认页面能显示结果或明确的来源失败状态。
4. 确认近五年、来源、开放获取、全文搜索和分页条件能正常提交。
5. 确认详情页可以打开。

### 全文和官网入口

1. 对明确开放的记录检查“下载开放获取 PDF”按钮。
2. 确认链接直接指向原始公开 PDF 地址，平台没有代理路径。
3. 对权限不明或付费记录确认只有来源官方页面入口。
4. 确认知网、万方、Springer 和 IEEE Xplore 不被抓取或要求输入第三方账号。

### 登录和文献库

1. 打开 `/login`。
2. 用测试邮箱请求一次验证码。
3. 输入邮箱收到的验证码完成登录。
4. 收藏一篇测试文献，确认文献库能显示。
5. 添加一个测试标签，修改一次阅读状态，保存一条笔记。
6. 搜索该文献库条目并导出一次 BibTeX 或 RIS。
7. 退出登录，确认再次进入文献库需要登录。

不要在生产冒烟测试中记录验证码、密钥、密码、个人笔记内容或用户邮箱到公开文档。

## 十三、失败时回滚

若生产冒烟测试失败，先停止继续操作，记录生产部署地址、发生时间和错误摘要，不删除新部署。

1. 列出生产部署：

~~~powershell
vercel list <项目名> --environment production --limit 20
~~~

2. 找到上一个已验证的 `READY` 版本，确认它与当前数据库结构兼容。
3. 回滚到上一可用部署：

~~~powershell
vercel rollback <上一可用部署地址或部署编号>
~~~

4. 查看回滚状态：

~~~powershell
vercel rollback status <项目名>
~~~

5. 回滚后重新访问首页、登录页和搜索页。

数据库没有自动 down migration。不要用 `pnpm db:reset` 删除或重建生产数据。若是数据库结构问题，保留数据和迁移记录，使用新的前向修正 migration。

## 十四、部署完成的判定

只有下面全部满足，才可以说“已成功部署并能正常使用”：

- Vercel 有可访问的 Production 地址。
- 生产部署状态为 `READY`。
- Preview 和 Production 使用了正确的环境变量。
- 生产数据库迁移完成，RLS 和用户隔离已确认。
- Resend SMTP 能发送并接收邮箱验证码。
- 匿名搜索、核心筛选、详情和官网入口通过冒烟测试。
- 登录、收藏、标签、阅读状态、笔记、文献库搜索和导出通过冒烟测试。
- 没有密钥、验证码、第三方账号信息或隐私数据进入 Git、日志或公开文档。
- 没有抓取、代理、缓存或保存未获授权的 PDF。
- OpenAlex、Crossref 和 arXiv 的低频调用仍遵守各自官方规则；arXiv 不并发绕过间隔限制。

在这些条件全部满足前，项目仍属于“本地完成、生产待验证”，不能把本地测试数量当作生产可用证明。

## 十五、当前明确不做

- 不部署微服务、Redis、消息队列、独立搜索引擎、对象存储或 PDF CDN。
- 不收集知网、万方、Springer、IEEE Xplore 的账号、密码、验证码或会话。
- 不绕过登录、付费墙、机构访问控制、监管或数据源限流。
- 不把 Crossref 普通链接自动当作开放 PDF。
- 不主动发送新文献提醒。

