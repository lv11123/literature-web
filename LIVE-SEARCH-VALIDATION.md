# 真实低频搜索验证

- 验证时间（UTC）：2026-09-12T18:43:39.530Z
- 关键词：large language model
- 近五年范围：2022-2026
- 结果：失败
- 实际 API 请求次数：OpenAlex 1 次；Crossref 1 次；arXiv 1 次。
- 渐进返回事件数：4
- 来源最终状态：OpenAlex=success；Crossref=success；arXiv=error
- 最终结果数：20
- 检测到的跨来源合并组：0
- 开放 PDF 结果数：16
- arXiv 开放 PDF 结果数：0
- Crossref 未确认开放却带 PDF 的记录数：0
- 响应分页：第 1 页，每页 20 条。
- 第二页分页参数验证：OpenAlex page=2；Crossref offset=20；arXiv start=20
- 官网入口验证：cnki、wanfang、springer、ieee-xplore
- 失败原因：expected [ 'success', 'success', 'error' ] to deeply equal [ 'success', 'success', 'success' ]
- 访问边界：每个官方 API 最多请求一次；未下载、保存或代理 PDF，未记录 API Key、请求 URL、响应原文或邮箱。
- 说明：官网入口只验证官方主机和关键词编码，不访问付费数据库结果页。
