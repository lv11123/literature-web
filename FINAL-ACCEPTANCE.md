# 文献聚合搜索 Web 首版最终验收

验收日期：2026-09-13

验收范围：`MVP-CHECKLIST.md`、`文献聚合搜索 Web 产品 PRD.md`、`文献聚合搜索 Web 产品项目交接文档.md`、`产品概念模板.html`，以及当前 Workspace 中的实现、测试和已有验证记录。

## 验收规则

- `通过`：实现、必要的本地测试或可核验材料均满足要求。
- `未通过`：存在缺失、真实环境未验证、外部接口失败或与基线要求冲突。部分完成不记为通过。
- `不适用`：清单明确排除，或明确属于未来授权后的条件事项，不属于首版实现验收。

## 总体结论

**首版最终验收：未通过。**

当前逐项统计：82 项通过、13 项未通过、13 项不适用。

本地代码质量和模拟测试证据较完整，但仍有以下阻断项：

- arXiv 真实接口测试失败，三源真实低频搜索因此未能全部成功。
- Supabase CLI 和 Docker 未安装，邮箱验证码、数据库迁移、用户文献库的真实服务链路未完成验证。
- 尚未逐个验证实际 PDF 地址的公开合法性，也没有完成目标规模的实际云环境容量验证。
- 当前概念图没有找到用户明确“通过”的确认记录。

本轮已修复并回归验证：搜索结果列表不再提供 PDF 下载链接，下载入口仅保留在独立详情页；`e2e/home.spec.ts` 17 项全部通过。
本轮还完成了不访问外部数据源的 20 位用户×每人 20 次搜索模拟；缓存、匿名限制、超时和外部请求上界均通过测试。该模拟不替代实际云平台额度核对。

## 自动检查证据

| 检查项 | 结果 | 验证位置 |
|---|---|---|
| Prettier | 通过 | `pnpm format:check`，当前命令输出 All matched files use Prettier code style |
| ESLint | 通过 | `pnpm lint` |
| TypeScript | 通过 | `pnpm typecheck` |
| 生产构建 | 通过 | `pnpm build`，Next.js 所有页面和 API 均生成动态路由 |
| 单元测试 | 通过 | `node_modules/.bin/vitest.cmd run`：30 个测试文件、156 个测试通过 |
| 端到端测试 | 通过 | `node_modules/.bin/playwright.cmd test`：32 个测试通过；复用已运行的本地开发服务器 |
| 外部开发工具 | 未通过 | 当前 `supabase --version` 和 `docker --version` 均不可用 |

## 逐项验收

### 产品定位与用户

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| P-01 | 产品是面向公众的文献搜索与个人文献整理 Web 工具 | 通过 | `文献聚合搜索 Web 产品 PRD.md:5`；`src/app/page.tsx:539`；`e2e/home.spec.ts:3` |
| P-02 | 主要服务计算机科学与技术领域的研究者 | 通过 | `文献聚合搜索 Web 产品 PRD.md:5`；产品界面未引入与该定位冲突的范围 |
| P-03 | 每周输入关键词，查找近五年论文，筛选合法 PDF 并整理进文献库 | 通过 | `文献聚合搜索 Web 产品 PRD.md:20`；`src/app/page.tsx:629`；`e2e/library.spec.ts:17` |
| P-04 | 电脑端为主并支持基本移动端适配 | 通过 | `产品概念模板.html:1293`；`responsive-screenshots/discover-mobile.png`；`responsive-screenshots/library-mobile.png` |
| P-05 | 产品界面主要使用中文 | 通过 | `src/app/page.tsx:539`；`src/app/library/page.tsx:45`；`src/app/login/page.tsx:138` |
| P-06 | 论文标题和摘要保留来源原文 | 通过 | `src/lib/server/sources/openalex.ts:154`；`src/lib/server/sources/crossref.ts:139`；`src/lib/server/sources/arxiv.ts:198`；`e2e/home.spec.ts:693` |
| P-07 | 首版目标规模约为每天 10 位用户、每人约 10 次搜索 | 通过 | `MVP-CHECKLIST.md:13`；按后续确认的更严格规模，`SMALL-SCALE-SIMULATION.md:5` 和 `test/small-scale-simulation.test.ts:62` 完成 20 位用户×每人 20 次的本地逻辑模拟；不访问外部数据源 |

