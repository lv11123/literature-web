# 文献聚合搜索 Web 上线后运维手册

这份手册面向第一次维护项目的人。以下命令都在项目根目录的 Windows PowerShell 中执行。尖括号里的内容要替换成真实值，不要把尖括号一起输入。

生产平台是 Vercel，数据库和登录平台是 Supabase。操作前先确认已经分别登录，并且当前 Vercel 项目已经绑定到本项目。

## 1. 查看运行状态

### 查看最近的生产部署

```powershell
vercel list <项目名> --environment production --limit 10
```

只关注状态为 `READY` 的部署。若看到 `ERROR` 或长时间停留在 `BUILDING`，继续查看错误日志。

### 查看某个部署的详细状态

```powershell
vercel inspect <生产部署地址> --json
```

部署地址可以从上一条命令的结果中复制。不要把访问令牌、环境变量值或日志中的个人信息发到公开渠道。

## 2. 查看错误

### 查看最近一小时的生产错误

```powershell
vercel logs --environment production --level error --since 1h --limit 100
```

### 只看 HTTP 500 错误

```powershell
vercel logs --environment production --status-code 500 --since 1h --limit 100
```

### 查看构建错误

```powershell
vercel inspect <部署地址> --logs
```

先记录发生时间、部署地址和错误摘要，再决定是否恢复上一版本。不要在日志中寻找或复制密钥、邮箱验证码、用户笔记或第三方数据库凭据。

## 3. 更新环境变量

### 更新 Vercel 生产变量

先查看变量名称，不查看或复制变量值：

```powershell
vercel env list production
```

更新已经存在的变量时，命令会提示你输入新值。不要把密钥直接写在命令行中：

```powershell
vercel env update NEXT_PUBLIC_SUPABASE_URL production
vercel env update NEXT_PUBLIC_SUPABASE_ANON_KEY production
vercel env update SUPABASE_SERVICE_ROLE_KEY production
vercel env update ANONYMOUS_SEARCH_HASH_SALT production
vercel env update CROSSREF_MAILTO production
vercel env update OPENALEX_API_KEY production
```

`OPENALEX_API_KEY` 是可选变量；如果生产环境还没有它，使用以下命令添加，而不是重复更新：

```powershell
vercel env add OPENALEX_API_KEY production
```

当前项目允许的 Vercel 变量只有以上名称。Resend 的 SMTP 变量属于 Supabase Auth 的 SMTP 设置，应在 Supabase 控制台配置，不要把 SMTP 密码放进浏览器环境变量或 Git。

环境变量更新后，需要让新的值进入新的生产运行实例：

```powershell
vercel redeploy <生产部署地址> --target production
```

重新部署完成后，用“查看运行状态”和“查看错误”两节的命令确认结果。

## 4. 执行数据库迁移

生产数据库只执行仓库中已经提交的 migration，当前顺序是：

1. `20260912000000_create_migration_probe.sql`
2. `20260912010000_create_library_schema.sql`
3. `20260912020000_harden_library_constraints_and_rls.sql`
4. `20260913000000_add_source_rate_state.sql`
5. `20260913000001_add_search_cache.sql`

先在本地完成项目检查：

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

首次在这台电脑操作 Supabase 时，登录并绑定真实项目：

```powershell
supabase login
supabase link --project-ref <Supabase项目Ref>
```

确认绑定的是生产项目后，推送尚未执行的迁移：

```powershell
supabase db push
```

执行后在 Supabase 控制台确认迁移记录和表结构。生产环境禁止执行以下命令，因为它会清空并重建本地数据库，不是生产迁移命令：

```powershell
pnpm db:reset
```

迁移失败时停止发布，不手工删除表，不修改已经执行的 migration。应保留错误信息，编写新的前向修正 migration，并先在测试项目验证。

## 5. 备份元数据

当前产品不保存 PDF，数据库备份只涉及文献元数据、来源记录和用户文献库数据。备份可能包含个人笔记和邮箱关联信息，应放在项目目录外并妥善保护。

在项目目录外创建备份目录：

```powershell
New-Item -ItemType Directory -Force ..\literature-metadata-backups
```

确认已通过 `supabase link` 绑定生产项目后，导出 `public` 数据，不导出任何 PDF 文件：

```powershell
supabase db dump --linked --data-only --schema public --file "..\literature-metadata-backups\metadata-$(Get-Date -Format yyyyMMdd-HHmmss).sql"
```

完成后确认备份文件存在，并将备份目录限制为只有必要的维护人员可以读取。不要把备份文件放回 Workspace、提交到 GitHub 或发送到聊天中。

## 6. 恢复版本

先列出最近的生产部署，找到上一个已经验证为 `READY` 的版本：

```powershell
vercel list <项目名> --environment production --limit 20
```

确认旧版本与当前数据库结构兼容后，执行 Vercel 回滚：

```powershell
vercel rollback <上一可用部署地址或部署编号>
```

查看回滚状态：

```powershell
vercel rollback status <项目名>
```

回滚后再次查看生产部署和日志，并人工打开首页、搜索页和登录页。数据库 migration 没有自动回滚；不要使用 `pnpm db:reset`、删除生产表或强制覆盖 migration 来恢复数据库。数据库结构问题应使用新的前向修正 migration 处理。

## 7. 暂停服务

出现持续错误、数据隔离风险或需要紧急维护时，可以暂停生产流量：

```powershell
vercel project pause <项目名>
```

暂停后，访问者会看到 Vercel 的错误页面。确认问题已处理、环境变量和数据库状态都正常后恢复服务：

```powershell
vercel project resume <项目名>
```

恢复后用以下命令确认最新生产部署状态：

```powershell
vercel list <项目名> --environment production --limit 5
vercel logs --environment production --level error --since 15m --limit 100
```

任何运维操作都不得绕过登录、付费墙、访问控制或数据源限流，不得收集第三方数据库账号、密码、验证码或会话信息。
