# 学术文献产品开源项目比较

调研日期：2026-09-11

复核日期：2026-09-11

调研范围：学术文献聚合搜索、开放获取发现、个人文献管理，以及与本项目首版能力直接相关的去重、引用导出和文献发现流程。

验证方式：8 个候选仓库均已通过只读 Git 远程连接确认地址有效，并复核了 GitHub 仓库页面、仓库许可证文件、README、依赖清单和默认分支公开提交记录。下文“最近更新时间”统一采用公开提交记录中的 UTC 时间，不等同于正式版本发布日期。

复用判断仅依据仓库中可见的许可证文件，不构成法律意见。仓库许可证只约束仓库代码，不自动授予项目名称、商标、第三方素材、论文全文、外部 API 或外部网站数据的使用权。

## 结论总览

| 项目 | 地址核验 | 仓库许可证 | 默认分支最近更新时间（UTC） | 当前代码借鉴结论 |
|---|---|---|---|---|
| [Zotero](https://github.com/zotero/zotero) | 有效，默认分支 `main` | AGPL-3.0 | 2026-09-10 13:53:46 | 当前只参考产品与数据模型；除非整个衍生网络服务接受 AGPL 要求，否则不复制代码 |
| [JabRef](https://github.com/JabRef/jabref) | 有效，默认分支 `main` | MIT | 2026-09-10 15:56:57 | 可在保留 MIT 声明后借鉴代码；外部数据源权限需另行核验 |
| [Paperlib](https://github.com/Future-Scholars/paperlib) | 有效，默认 HEAD 为 `chore/official-sync` | GPL-3.0 | 2025-11-08 21:53:10 | 当前只参考交互和模块划分；项目许可策略未确定前不复制 GPL 代码 |
| [OpenAlex Guts](https://github.com/ourresearch/openalex-guts) | 有效，默认分支 `main` | MIT | 2026-03-06 03:01:56 | 可在保留 MIT 声明后借鉴代码，但首版优先调用 OpenAlex API |
| [Unpaywall / oadoi](https://github.com/ourresearch/oadoi) | 有效，默认分支 `master` | MIT | 2026-09-01 17:53:29 | 可借鉴 DOI/OA 数据处理代码；抓取与 PDF 处理代码不符合本项目范围，不采用 |
| [Head Start](https://github.com/OpenKnowledgeMaps/Headstart) | 有效，默认分支 `master` | MIT | 2026-07-17 12:08:29 | 可在逐文件核验后借鉴 MIT 代码；知识地图不属于首版 |
| [CoLRev](https://github.com/CoLRev-Environment/colrev) | 有效，默认分支 `main` | MIT | 2026-07-30 06:03:42 | 可借鉴查询、去重和连接器代码；不引入其完整 CLI/Git 工作流 |
| [Inciteful Web](https://github.com/inciteful-xyz/inciteful-web) | 有效，默认分支 `master` | AGPL-3.0 | 2026-09-03 03:39:59 | 当前只参考界面和交互思路；未接受 AGPL 前不复制代码 |

## 许可证与代码借鉴边界

| 许可证 | 涉及项目 | 在本项目中的处理 |
|---|---|---|
| MIT | JabRef、OpenAlex Guts、oadoi、Head Start、CoLRev | 可以复制、修改和合并代码，但必须保留原版权和 MIT 许可证声明；复制前仍需检查具体文件是否包含不同许可证或第三方代码。 |
| GPL-3.0 | Paperlib | 可以在遵守 GPL-3.0 的前提下使用；由于本项目尚未确定采用 GPL，当前不复制其代码，只进行独立实现和产品思路参考。 |
| AGPL-3.0 | Zotero、Inciteful Web | 可以在遵守 AGPL-3.0 的前提下使用；网络服务还涉及向用户提供对应源代码的义务。当前不复制其代码，只参考公开行为、信息架构和数据模型。 |

统一边界：即使代码采用 MIT，也不得直接复用违反本项目规则的付费墙绕过、高风险网页抓取、未授权全文下载或服务器 PDF 存储逻辑。调用外部 API 时还必须单独遵守该 API 的条款、鉴权和速率限制。

## 1. Zotero

项目地址：[zotero/zotero](https://github.com/zotero/zotero)

核验资料：[README](https://github.com/zotero/zotero/blob/main/README.md) · [许可证](https://github.com/zotero/zotero/blob/main/COPYING) · [依赖清单](https://github.com/zotero/zotero/blob/main/package.json) · [提交记录](https://github.com/zotero/zotero/commits/main/)

**许可证**

- AGPL-3.0。
- 如果直接修改其代码并作为网络服务向用户提供，通常需要按 AGPL 要求向服务用户提供对应源代码。
- Zotero 名称还是注册商标，产品命名和品牌素材不能直接照搬。

**最近更新时间**

- 默认分支 `main` 最近可验证提交时间：2026-09-10 13:53:46 UTC。

**核心功能**

- 收集、整理、引用和分享研究资料。
- 浏览器采集、文献元数据管理、标签、集合、笔记和附件管理。
- 重复文献处理、引用样式、引用导出和跨设备同步。

**架构**

- 该仓库主要是跨平台桌面客户端，服务端同步等能力位于其他仓库或服务中。
- 采用本地优先的数据管理方式，客户端保存个人文献库，再与同步服务协作。
- 功能按采集、文献记录、附件、笔记、引用和同步等模块组织。

**技术栈**

- JavaScript、React、React DOM、React Intl。
- 基于 Mozilla 桌面运行平台，并包含自身的构建脚本。
- Mocha、Chai、Sinon 等测试工具。

**代码借鉴边界**

- 当前只参考文献、作者、附件、标签、集合和笔记之间的数据关系设计。
- 当前只参考重复记录合并、列表筛选、详情编辑和引用管理的交互思路。
- 在本项目没有明确接受 AGPL-3.0 前，不复制 Zotero 源代码。

**主要缺点**

- 这是大型桌面应用，不是轻量 Web 搜索产品，整体架构不适合直接改造成首版。
- 代码历史长、平台相关层多，代码小白维护成本高。
- AGPL-3.0 会影响闭源 Web 产品直接复用代码的方式。
- 其完整附件同步和协作能力明显超出本项目首版范围。

## 2. JabRef

项目地址：[JabRef/jabref](https://github.com/JabRef/jabref)

核验资料：[README](https://github.com/JabRef/jabref/blob/main/README.md) · [许可证](https://github.com/JabRef/jabref/blob/main/LICENSE) · [构建配置](https://github.com/JabRef/jabref/blob/main/build.gradle.kts) · [提交记录](https://github.com/JabRef/jabref/commits/main/)

**许可证**

- MIT。
- 在保留版权和许可证声明的前提下，代码复用限制相对宽松。

**最近更新时间**

- 默认分支 `main` 最近可验证提交时间：2026-09-10 15:56:57 UTC。

**核心功能**

- 搜索 Crossref、IEEE Xplore、Springer、arXiv、PubMed 等多个学术目录。
- 根据 DOI、ISBN、PubMed ID 和 arXiv ID 补全文献元数据。
- BibTeX/BibLaTeX 原生管理、导入导出和引用生成。
- 层级分组、关键词、搜索过滤、重复记录合并和全文关联。

**架构**

- Java 多模块桌面应用。
- 模块包括核心文献库、图形界面、命令行、语言服务和服务端相关组件。
- 以本地 BibTeX/BibLaTeX 文本库为主要数据载体，并通过独立抓取器连接外部数据源。

**技术栈**

- Java、JavaFX、Gradle Kotlin DSL。
- 模块化 Java 工程，包含大量导入器、导出器和在线搜索连接器。
- 使用自动化测试、静态检查、OpenRewrite 和软件物料清单工具。

**代码借鉴边界**

- MIT 许可证允许在保留版权和许可证声明后，借鉴连接器、元数据规范化、去重和 BibTeX 处理代码。
- Java 实现不能直接用于当前 Web 前端，但可依法阅读并在保留许可要求的前提下移植必要算法。
- IEEE Xplore、Springer 等连接器的存在不代表本项目获得对应 API 或全文权限；这部分只能在重新核验数据源条款后决定是否采用。

**主要缺点**

- JavaFX 桌面界面不能直接复用到本项目 Web 前端。
- 功能范围很大，直接移植会引入大量本项目不需要的文献格式和桌面集成。
- 部分数据源连接能力仍受各数据库授权、API Key 和使用条款约束，不能因为 JabRef 已实现就默认本项目可合法使用。

## 3. Paperlib

项目地址：[Future-Scholars/paperlib](https://github.com/Future-Scholars/paperlib)

核验资料：[README](https://github.com/Future-Scholars/paperlib/blob/HEAD/README.md) · [依赖与许可证声明](https://github.com/Future-Scholars/paperlib/blob/HEAD/package.json) · [提交记录](https://github.com/Future-Scholars/paperlib/commits/)

**许可证**

- GPL-3.0。
- 复制或发布修改版本时需要遵守 GPL 的源代码和许可证要求。

**最近更新时间**

- 默认 HEAD `chore/official-sync` 最近可验证提交时间：2025-11-08 21:53:10 UTC（北京时间 2025-11-09 05:53:10）。
- 默认 HEAD 指向非常规同步分支，因此不能仅凭该日期判断原始主分支的维护节奏。

**核心功能**

- 面向学术论文的元数据抓取和补全。
- 全文和高级搜索、标签、文件夹、智能筛选、评分和标记。
- Markdown 或纯文本笔记、PDF 定位下载、云同步和扩展插件。
- 引用复制、写作集成和跨平台桌面支持。

**架构**

- Electron 跨平台桌面应用。
- 主进程、渲染进程、服务和扩展模块分离。
- 本地数据存储与同步能力结合，通过扩展补充抓取器和高级功能。

**技术栈**

- TypeScript、Vue 3、Vite、Electron。
- Pinia、Realm、WebDAV、Markdown-it、Citation.js。
- Vitest、Playwright、Electron Builder。

**代码借鉴边界**

- 当前只参考文献列表、标签/文件夹、右侧笔记区、Markdown 笔记和元数据扩展的交互与模块划分。
- 当前只参考计算机领域会议论文缺少 DOI 时的处理思路。
- 在本项目没有明确采用兼容 GPL-3.0 的许可证前，不复制 Paperlib 源代码。

**主要缺点**

- 核心是 Electron 桌面应用，与本项目公众 Web 架构不同。
- Realm、本地 PDF 管理、插件和桌面集成会增加首版复杂度。
- README 中包含 RSS、LLM、语义搜索等能力，但这些不属于本项目已确认首版，不能照搬。
- GPL-3.0 限制直接复制后再以其他许可证发布。

## 4. OpenAlex Guts

项目地址：[ourresearch/openalex-guts](https://github.com/ourresearch/openalex-guts)

核验资料：[README](https://github.com/ourresearch/openalex-guts/blob/main/README.md) · [许可证](https://github.com/ourresearch/openalex-guts/blob/main/LICENSE) · [依赖清单](https://github.com/ourresearch/openalex-guts/blob/main/requirements.txt) · [提交记录](https://github.com/ourresearch/openalex-guts/commits/main/)

**许可证**

- MIT。

**最近更新时间**

- 默认分支 `main` 最近可验证提交时间：2026-03-06 03:01:56 UTC。

**核心功能**

- 为 OpenAlex 计算和加工学术数据。
- 处理论文、作者、来源、机构、主题、引用关系和开放获取位置等实体数据。
- 为 OpenAlex 网站和 API 提供底层数据处理能力。

**架构**

- 大型数据计算和服务后端，不是最终用户应用。
- 包含批量数据处理、关系数据库、搜索索引、缓存和外部服务集成。
- 前端网站源码位于独立的 `openalex-gui` 仓库。

**技术栈**

- Python、Flask、SQLAlchemy。
- PostgreSQL/Redshift、Redis、Elasticsearch、S3。
- Pandas、RapidFuzz、Requests、Tenacity、Pydantic 等数据处理和容错工具。

**代码借鉴边界**

- MIT 许可证允许在保留版权和许可证声明后，借鉴字段规范化、缓存、重试和数据质量处理代码。
- OpenAlex Guts 是服务方内部生产系统，本项目不依赖其内部模块或未承诺稳定的接口。
- 首版优先调用 OpenAlex 官方公开 API，只在确有必要时参考少量通用实现。

**主要缺点**

- 这是 OpenAlex 自身的生产数据基础设施，依赖多种数据库和云服务，远超本项目每天约 100 次搜索的规模。
- 直接运行和维护整套系统成本高，也没有必要复制 OpenAlex 已提供的 API。
- 代码中的内部数据管道不能被当作稳定公共接口。

## 5. Unpaywall / oadoi

项目地址：[ourresearch/oadoi](https://github.com/ourresearch/oadoi)

核验资料：[许可证](https://github.com/ourresearch/oadoi/blob/master/LICENSE) · [依赖清单](https://github.com/ourresearch/oadoi/blob/master/requirements.txt) · [提交记录](https://github.com/ourresearch/oadoi/commits/master/)

**许可证**

- MIT。

**最近更新时间**

- 默认分支 `master` 最近可验证提交时间：2026-09-01 17:53:29 UTC。

**核心功能**

- 根据 DOI 判断论文的开放获取状态。
- 聚合出版商和开放仓储中的合法公开版本。
- 区分不同开放获取路径，并选择较合适的开放全文位置。
- 为 Unpaywall API 和数据服务提供后端能力。

**架构**

- 面向生产数据采集、清洗和查询的后端系统。
- 包含异步网络请求、数据库模型、缓存、来源采集和任务处理。
- 不是个人文献管理界面。

**技术栈**

- Python、Flask、SQLAlchemy、aiohttp。
- PostgreSQL、Redis、BigQuery、S3 等数据和缓存服务。
- BeautifulSoup、lxml、requests-cache、backoff、tenacity 等采集与容错工具。

**代码借鉴边界**

- MIT 许可证允许在保留版权和许可证声明后，借鉴 DOI 规范化、开放获取状态和开放位置建模代码。
- 可参考无法确认开放权限时不返回直接下载的保守判断。
- 仓库中的网页抓取、PDF 下载、PDF 清洗、全文采集和大规模任务代码不符合本项目已确认范围，不采用。

**主要缺点**

- 完整系统包含大规模采集、数据刷新和云基础设施，不适合首版照搬。
- 部分来源采集逻辑需要持续跟随站点和许可变化，维护成本高。
- 本项目可以优先使用 OpenAlex 返回的开放获取位置，不应自行复制一套 Unpaywall 生产系统。

## 6. Head Start

项目地址：[OpenKnowledgeMaps/Headstart](https://github.com/OpenKnowledgeMaps/Headstart)

核验资料：[README](https://github.com/OpenKnowledgeMaps/Headstart/blob/master/README.md) · [许可证](https://github.com/OpenKnowledgeMaps/Headstart/blob/master/LICENSE) · [前端依赖](https://github.com/OpenKnowledgeMaps/Headstart/blob/master/package.json) · [提交记录](https://github.com/OpenKnowledgeMaps/Headstart/commits/master/)

**许可证**

- 仓库根目录 LICENSE 文件为 MIT。
- `package.json` 的 `license` 字段为 ISC，与根许可证不一致；具体文件复制前必须检查文件头和来源，不能仅依赖包元数据。

**最近更新时间**

- 默认分支 `master` 最近可验证提交时间：2026-07-17 12:08:29 UTC。

**核心功能**

- 从学术数据源搜索文献并自动生成知识地图。
- 对结果进行主题聚类、可视化和重点论文展示。
- 支持 BASE、PubMed 等示例数据源，并可嵌入定制搜索组件。

**架构**

- Web 前端与后端工作进程/API 结合。
- 前端负责搜索交互和知识地图可视化，后端负责数据获取、处理和聚类。
- 数据源适配与可视化层相对分离。

**技术栈**

- React、Redux、TypeScript、Webpack。
- D3、Leaflet、Citation.js、Bootstrap。
- 后端相关配置使用 Python/Poetry。
- Vitest、Testing Library、Playwright。

**代码借鉴边界**

- 根 LICENSE 允许在保留 MIT 声明后借鉴数据源适配、状态管理、错误处理和 Citation.js 集成代码。
- 因 `package.json` 许可证元数据不一致，复制前必须逐文件确认，不整目录搬运。
- 知识地图、聚类和可视化代码不属于当前首版，不采用。

**主要缺点**

- 核心卖点是知识地图和聚类，不属于本项目首版需求。
- 同时包含旧版 D3、Bootstrap、jQuery 和较新的 React/TypeScript，技术迁移历史较重。
- 前后端部署和数据处理链路比本项目的列表搜索复杂。
- 许可证元数据存在不一致，复制代码前必须再次核对。

## 7. CoLRev

项目地址：[CoLRev-Environment/colrev](https://github.com/CoLRev-Environment/colrev)

核验资料：[README](https://github.com/CoLRev-Environment/colrev/blob/main/README.md) · [许可证](https://github.com/CoLRev-Environment/colrev/blob/main/LICENSE) · [项目配置](https://github.com/CoLRev-Environment/colrev/blob/main/pyproject.toml) · [提交记录](https://github.com/CoLRev-Environment/colrev/commits/main/)

**许可证**

- MIT。

**最近更新时间**

- 默认分支 `main` 最近可验证提交时间：2026-07-30 06:03:42 UTC。
- `pyproject.toml` 的项目分类标记为 Beta。

**核心功能**

- 覆盖文献综述中的检索、去重、筛选、PDF 获取和综合分析流程。
- 通过扩展连接多个检索 API。
- 保存和转换搜索查询，提供书目记录去重与数据质量处理。
- 使用 Git 支持可复现、可协作的文献综述。

**架构**

- Python 命令行应用和扩展包体系。
- 将检索、加载、去重、筛选、PDF、数据和报告拆分为工作流步骤。
- 以 Git 仓库保存项目状态和过程记录。

**技术栈**

- Python 3.10 至 3.13、Click、Pydantic、Pandas。
- `search-query`、`bib-dedupe`、RapidFuzz、requests-cache。
- GitPython、Docker、PyMuPDF、pytest、mypy。

**代码借鉴边界**

- MIT 许可证允许在保留版权和许可证声明后，借鉴查询处理、书目去重、缓存和连接器接口代码。
- 可借鉴原始来源记录与清洗后统一记录分开保存的实现。
- 系统综述筛选、Git 协作、综合分析和完整 CLI 工作流不属于本项目首版，不采用。

**主要缺点**

- 面向系统综述项目和命令行用户，不是面向公众的即时搜索 Web 产品。
- Git 工作流、筛选协议和综合分析明显超出本项目首版。
- 扩展数量多、依赖范围广，整套引入会增加部署和维护成本。

## 8. Inciteful Web

项目地址：[inciteful-xyz/inciteful-web](https://github.com/inciteful-xyz/inciteful-web)

核验资料：[README](https://github.com/inciteful-xyz/inciteful-web/blob/master/README.md) · [许可证](https://github.com/inciteful-xyz/inciteful-web/blob/master/LICENSE) · [依赖清单](https://github.com/inciteful-xyz/inciteful-web/blob/master/package.json) · [提交记录](https://github.com/inciteful-xyz/inciteful-web/commits/master/)

**许可证**

- AGPL-3.0。
- 将其代码修改后用于公开网络服务时，需要认真评估源码提供义务。

**最近更新时间**

- 默认分支 `master` 最近可验证提交时间：2026-09-03 03:39:59 UTC。

**核心功能**

- 通过论文之间的引用和被引用关系发现相关研究。
- 图形化浏览文献网络，并支持搜索、分页和文献数据处理。
- 包含 BibTeX 处理和 Zotero API 集成能力。

**架构**

- 单页 Web 前端，调用独立后端服务获取学术数据和图谱结果。
- 图谱可视化、搜索页面和客户端数据处理集中在前端仓库。
- 前后端并非同一仓库，不能只复制该仓库就获得完整产品。

**技术栈**

- Vue 3、TypeScript、Vite、Vue Router。
- Cytoscape、FlexSearch、Axios、Zotero API Client。
- Tailwind CSS、Sass、Cloudflare Wrangler。

**代码借鉴边界**

- 当前只参考学术 Web 搜索结果、详情、分页、请求状态和 Zotero 衔接的公开交互思路。
- 在本项目没有明确接受 AGPL-3.0 前，不复制 Inciteful Web 源代码。
- 引文图谱和对应后端不属于本项目首版，不采用。

**主要缺点**

- 引文图谱是核心功能，但不属于本项目已确认首版。
- 完整后端不在该仓库，架构和数据来源无法仅通过前端完整复现。
- AGPL-3.0 不适合在未确定开源策略前直接复制代码。
- README 对整体部署和数据源说明较少，接手成本高于表面所见。

## 与本项目的对应关系

| 本项目能力 | 最值得参考的项目 | 可参考内容 | 不应照搬的内容 |
|---|---|---|---|
| 多数据源统一检索 | JabRef、CoLRev | 独立连接器、统一记录、来源错误隔离 | 受限数据库连接器和未经重新核验的抓取方式 |
| OpenAlex 数据接入 | OpenAlex Guts | 字段含义、实体关系、规范化思路 | OpenAlex 自身的大型数据计算基础设施 |
| 跨来源去重 | JabRef、CoLRev | DOI 优先、标题/作者保守匹配、人工可追溯 | 激进模糊匹配导致误合并 |
| 合法开放 PDF 发现 | Unpaywall、OpenAlex Guts | 开放状态、最佳开放位置、来源地址分离 | 自建大规模全文采集和服务器 PDF 存储 |
| 个人文献库 | Zotero、Paperlib、JabRef | 标签、层级分组、笔记、状态、引用导出 | 附件云盘、团队协作、插件市场等超出首版的能力 |
| Web 搜索交互 | Inciteful Web、Head Start | 搜索状态、分页、结果详情、异步处理 | 引文图谱和知识地图 |
| BibTeX/RIS | JabRef、Zotero、Paperlib | 字段规范化、特殊字符和缺失字段处理 | 移植整套桌面引用系统 |

## 调研结论

1. 没有一个候选项目同时完全符合“中文公众 Web、OpenAlex/Crossref/arXiv 聚合、受限数据库官网跳转、匿名搜索、个人文献库”的全部要求。
2. 首版不适合直接 fork Zotero、JabRef 或 Paperlib；它们是桌面文献管理器，改造成轻量 Web 产品的成本高于重新实现已确认的有限功能。
3. 多来源连接器、统一记录和去重最值得参考 JabRef 与 CoLRev，但每个外部数据源仍必须按本项目自己的合规验证重新实现。
4. 开放获取判断最值得参考 Unpaywall 的数据模型，但首版应优先消费 OpenAlex 提供的开放获取位置，不自建大规模采集系统。
5. 产品界面可参考 Paperlib、Zotero 和 Inciteful 的信息密度与连续筛选体验，但必须继续以现有产品概念模板为准。
6. MIT 项目适合在保留许可证声明的前提下选择性参考或复用；GPL/AGPL 项目在开源策略未确认前只参考设计和行为，不直接复制实现代码。
7. 知识地图、引文网络、RSS、LLM 摘要、语义搜索、团队协作和插件市场均不属于当前已确认首版，不能因为候选项目具备这些功能而加入本产品。