### 数据源

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| DS-01 | OpenAlex 为首版站内主聚合来源 | 通过 | `src/lib/server/sources/openalex.ts:66`；`OPENALEX-LIVE-RESULT.md:7` |
| DS-02 | Crossref 为首版站内元数据补充来源 | 通过 | `src/lib/server/sources/crossref.ts:68`；`CROSSREF-LIVE-RESULT.md:7` |
| DS-03 | arXiv 为首版站内聚合来源 | 未通过 | `src/lib/server/sources/arxiv.ts:113` 已实现，但 `ARXIV-LIVE-RESULT.md:8` 的一次真实请求失败 |
| DS-04 | 知网提供携带关键词的官网搜索入口 | 通过 | `src/lib/external-search.ts:18`；`e2e/home.spec.ts:836` |
| DS-05 | 万方提供携带关键词的官网搜索入口 | 通过 | `src/lib/external-search.ts:20`；`e2e/home.spec.ts:836` |
| DS-06 | Springer 提供携带关键词的官网搜索入口 | 通过 | `src/lib/external-search.ts:22`；`e2e/home.spec.ts:836` |
| DS-07 | IEEE Xplore 提供携带关键词的官网搜索入口 | 通过 | `src/lib/external-search.ts:24`；`e2e/home.spec.ts:836` |
| DS-08 | 暂不聚合的数据源显示“该来源暂不支持站内聚合” | 通过 | `src/app/page.tsx:705`；`src/app/page.tsx:716`；`search-results-screenshot.png` |
| DS-09 | 首版只使用免费、合法、稳定并符合官方规则的数据源能力 | 通过 | `首版数据源能力验证.md:9`；`COMPLIANCE-CHECK.md:22`；受限来源没有连接器 |
| DS-10 | 普通用户不需要自行配置数据源 API Key | 通过 | `src/lib/server/sources/openalex.ts:117`；`README.md:46`；`OPENALEX-LIVE-RESULT.md:10` |
| DS-11 | 开发前复核 OpenAlex 最新 Key 要求、免费额度和条款 | 通过 | `首版数据源能力验证.md:128`；`首版数据源能力验证.md:142`；验证日期为 2026-09-11 |
| DS-12 | 复核 OpenAlex、Crossref、arXiv 的字段、速率限制和不可用处理 | 通过 | `首版数据源能力验证.md:89`；`首版数据源能力验证.md:160`；`src/lib/server/search/unified-search.ts:216` |
| DS-13 | 未来取得授权后再判断 Springer、IEEE Xplore 连接器 | 不适用 | `MVP-CHECKLIST.md:31` 明确说明不属于当前首版承诺；`首版数据源能力验证.md:204` |

