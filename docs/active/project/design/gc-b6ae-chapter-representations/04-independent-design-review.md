# GC-B6AE 独立设计审查与同批闭环

日期：2026-11-04。结论：**D0 有界设计审查闭环，进入 D1 合同/安全裁决**。
不是 implementation-ready，不授权 ClaudeCode 实现，不是 B6/Stage B/V3 PASS。

## 独立性

三名参与设计的隔离 Agent 分别作媒体生命周期/安全、发布一致性、PTS/验收源码调查。
另一名没有参与设计的隔离 Codex Agent（Kuhn）只读检查 00..03 和生产 owner，
一次提出全部已发现问题。主会话修改文档，同一审查者复查这些修改。
审查者未编辑文件、未执行测试、未读取私有媒体或 Cookie、未发起产品外部动作。
参与图纸设计的 Agent 不作为独立批准者。

## 初次发现及处置

| 编号 | 严重度与发现 | 同批处置 | 复查结论 |
| --- | --- | --- | --- |
| M1 | Major：文档规定 order 从1开始，但生产 derivative chapter 从0开始 | 01 明确 chapter.order=0-based，registry.order=1-based，原值无改写 | 概念设计关闭 |
| M2 | Major：已删除原视频的 local prepared PNG 无法证明全窗口最近帧 | 首版新操作明确拒绝 local；旧 v1与早删不变，后续需独立 retained-frame 规则/证明 | 通过范围限制关闭，不宣称 local 新能力实现 |
| M3 | Major：UI 有 POST，而真实 runner 仍直接 synthesize/扫描旧文件目录 | 指定 authenticated immutable derivative GET、单次 display POST、125秒轮询/取消、真实计数、再只读 capture；P5列 runner/ledger | 概念设计关闭 |
| M4 | Major：timelineMapping 只有声明，没有正向生成者与足够事实 | 定义 acquisition/timeline_provenance owner、完整part identity/affine-remux、sample序列、audio映射、exact receipt；播放器映射合同待D1批准 | 作为规格关闭，不是能力已证明 |
| M5 | Major：immutable generation 累积没有持久配额/退役政策 | 新storage owner，tool-root 1GiB/task256MiB、预留与orphan/retired实占、30秒reader、删除后减账、507保留旧head | 概念设计关闭 |
| m1 | Minor：P1要求尚未实现的P2..P5全链路，形成循环前置 | P1仅decoder/mapping/isolation可行性；I1必须实际产品API/store/runner/capture组合 | 关闭 |

复查意见的限定含义：上述六条已关闭，没有这些发现中的剩余阻塞；可以结束本次
有界 D0 纠偏审查并进入 D1。没有声称所有未来实现风险均已排除，也没有代签合同批准。
首次审查为 No-Go 的事实保留，不把五项 Major 擦成“从未发现问题”。

## 仍然未批准、未证明

1. 实际 JSON Schema、版本号、semanticProjection 精确形状、操作/UI状态与错误码合同。
2. B6 后继 bundle/seek/binding/capture 与 rubric/prompt 的实际规范字节和冻结摘要。
3. 完整 part movie-time 适配器政策、采集时 remux/audio mapping、无新增 raw 留存的安全裁决。
4. 本地及持久容量、跨进程撤销/恢复、worker 隔离政策；预算仍未性能实测。
5. PyAV/运行库身份和真实 PTS/像素能力；P1 才验证，不用环境中安装了包当证明。
6. I1 实现验收、fresh 六源、独立 host review、B7 与后续 Stage，全部未执行。

详见 [05-contract-freeze-checklist.md](05-contract-freeze-checklist.md)。上述工作由 Codex
负责下一门，不让 ClaudeCode 自行决定。持续授权有效，但不抵消合同/安全变更硬停。

## 图纸与证据

最终图纸仅为 [v3 设计 HTML](diagrams/gc-b6ae-option-b.v3.html)，
对应 JSON 与 receipt 同目录。旧无版本/v2 是被取代的本轮草稿，不是执行权威。
Archify deliver exit 0，9/9 artifact checks、0 errors、0 warnings；未启动浏览器，
未做 viewport、交互或人工视觉验收，不把确定性 artifact checks 写成视觉已通过。

本轮无生产代码变更，无新 child、Cookie、Chrome、媒体任务、Provider、下载、盲评或 sentinel。
没有重跑 Runtime/Stage B 全量；14 个上轮锁定源文件重算无漂移，门禁校验另记 evidence。
SHA-256 manifest 是完整性清单，不称数字签名。
