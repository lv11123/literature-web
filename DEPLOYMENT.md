# 文献聚合搜索 Web 部署说明

本文只使用项目已确定的平台：GitHub、Vercel、Supabase 和 Resend。首版不部署 Redis、搜索引擎、消息队列、对象存储或独立后端服务。

本文件只说明部署方法。本轮没有登录任何平台，也没有执行生产部署。

## 1. 需要注册的服务

| 服务 | 用途 | 是否必须 |
|---|---|---|
| GitHub | 保存代码、运行检查、触发 Vercel 部署 | 必须 |
| Vercel | 部署 Next.js 页面和 Route Handlers | 必须 |
| Supabase | PostgreSQL、Auth、RLS、数据库迁移和服务端缓存 | 必须 |
| Resend | 通过 SMTP 发送 Supabase Auth 邮箱验证码 | 登录功能上线前必须 |

OpenAlex、Crossref 和 arXiv 是被调用的数据源，不需要为用户建立第三方数据库账号。OpenAlex Key 是服务端可选配置；Crossref 使用联系邮箱；arXiv 不使用用户凭据。知网、万方、Springer 和 IEEE Xplore 只生成官网入口，不接入账号或会话。

## 2. 服务创建顺序

### 2.1 GitHub

1. 创建或准备一个 GitHub 仓库。
2. 只推送已经确认的代码、迁移、测试和文档。
3. 确认 `.env.local`、密钥、账号信息和本地数据库文件没有进入 Git。
4. 将默认分支作为生产部署分支；其他分支只用于预览和验证。

### 2.2 Supabase

1. 创建一个 Supabase 项目。
2. 记录项目 URL、匿名公钥、服务端密钥和项目 Ref。
3. 在 Authentication 中启用邮箱 OTP。
4. 在 Authentication 的邮件设置中配置 Resend SMTP，见第 4 节。
5. 按第 5 节执行已提交的数据库迁移。

服务端密钥只能放在服务端环境变量中，不能放进浏览器代码、GitHub、截图或日志。

### 2.3 Resend

1. 注册 Resend 账号。
2. 验证用于发送验证码的发件域名和邮箱。
3. 按 Resend 控制台给出的 DNS 要求配置域名记录。
4. 创建只用于 SMTP 发信的凭据，并只配置到 Supabase Auth 的 SMTP 设置中。

Resend 凭据不需要发送给用户，也不应提交到 GitHub 或配置到浏览器端。

### 2.4 Vercel

1. 使用 GitHub 账号登录 Vercel。
2. 导入项目仓库。
3. 确认项目根目录是当前 Next.js 项目目录。
4. 保持 Next.js 自动识别；构建命令使用项目已有的 `pnpm build`。
5. 先部署 Preview，完成第 7 节检查后，再将生产分支部署到 Production。

## 3. Vercel 环境变量

在 Vercel 的 Project Settings > Environment Variables 中分别配置 Preview 和 Production。不要把同一套生产密钥复制到公开的 Preview 环境，除非你明确接受该环境的访问范围。

| 变量 | Preview/Production | 访问范围 | 说明 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 必须 | 浏览器可读 | 当前 Supabase 项目地址 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 必须 | 浏览器可读 | Supabase 匿名公钥 |
| `SUPABASE_SERVICE_ROLE_KEY` | 必须 | 仅服务端 | 搜索缓存和来源限流使用，绝不能暴露给浏览器 |
| `ANONYMOUS_SEARCH_HASH_SALT` | 必须 | 仅服务端 | 匿名搜索标识哈希盐 |
| `CROSSREF_MAILTO` | 必须 | 仅服务端 | Crossref 礼貌请求联系邮箱 |
| `OPENALEX_API_KEY` | 可选 | 仅服务端 | OpenAlex 平台 Key，不允许用户从请求参数传入 |

Resend 的 `RESEND_SMTP_HOST`、`RESEND_SMTP_PORT`、`RESEND_SMTP_USERNAME`、`RESEND_SMTP_PASSWORD`、`RESEND_SMTP_FROM_EMAIL` 和 `RESEND_SMTP_FROM_NAME` 已列在 `.env.example` 中，但它们属于 Supabase Auth 的 SMTP 设置。以 Supabase 和 Resend 的当前配置页面为准，不要把 SMTP 密码放进浏览器环境变量。