### 匿名搜索与登录

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| AU-01 | 匿名用户无需注册即可搜索和查看公开结果 | 通过 | `src/app/api/search/route.ts:282`；`e2e/home.spec.ts:9`；`e2e/access-rules.spec.ts:17` |
| AU-02 | 每个匿名用户每天最多搜索 20 次 | 通过 | `src/lib/server/limits/anonymous-search.ts:3`；`test/anonymous-search.test.ts:13`；第 20 次和第 21 次均有测试 |
| AU-03 | 收藏、同步和管理文献时才要求注册或登录 | 通过 | `src/components/add-to-library-action.tsx:28`；`e2e/access-rules.spec.ts:28`；`e2e/access-rules.spec.ts:89` |
| AU-04 | 登录方式为邮箱验证码 | 未通过 | `src/app/login/page.tsx:34` 已实现界面；但 `e2e/auth.spec.ts:8` 使用接口替身，当前未配置 Supabase/Resend 真实链路 |
| AU-05 | 登录使用独立页面 | 通过 | `src/app/login/page.tsx:8`；`login-screenshot.png` |
| AU-06 | 登录后不自动重复登录前的收藏或保存动作 | 通过 | `src/components/add-to-library-action.tsx:33`；`e2e/access-rules.spec.ts:28`；`e2e/access-rules.spec.ts:89` |
| AU-07 | 不收集或保存第三方数据库账号、密码、验证码或机构会话 | 通过 | `COMPLIANCE-CHECK.md:17`；`COMPLIANCE-CHECK.md:35`；`e2e/auth.spec.ts:48` |

### 关键词与检索范围

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| QS-01 | 只按用户输入的原语言检索 | 通过 | `src/app/page.tsx:346`；`src/lib/server/search/unified-search.ts:192`；`e2e/home.spec.ts:693` |
| QS-02 | 不自动翻译或跨语言扩展关键词 | 通过 | `src/lib/server/search/unified-search.ts:194`；未发现翻译或扩展步骤；`e2e/home.spec.ts:693` |
| QS-03 | 默认搜索标题、摘要和作者关键词 | 通过 | `src/lib/server/sources/openalex.ts:99`；`src/lib/server/sources/crossref.ts:110`；`src/lib/server/sources/arxiv.ts:146` |
| QS-04 | 支持切换到全文搜索 | 通过 | `src/app/page.tsx:645`；`e2e/home.spec.ts:863` |
| QS-05 | 全文搜索只覆盖依法开放且数据源支持全文查询的内容 | 通过 | `src/lib/server/search/unified-search.ts:68`；`src/lib/server/search/unified-search.ts:240`；`e2e/home.spec.ts:863` |
| QS-06 | 默认筛选近五年论文 | 通过 | `src/app/page.tsx:276`；`src/app/page.tsx:629`；`src/lib/server/search/unified-search.ts:362` |
| QS-07 | 支持按数据源筛选 | 通过 | `src/app/page.tsx:584`；`e2e/home.spec.ts:629` |
| QS-08 | 支持按年份筛选 | 通过 | `src/app/page.tsx:620`；`e2e/home.spec.ts:629` |
| QS-09 | 支持按开放获取状态筛选 | 通过 | `src/app/page.tsx:633`；`e2e/home.spec.ts:629` |
| QS-10 | 常用筛选直接显示，其他已确认筛选通过“更多筛选”展开 | 通过 | `src/app/page.tsx:657`；`src/app/page.tsx:673`；`e2e/home.spec.ts:919` |

