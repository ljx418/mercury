# H-PREVIEW：只读封存扩展 fixture 纠偏与后继准入

状态：离线设计，不激活实现或执行权限。坐标：V3 / V3-5.10 / Stage C / H-PREVIEW / order 6 本地组合资格。目标仍是同次双视频异步人工审阅，不把本工作包当作验收。

## 为什么只修这一处

[单次终态](242-hpreview-post-v108-order6-local-qualification-result.json)记录扣账、退出 1、`prerequisites` 拒绝及未清理目录。独立只读检查确认实际 fixture manifest 为 `0555`、未改写，且没有浏览器启动包装器或 profile。同一生产构建器的无浏览器对照为 `0555 → EACCES`、可写源 → 正常提升既有权限；原运行未保留具体异常。没有证据要求改网络隔离、Runtime、Provider 或产品许可。

## A. 最小离线实现范围（待登记）

- `scripts/stage_b_b5_3/lib/extension_fixture.mjs`：保留唯一权限转换所有者和返回合同。在新建自有 fixture 根中，用独占创建的同目录普通临时文件写出完整 manifest，再原子替换副本；失败只清理该调用新建的 fixture，不触碰封存源、不追随清理目标的链接。封存源保持只读，现有合法 fixture 的权限与摘要含义不变。`cookies` 只从源的可选权限提升或保留源已有的必需权限；两处都未声明则拒绝，不凭空授予。
- `scripts/stage_b_b5_3/test/order6_transport_diagnostic.node-test.mjs`：由实际构建器验证 `0555` 与原可写输入产出相同 manifest；核对源字节/模式未变及非 manifest 文件未改。非法 JSON、必需与可选权限中均无 `cookies` 各自验证拒绝和自有副本回收，保护相邻兄弟目录。测试不启动浏览器、Runtime 或外网。
- 单文件单写者。Codex 集成；非贡献者复核最终两个文件以及原子替换与清理边界。只跑一个受影响离线组合，不补跑全量、Provider、图谱或已通过底层探针。

## B. 本地组合资格后继（单独绑定执行）

1. A 通过后，在新批准的候选中，把最终封存形态下的实际 fixture 构建和完整校验放在扣账前。启动端必须复用同一个已验证的自有 fixture，并复验根身份和内容摘要；拒绝换根、替换字节或扣账后重建。此阶段涉及 `order6_local_qualification.py`、`order6_transport_diagnostic.mjs`、定向测试及两份控制，区别于 A 的产品无影响修复。
2. 现有 Python 入口和执行控制校验器绑定已消费运行的固定路径。后继只接受被两份控制与独立审查明确绑定的精确新计划和全新扣账位置，不加任意路径参数或测试旁路。B 范围含 `scripts/verify_v3_execution_control.py`、对应 Stage Packet 校验和定向拒绝用例：旧 plan/debit 不得授权启动，新 debit 不得回填到旧链路。旧 debit、计划、审查与终态保留且不重放。保留旧目录的未闭合历史，另凭精确归属和清理依据处置，不占用下一次启动预算、不追记为原运行按期清理。
3. 绑定最终源码、工具、构建与唯一一次新本地启动后，按原 [组合资格条件](242-hpreview-post-v108-order6-local-qualification-workcard.md)执行。扣账前失败零启动；启动后无重试。必须同次证明真实浏览器及 worker 隔离、同一 Runtime 正式租约握手、效果计数、退出与自有根清理；任何缺项不报通过。

## C. 回到用户主路径

本地资格通过后，只在真实取证能区分来源/选流、传输、直取观测和 remux 且能改变修复决定时，安排独立有效准入的一次 order 6（零 Provider、零图谱）。然后按有效双视频准入运行 order 5 完整视图（图谱计入八次上限）→ order 6 核心视图，交付同次中文 HTML、C0–C4、脱敏截图、对账和实际清理证明。首源不通过不启动次源；历史或合成截图不补缺项，不代签 Stage 出门。

## 推荐决策：A/B 一起批准，但只在条件满足后启动

一次决定可覆盖 A/B 的离线实现、所列定向验证与独立复核，以及通过后一次全新隔离、静音、headless Linux Chromium 本地资格。审批不代替最终构建校验；未达到准入条件或没有明确批准本地资格时，启动为零。批准范围不含真实网站、用户 Cookie、真实媒体、Provider、图谱、上传、发布、替换或重试，也不含 C 的真实运行。

精确写入范围：A 两文件；B 的 `scripts/stage_b_b5_3/order6_local_qualification.py`、`scripts/stage_b_b5_3/order6_transport_diagnostic.mjs`、A 已列的定向 Node 测试；`scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py`、`scripts/test_verify_v3_execution_control.py`；`v3-execution-control.json`、当前 Stage Packet 的 `stage-control.json` 和 `PAYLOAD_MANIFEST.sha256`、`v3-next-goal.md`、本工作包新建的登记／计划／复核／扣账／收尾记录。若现有校验器无须改动，保留原字节。旧历史文件和产品源码不在范围内。

分工：一位写者负责 fixture 构建器和定向 Node 用例；一位写者负责 Python/Node 入口接线；一位写者负责执行控制、校验器和 Packet。不得在同一文件重叠写入。Codex 集成、唯一执行和收口，独立非贡献者在最终字节上复核。A 的纠偏、B 的定向验证及最终冻结是内部交接，不另向用户申请。唯一一次启动若失败，不重启，不推进真实取证；按首败边界留下可归因收据。