不要新增 `DATABASE_URL`、第三方数据库账号或 PDF 存储相关变量。当前项目使用 Supabase JavaScript SDK 和服务端密钥。

## 4. 域名、站点地址和登录设置

### 4.1 Vercel 域名

1. 在 Vercel 为 Production 添加默认域名或自定义域名。
2. 如果使用自定义域名，按 Vercel 控制台提示配置 DNS。
3. 确认以下地址可以访问：
   - 生产站点：`https://<production-domain>`
   - 搜索页：`https://<production-domain>/`
   - 登录页：`https://<production-domain>/login`

不要把未拥有的域名、临时本地地址或任意用户提供的地址加入生产配置。

### 4.2 Supabase Auth 地址

在 Supabase Authentication > URL Configuration 中：

- `Site URL` 设置为 `https://<production-domain>`。
- 只添加实际使用的 Preview URL 和 Production URL。
- 当前首版使用服务端邮箱 OTP 接口：`/api/auth/send-code`、`/api/auth/verify-code`、`/api/auth/session` 和 `/api/auth/sign-out`。
- 当前代码没有 OAuth 回调路由，也没有收集第三方数据库登录回调、密码或会话；不要自行添加第三方数据库回调地址。

如果以后修改为邮件链接跳转，必须先在 Supabase 的 Redirect URLs 中加入明确的产品地址，并同步更新代码和测试；本首版不以此作为部署前提。

### 4.3 Resend SMTP

在 Supabase Auth 的 SMTP 设置中填写 Resend 控制台提供的 SMTP 主机、端口、用户名、密码、发件邮箱和发件人名称。发件邮箱必须属于已经验证的域名。

邮箱 OTP 只用于本产品账号登录。不得收集或转发知网、万方、Springer、IEEE Xplore 等第三方数据库的账号、密码、验证码或会话信息。

## 5. 数据库迁移

### 5.1 迁移内容

生产数据库只执行仓库中的 SQL migration，当前顺序为：

1. `20260912000000_create_migration_probe.sql`
2. `20260912010000_create_library_schema.sql`
3. `20260912020000_harden_library_constraints_and_rls.sql`
4. `20260913000000_add_source_rate_state.sql`
5. `20260913000001_add_search_cache.sql`

它们包含文献库、用户隔离、RLS、数据源限流状态和搜索缓存。搜索缓存只保存可过期的元数据 JSON，不保存 PDF 文件。

### 5.2 推送生产迁移

先在本地完成检查，再使用 Supabase CLI 的官方流程连接目标项目并推送迁移：

```powershell
supabase login
supabase link --project-ref <project-ref>
supabase db push
```

`<project-ref>` 使用 Supabase 项目控制台中的真实 Ref，不要把服务端密钥写进命令、脚本或文档。执行后在 Supabase 控制台确认迁移记录和以下关键表存在：`papers`、`paper_sources`、`library_items`、`tags`、`notes`、`saved_searches`、`source_rate_state`、`search_cache`。

不要对生产数据库运行 `pnpm db:reset`。该命令用于本地数据库重置，会清理本地数据。

### 5.3 迁移失败处理

迁移失败时：

1. 停止继续发布应用代码。
2. 保留 Supabase 错误信息和迁移记录，不手工删除生产表。
3. 检查失败迁移是否已经部分执行。
4. 编写并评审一个新的修正 migration，再通过 Supabase 官方流程执行。
5. 让应用代码与数据库结构保持向后兼容后再继续部署。

当前迁移没有自动 down migration。生产回滚不能依赖删除表、重置数据库或强制覆盖历史 migration。

## 6. 发布前检查

在项目根目录执行：

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

`pnpm check` 会执行格式检查、ESLint、TypeScript、单元测试和端到端测试。普通 `pnpm test` 不调用实时数据源；不要把 OpenAlex、Crossref 或 arXiv 实时接口测试加入日常发布流水线。

部署前还要人工确认：

- Vercel Preview 使用了正确的 Preview 环境变量。
- Production 使用了正确的 Supabase 项目和服务端密钥。
- Resend 发件域名已验证，验证码邮件能到达测试邮箱。
- Supabase 迁移已完成，RLS 和 `search_cache`、`source_rate_state` 权限正确。
- 搜索缓存、来源限流和匿名搜索没有把第三方凭据写入日志。
- 产品仍然不下载、代理、缓存或保存 PDF。