### 搜索处理与结果

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| SR-01 | OpenAlex、Crossref、arXiv 并行查询 | 通过 | `src/lib/server/search/unified-search.ts:116`；`src/lib/server/search/unified-search.ts:145` |
| SR-02 | 已完成的数据源先返回，其他来源随后补充 | 通过 | `src/lib/server/search/unified-search.ts:145`；`e2e/home.spec.ts:513` |
| SR-03 | 页面显示各数据源加载、成功、超时或暂时不可用状态 | 通过 | `src/types/search.ts:24`；`src/app/page.tsx:748`；`e2e/home.spec.ts:598` |
| SR-04 | 自动合并重复文献 | 通过 | `src/lib/papers/deduplicate.ts:5`；`test/deduplicate.test.ts:40` |
| SR-05 | 合并后默认展示一条统一记录 | 通过 | `src/lib/papers/deduplicate.ts:125`；`e2e/home.spec.ts:50` |
| SR-06 | 用户可以查看同一文献的各来源记录 | 通过 | `src/app/papers/[id]/page.tsx:187`；`e2e/home.spec.ts:385` |
| SR-07 | 综合排序考虑相关性、发表时间、引用量和开放 PDF | 通过 | `src/lib/papers/sort.ts:3`；`test/sort.test.ts:56` |
| SR-08 | 搜索结果使用统一混合列表 | 通过 | `src/app/page.tsx:775`；`e2e/home.spec.ts:50` |
| SR-09 | 传统分页，每页固定 20 条 | 通过 | `src/types/search.ts:43`；`src/app/page.tsx:979`；`e2e/home.spec.ts:715` |
| SR-10 | 结果显示标题、作者、年份、期刊或会议、摘要、引用量、开放状态、PDF 状态和来源 | 通过 | `src/app/page.tsx:803`；`src/app/page.tsx:836`；`e2e/home.spec.ts:50` |
| SR-11 | 去重规则避免误合并不同论文 | 通过 | `test/deduplicate.test.ts:129`；`test/deduplicate.test.ts:140` |
| SR-12 | 单个来源超时不阻塞全部渐进返回 | 通过 | `src/lib/server/search/unified-search.ts:157`；`test/unified-search.test.ts:492`；`e2e/home.spec.ts:513` |
| SR-13 | 搜索缓存减少重复请求并符合数据源规则 | 通过 | `src/lib/server/cache/search-cache.ts:105`；`test/search-cache.test.ts:82`；`test/unified-search.test.ts:342` |

### 快速详情与完整详情

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| DT-01 | 点击结果后在右侧显示快速详情 | 通过 | `src/app/page.tsx:904`；`e2e/home.spec.ts:318`；`quick-detail-screenshot.png` |
| DT-02 | 提供独立的完整文献详情页 | 通过 | `src/app/papers/[id]/page.tsx:25`；`e2e/home.spec.ts:385`；`paper-detail-screenshot.png` |
| DT-03 | 详情展示已确认的统一文献字段 | 通过 | `src/app/papers/[id]/page.tsx:93`；`src/app/papers/[id]/page.tsx:154`；`e2e/home.spec.ts:385` |
| DT-04 | 完整详情顺序为基本信息、摘要、全文获取、各数据源记录 | 通过 | `src/app/papers/[id]/page.tsx:83`；`src/app/papers/[id]/page.tsx:142`；`e2e/home.spec.ts:454` |
| DT-05 | 搜索结果列表只提示 PDF 是否可用，下载操作放在详情页 | 通过 | `MVP-CHECKLIST.md:86`；`src/app/page.tsx:867` 结果列表仅保留状态提示和详情入口；`src/app/papers/[id]/page.tsx:160` 详情页保留下载入口；`e2e/home.spec.ts:50`、`e2e/home.spec.ts:158` 验证列表无下载链接 |
| DT-06 | 文献详情提供加入文献库入口 | 通过 | `src/app/papers/[id]/page.tsx:121`；`e2e/home.spec.ts:385` |
| DT-07 | 详情页支持单篇 BibTeX 或 RIS 导出 | 通过 | `src/app/papers/[id]/page.tsx:123`；`e2e/home.spec.ts:482` |

