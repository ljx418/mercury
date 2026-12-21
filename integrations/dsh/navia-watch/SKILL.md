---
name: navia-watch
description: 离线读取 Navia 演示片段的简报与证据引用（stdio MCP，无网络、无图片、无本地路径）。仅支持 sourceId demo:navia:p1、revision 1、evidenceId e1。
---

# navia-watch

只在用户明确提出 Navia 演示时使用。先调用 `mcp__navia__video_brief`，以「模拟简报」开头，用一句话说明看点，标注片内时间及引用编号。追问依据时仅对上次返回的引用调用 `mcp__navia__evidence_lookup`。没有截图就用文字，不得声称已观看真实视频。真实链接、其他分集或修订一律答「尚无可读结果」。工具未挂载时说明需要启用 Navia 启动配置，不执行命令、不自行读取文件。

## 服务元数据

- 传输：stdio，JSON lines（每行一个 JSON-RPC 2.0 帧），无第三方依赖
- 支持方法：`initialize`、`tools/list`、`tools/call`（通知不返回帧）
- 数据来源：同目录 `demo.json`（离线样例，无真实视频、无图片、无私有数据）

## 工具

| 工具 | 参数 | 返回 |
| --- | --- | --- |
| `video_brief` | `sourceId`、`revision` | 中文摘要、要点、分段 |
| `evidence_lookup` | `sourceId`、`revision`、`evidenceId` | 证据引用原文与所在分段 |

## 支持范围（严格受限）

- `sourceId` 只能是 `demo:navia:p1`
- `revision` 只能是 `1`
- `evidenceId` 只能是 `e1`
- 不接受任何额外参数：不联网、不读本地路径、不返回图片

超出范围时服务会明确拒绝：

- 其他来源 → `unsupported_source`
- 其他修订版本 → `stale_revision`
- 其他证据编号 → `unknown_evidence`
- 多余参数、缺参、类型错误、未知工具 → JSON-RPC `-32602`

## 示例问题

1. 这段演示片段讲了什么？请给出摘要。
2. 这段视频的三个要点分别是什么？
3. 「回到原文位置」出现在片段的哪个时间段？
4. 证据 e1 的原文是什么？
5. 演示片段的总时长是多少？
6. 侧栏打开方式在第几秒到第几秒？

## 不支持的问题

- 换其他视频或来源（只有 `demo:navia:p1`）
- 使用旧版本或新版本修订（只有 `revision 1`）
- 查找 e1 之外的证据
- 生成或读取图片、访问网络或本地文件
