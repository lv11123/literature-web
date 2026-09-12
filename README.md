# 文献聚合搜索 Web

这是一个使用 Next.js、TypeScript、Tailwind CSS、Supabase 和 pnpm 的文献聚合搜索 Web 项目。以下步骤按 Windows PowerShell 编写，命令都应在项目根目录执行。

## 1. 准备工具

先确认 Node.js、pnpm 和 Git 可用：

```powershell
node --version
pnpm --version
git --version
```

当前项目锁定 pnpm 11。只运行网页和普通测试需要 Node.js、pnpm；初始化本地数据库还需要 Supabase CLI 和 Docker Desktop：

```powershell
supabase --version
docker --version
```

如果这两个命令无法识别，暂时不能运行本地 Supabase 数据库相关步骤。不要用它们连接生产数据库替代本地验证。

## 2. 安装依赖

在项目根目录执行：

```powershell
pnpm install --frozen-lockfile
```

`--frozen-lockfile` 会按照现有 `pnpm-lock.yaml` 安装，不会改写依赖版本。

## 3. 配置环境变量

复制环境变量模板：

```powershell
Copy-Item .env.example .env.local
```

打开 `.env.local`，只填写你自己的值，不要把真实密钥写入 README 或提交到 Git。

| 变量 | 用途 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目地址，可被浏览器读取 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 匿名公钥，可被浏览器读取 |
| `SUPABASE_SERVICE_ROLE_KEY` | 服务端数据库和限流操作密钥，只能放在服务端 |
| `ANONYMOUS_SEARCH_HASH_SALT` | 匿名搜索标识哈希盐，只能放在服务端 |
| `CROSSREF_MAILTO` | Crossref 礼貌请求使用的联系邮箱 |
| `OPENALEX_API_KEY` | OpenAlex 平台 Key，可选，只能放在服务端 |
| `RESEND_SMTP_HOST`、`RESEND_SMTP_PORT` | Supabase Auth 自定义 SMTP 地址和端口 |
| `RESEND_SMTP_USERNAME`、`RESEND_SMTP_PASSWORD` | Supabase Auth SMTP 账号和密码 |
| `RESEND_SMTP_FROM_EMAIL`、`RESEND_SMTP_FROM_NAME` | 验证码邮件的发件信息 |

本地 Supabase 启动后，可以用 `pnpm db:status` 查看本地地址和密钥，再将对应值填入 `.env.local`。`.env.local` 已被 `.gitignore` 忽略。

## 4. 初始化本地数据库

以下命令操作本地 Supabase 数据库：

```powershell
pnpm db:start
pnpm db:status
pnpm db:reset
pnpm db:test
```

首次使用时先运行 `pnpm db:start`。`pnpm db:reset` 会重新执行 `supabase/migrations` 中的迁移并清理本地数据库数据，只对本地数据库使用。`pnpm db:test` 用于运行数据库测试。

如果 `pnpm db:start` 报告找不到 `supabase` 或 Docker，请先安装并启动 Supabase CLI、Docker Desktop，再重新执行本节命令。

## 5. 启动开发环境

在项目根目录执行：

```powershell
pnpm dev
```

浏览器打开 `http://127.0.0.1:3000`。开发服务器正在运行时，终端会保持占用。

如果命令提示 `Another next dev server is already running`，说明 `3000` 端口已有本项目开发服务器，直接打开上面的地址即可，不要重复启动。

停止开发服务器时，在该终端按：

```text
Ctrl+C
```

停止本地 Supabase 服务时执行：

```powershell
pnpm db:stop
```

## 6. 运行检查和测试

按顺序执行以下命令：

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

这些是本地格式检查、静态检查、类型检查、单元测试和端到端测试。`pnpm test:e2e` 会按照 `playwright.config.ts` 的配置自动启动或复用本地开发服务器。

也可以执行项目已定义的组合检查命令：

```powershell
pnpm check
```

日常测试不要运行 `pnpm test:openalex`、`pnpm test:crossref` 或 `pnpm test:arxiv`，这些是手动实时接口测试，会访问外部数据源并受网络和速率限制影响。

## 7. 结束本地环境

1. 在运行 `pnpm dev` 的终端按 `Ctrl+C`。
2. 如果启动过本地 Supabase，执行 `pnpm db:stop`。

不要提交 `.env.local`、真实密钥、验证码、账号信息或本地数据库文件。