### 全文获取

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| FT-01 | 明确开放获取时显示“下载开放获取 PDF” | 通过 | `src/app/papers/[id]/page.tsx:159`；`test/open-access.test.ts:9`；`e2e/home.spec.ts:385` |
| FT-02 | 开放 PDF 由用户浏览器直接访问或下载 | 通过 | `src/app/papers/[id]/page.tsx:162`；`src/app/papers/[id]/page.tsx:165`；没有 PDF Route Handler |
| FT-03 | 平台不保存、缓存、代理或重新分发 PDF | 通过 | `COMPLIANCE-CHECK.md:20`；`src/lib/server/cache/search-cache.ts:223`；`supabase/migrations/20260913000001_add_search_cache.sql:3` |
| FT-04 | 只有开放状态和授权确认时才提供下载 | 通过 | `src/lib/papers/open-access.ts:21`；`src/lib/papers/open-access.ts:33`；`test/open-access.test.ts:55` |
| FT-05 | 付费或权限不明文献提供官方页面入口 | 通过 | `src/lib/papers/official-link.ts:4`；`e2e/home.spec.ts:252` |
| FT-06 | 学校或单位订阅权限由用户在对应官网完成 SSO 和下载 | 通过 | `文献聚合搜索 Web 产品 PRD.md:155`；`src/lib/external-search.ts:18`；产品不接管 SSO |
| FT-07 | 逐个验证 PDF 地址属于可公开访问的合法版本 | 未通过 | `MVP-CHECKLIST.md:100`；`LIVE-SEARCH-VALIDATION.md:12` 只有统计结果；没有逐个地址和许可验证记录 |

### 个人文献库

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| LB-01 | 注册用户可以使用个人文献库 | 未通过 | `src/app/api/library/route.ts:42` 有会话检查；`e2e/library-layout.spec.ts:46` 使用接口替身；真实 Supabase 未配置 |
| LB-02 | 文献库保存元数据、来源记录和原始链接，不保存 PDF | 通过 | `src/app/api/library/route.ts:212`；`test/library-route.test.ts:115`；数据库仅有 `pdf_url` 字符串字段 |
| LB-03 | 文献库支持跨设备同步元数据 | 未通过 | `TECHNICAL-DESIGN.md:38` 说明使用 Supabase；当前缺少真实数据库和双会话读取验证 |
| LB-04 | 支持层级标签 | 未通过 | `src/components/tag-manager.tsx:15` 和 `e2e/tag-management.spec.ts:7` 已实现模拟流程，但真实数据库未验证 |
| LB-05 | 阅读状态只有未读、阅读中、已读 | 未通过 | `src/types/library.ts:3`；`supabase/migrations/20260912010000_create_library_schema.sql:43`；真实迁移未执行 |
| LB-06 | 支持个人 Markdown 笔记 | 未通过 | `src/lib/library/markdown-note.ts:1`；`e2e/markdown-notes.spec.ts:25` 使用接口替身；真实 Supabase 未验证 |
| LB-07 | Markdown 笔记内容可以被文献库搜索 | 未通过 | `src/app/api/library/route.ts:154`；`e2e/library-search.spec.ts:51` 使用接口替身；真实数据库查询未验证 |
| LB-08 | 文献库搜索覆盖标题、作者和个人笔记 | 未通过 | `src/app/api/library/route.ts:157`；`src/lib/library/search.ts:1`；真实用户数据隔离链路未验证 |
| LB-09 | 文献库采用左侧标签、中间列表、顶部状态筛选、右侧笔记区 | 通过 | `src/components/library-workspace.tsx:295`；`src/components/library-workspace.tsx:375`；`library-layout-screenshot.png` |
| LB-10 | 文献库支持批量导出 BibTeX 和 RIS | 通过 | `src/lib/export/bibtex.ts:36`；`src/lib/export/ris.ts:31`；`e2e/library-bibtex.spec.ts:69`；`e2e/library-bibtex.spec.ts:120` |

### 保存检索

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| SV-01 | 注册用户可以保存检索条件 | 未通过 | `src/app/api/saved-searches/route.ts:44` 已实现；`e2e/saved-search.spec.ts:3` 使用接口替身；真实 Auth/数据库未验证 |
| SV-02 | 首版不主动发送新文献提醒 | 不适用 | `MVP-CHECKLIST.md:122` 明确不做；`DEPLOYMENT.md:217`；无提醒任务或消息队列 |