## 7. 免费额度和限制

技术设计只确认使用各平台的低用量或免费方案，没有锁定不会变化的具体数字。各平台会调整免费额度、函数执行、带宽、数据库、邮件和构建限制，因此上线当天必须在官方控制台重新核对当前数值和商业使用条款。

| 平台/来源 | 当前必须遵守的限制 | 上线前核对项 |
|---|---|---|
| Vercel | 受当前账号计划的函数执行、构建、带宽和并发限制约束 | 当前计划是否允许本产品用途、月度用量、超额处理和区域设置 |
| Supabase | 受当前计划的数据库容量、API/连接、Auth、带宽和备份限制约束 | 数据库容量、连接数、Auth 用量、出口流量和备份保留策略 |
| Resend | 验证码邮件消耗发送额度，并受邮件发送速率和域名规则限制 | 当前免费发送量、单日/单月限制、发件域名和退信处理 |
| GitHub | 受当前账号的仓库、Actions 构建分钟数和存储限制约束 | Actions 是否启用、当前分钟数、日志保留和仓库权限 |
| OpenAlex | Key 只能由服务端使用；收到限流响应时必须保留来源状态 | 当前官方免费额度、Key 条款和 `429` 规则 |
| Crossref | 请求应带 `mailto` 和明确 User-Agent；普通链接不等于开放 PDF | 官方建议的实际速率、响应头提示和元数据使用条款 |
| arXiv | 应用保持全局单连接和约 3 秒请求间隔，不并发绕过限制 | 官方 API 间隔、暂时不可用处理和当前网络可达性 |

按当前产品规模估算，每天约 20 人、每人约 20 次搜索，即最多约 400 次产品搜索；若缓存全未命中，三个来源合计最多约 1,200 次外部请求。这个估算不是平台免费额度承诺，必须结合缓存命中率和来源实际响应持续观察。

不要通过增加并发、代理转发、轮换账号、绕过登录或绕过付费墙来扩大额度。

## 8. 回滚方法

### 8.1 Vercel 应用回滚

1. 在 Vercel 的 Deployments 中找到上一个已验证的 Production Deployment。
2. 确认它使用的环境变量和数据库结构仍兼容。
3. 使用 Vercel 的 Promote/Rollback 操作将该部署恢复为 Production。
4. 访问生产首页、登录页和搜索页，确认服务恢复。

如果没有可用的历史部署，使用 GitHub 创建一个修复提交并让 Vercel 重新部署。不要用 `git reset --hard` 覆盖共享分支。

### 8.2 代码回滚

优先使用可审计的反向提交：

```powershell
git revert <commit-id>
git push
```

先在 Preview 验证，再合并到生产分支。回滚提交必须与当前数据库结构兼容。

### 8.3 环境变量回滚

在 Vercel 的 Environment Variables 中恢复上一组已验证值，然后重新部署或提升对应历史部署。Supabase 服务端密钥、OpenAlex Key、SMTP 密码和哈希盐泄露时，不要只回滚代码，应立即在对应服务中撤销并重新生成，然后更新 Vercel 和 Supabase 配置。

### 8.4 数据库回滚

数据库不使用删除表或重置生产库的方式回滚。对于已经执行的 migration：

1. 先回滚到仍兼容当前数据库结构的应用版本。
2. 保留现有数据和迁移记录。
3. 编写前向修正 migration，必要时先备份并在 Preview/测试项目验证。
4. 验证 RLS、用户数据隔离、`source_rate_state` 和 `search_cache` 后再发布修正。

如果数据库服务本身发生故障，按 Supabase 当前备份和恢复流程处理；不要在生产环境执行本地 `pnpm db:reset`。

## 9. 明确不做

- 不部署微服务、Redis、消息队列、Kubernetes、独立搜索引擎或 PDF 存储。
- 不让浏览器携带 OpenAlex Key 或 Supabase 服务端密钥访问第三方服务。
- 不保存、代理、缓存或分发未获授权的 PDF。
- 不收集第三方数据库账号、密码、验证码或会话信息。
- 不绕过登录、付费墙、访问控制、监管或数据源限流。