### 页面与信息架构

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| IA-01 | 一级导航只包含发现文献和我的文献库 | 通过 | `src/app/page.tsx:469`；`src/app/library/page.tsx:20`；`产品概念模板.html:1330` |
| IA-02 | 首页首屏显示产品名称、一句话说明和搜索框 | 通过 | `src/app/page.tsx:459`；`src/app/page.tsx:540`；`search-results-screenshot.png` |
| IA-03 | 包含发现文献/搜索结果页 | 通过 | `src/app/page.tsx:273`；`e2e/home.spec.ts:3` |
| IA-04 | 包含右侧快速详情 | 通过 | `src/app/page.tsx:904`；`quick-detail-screenshot.png` |
| IA-05 | 包含独立文献详情页 | 通过 | `src/app/papers/[id]/page.tsx:25`；`paper-detail-screenshot.png` |
| IA-06 | 包含我的文献库 | 通过 | `src/app/library/page.tsx:9`；`library-layout-screenshot.png` |
| IA-07 | 包含独立邮箱验证码登录页 | 通过 | `src/app/login/page.tsx:8`；`login-screenshot.png` |
| IA-08 | 正式界面覆盖概念模板对应内容 | 通过 | `产品概念模板.html:1347`；`产品概念模板.html:1461`；六张页面截图和 `responsive-screenshots/` |
| IA-09 | 开发完成后检查模板页面内容、布局和交互 | 通过 | `产品概念模板.html:1143`；`产品概念模板.html:1293`；`e2e/home.spec.ts:919`；页面截图 |
| IA-10 | 基本移动端无溢出、重叠或无法操作 | 通过 | `responsive-screenshots/discover-mobile.png`；`responsive-screenshots/full-detail-mobile.png`；`responsive-screenshots/library-mobile.png`；`responsive-screenshots/login-mobile.png` |

### 成本、稳定性与访问规则

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| OP-01 | 首版尽量使用免费 API 和免费托管额度 | 通过 | `TECHNICAL-DESIGN.md:29`；`DEPLOYMENT.md:162`；未引入付费搜索引擎或独立基础设施 |
| OP-02 | 搜索结果需要缓存 | 通过 | `src/lib/server/cache/search-cache.ts:105`；`test/search-cache.test.ts:102` |
| OP-03 | 处理数据源超时、限流和暂时不可用 | 通过 | `src/lib/server/search/unified-search.ts:216`；`src/lib/server/rate-limit/source-rate.ts:59`；`e2e/home.spec.ts:513` |
| OP-04 | arXiv 遵守官方速率限制，不并发绕过 | 通过 | `src/lib/server/sources/arxiv.ts:7`；`src/lib/server/sources/arxiv.ts:74`；`test/arxiv.test.ts:86`；`COMPLIANCE-CHECK.md:23` |
| OP-05 | 技术栈和部署可在首版规模下使用免费或低成本额度 | 未通过 | `DEPLOYMENT.md:162` 明确要求上线当天重新核对额度；`DEPLOYMENT.md:176` 只有估算，没有实际账号计划或容量验证 |
| OP-06 | 上线前验证匿名限制、缓存和外部请求量 | 通过 | `MVP-CHECKLIST.md:148`；`SMALL-SCALE-SIMULATION.md:5` 记录 20 位用户×每人 20 次、缓存重复查询、匿名第 21 次拒绝、单来源超时和最多 1,200 次三源替身调用；`test/small-scale-simulation.test.ts:62`、`test/small-scale-simulation.test.ts:100`、`test/small-scale-simulation.test.ts:134` 共 3 项测试通过。该记录不替代实际平台额度核对 |

### 明确不做

以下项目不是首版应实现的功能，因此统一标记为“不适用”；依据同时用于确认当前没有把它们作为通过条件。

| 编号 | 明确不做 | 验收结果 | 验证位置 |
|---|---|---|---|
| N-01 | 不绕过登录、付费墙、访问控制、验证码、机构 SSO、监管或数据源限流 | 不适用 | `MVP-CHECKLIST.md:154`；`COMPLIANCE-CHECK.md:17` |
| N-02 | 不抓取并分发未获授权的全文 | 不适用 | `MVP-CHECKLIST.md:155`；`COMPLIANCE-CHECK.md:22` |
| N-03 | 不使用高风险网页抓取强行聚合知网、万方、Springer 或 IEEE Xplore | 不适用 | `MVP-CHECKLIST.md:156`；`首版数据源能力验证.md:193` |
| N-04 | 不承诺所有优先数据库都在首版站内返回结果 | 不适用 | `MVP-CHECKLIST.md:157`；`首版数据源能力验证.md:176` |
| N-05 | 不在产品内下载付费数据库全文 | 不适用 | `MVP-CHECKLIST.md:158`；`src/lib/external-search.ts:18` |
| N-06 | 不在平台服务器保存用户下载的 PDF | 不适用 | `MVP-CHECKLIST.md:159`；`COMPLIANCE-CHECK.md:20` |
| N-07 | 不让平台后端代替用户使用学校或单位订阅权限 | 不适用 | `MVP-CHECKLIST.md:160`；`文献聚合搜索 Web 产品 PRD.md:157` |
| N-08 | 不在搜索前强制用户注册 | 不适用 | `MVP-CHECKLIST.md:161`；`e2e/home.spec.ts:9` |
| N-09 | 不自动翻译或跨语言扩展检索词 | 不适用 | `MVP-CHECKLIST.md:162`；`src/lib/server/search/unified-search.ts:192` |
| N-10 | 首版不提供主动新文献提醒 | 不适用 | `MVP-CHECKLIST.md:163`；`DEPLOYMENT.md:217` |
| N-11 | 不擅自加入 PRD 和交接文档没有确认的新功能 | 不适用 | `MVP-CHECKLIST.md:164`；`文献聚合搜索 Web 产品项目交接文档.md:128` |

### 开发启动状态

| 编号 | 基线要求 | 验收结果 | 验证位置与说明 |
|---|---|---|---|
| ST-01 | PRD、数据源边界、信息架构和概念原型已经形成 | 通过 | `文献聚合搜索 Web 产品项目交接文档.md:161`；目标四份基准文档均存在 |
| ST-02 | 用户已确认当前产品概念图通过 | 未通过 | 当前对话中有多次要求生成和查看概念图，但没有明确“通过”确认；`MVP-CHECKLIST.md:171` 仍列为待验证 |
| ST-03 | 用户已明确确认进入正式开发阶段 | 通过 | `文献聚合搜索 Web 产品项目交接文档.md:230`；后续已有正式项目初始化和功能实现请求 |
| ST-04 | GitHub 开源项目比较形成可追溯调研结果 | 通过 | `OPEN-SOURCE-COMPARISON.md:3`；`OPEN-SOURCE-COMPARISON.md:9`；8 个项目的地址、许可证和更新时间已记录 |
| ST-05 | 正式开发前确定前端、后端、数据库、测试和部署技术方案 | 通过 | `TECHNICAL-DESIGN.md:29`；`TECHNICAL-DESIGN.md:42`；`TECHNICAL-DESIGN.md:46`；`package.json:3` |

## 必须处理后才能重新验收

1. 在可用的 Supabase 项目和 Resend SMTP 配置下，验证邮箱验证码、数据库迁移、RLS、文献库、标签、阅读状态、笔记和保存检索。
2. 重新执行一次 arXiv 单请求真实测试；成功后再重新执行低频三源端到端验证。
3. 对实际开放 PDF 地址逐个核对来源、许可和公开可访问性，并保留验证记录。

本地目标规模模拟已完成；剩余未通过项均需要真实外部服务、人工许可核验或用户确认，不能由本地替身测试代替。

本轮修复了 DT-05 的结果列表下载入口并更新对应端到端回归断言，同时补充了 P-07 和 OP-06 的本地规模模拟证据；其他未通过项未被强行改判。
