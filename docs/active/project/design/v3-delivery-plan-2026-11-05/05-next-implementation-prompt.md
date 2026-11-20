# ClaudeCode 历史 I1 收口模板（非当前操作入口）

下文是历史 GC-B6AE 集中收口模板，不再表示当前 gate，也不得重新派发旧任务。
当前唯一可执行提示词从 execution-control.nextClaudeCodeGate.entrypoint 取得；
P1/P2 包已完成，当前 source-readiness 实现交回并保持写入关闭；不得重发旧包。
当前静态交接见 `../gc-b6b-source-readiness-final-static-2026-11-11.md`。
近程调度读取 `07-stage-c-fast-path.md`。后继包只实例化实际增量，不复制历史。
文档路径本身不授权写产品；原 CLI 活跃时不得重复派发，即使此模板仍可复制。

```text
你在 Navia 主工作树，负责 GC-B6AE 一个集中离线补齐批次，不负责独立审计。
先读 AGENTS.md、docs/active/project/design/v3-execution-control.json、当前
stage packet、docs/active/project/design/v3-delivery-plan-2026-11-05/
00-master-plan.md 与 01-batch-cards.md，以及冻结 GC-B6AE D1 packet。

运行文档门：
python3 scripts/verify_gc_b6ae_contracts.py
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
python3 scripts/verify_v3_delivery_plan.py

硬前置：机器 gate 必须明确 owner=ClaudeCode、implementationAllowed=true，
并绑定当前 correction packet 的精确 issue/case/file manifest；不存在该 manifest，
或者 gate 仍是 I1/plan-only，立即报告 IMPLEMENTATION NOT AUTHORIZED，零产品动作。
不要要求用户手工复制日志；Codex 直接读取本窗口。

合法启动后：记录 dirty baseline，不回退他人修改。按 correction packet 先核对
P1 能力，再连续完成 F1 存储/撤销、F2 时间/预算、F3 真播放器、F4 v2 全链；
已有有效能力不重写。独立问题表和 T01..T28 是义务分母，不能自行删除或宣布
某项等价；等价必须实际覆盖同一生产 owner 的可观察行为。
F1/F2 可在不重叠文件内并行，app.py/runtimeClient/runner 单人合并。

本地合成媒体和真实本地播放器只在 packet 已明确允许的范围执行。
不读 Cookie/历史私有源，不调用 Provider/公网，不启动用户 Chrome，不消费
候选授权，不运行 prepare_candidate/sequencer/run_one_bvid 候选路径。
不修改冻结阈值、原语义 bytes、旧 schema/protocol、历史证据或评审分数。

每个修改先跑该包显式定向测试。稳定后串行一次：Runtime 全量（若生产 Python
有改动）、Stage B 官方离线套件、扩展 typecheck/build 与受影响 tests；共享 UI
改动补扩展全量。保留每次退出码和失败，不能用单独补跑冒充全量 exit 0。
不要并行争抢重资源，不在普通单测失败时逐文件停回用户。

交付：实际文件哈希/合同 delta、T01..28→生产 owner→正负 case→结果、
实际命令 exit、隔离/清理/扫描、未完成项、最后生成的 manifest。
只清理本批拥有资源，不前缀扫删，不 commit/push/reset/clean/revert。

完成后停回独立 I1，不自动进入候选或 B7/C。若缺 T22、T24 或其他冻结义务，
必须报告具体未完成项，不能使用 OFFLINE IMPLEMENTED 完成标题遮蔽它们。
最终报告包含整个 V3 大纲及子阶段状态、精确坐标、本批进展、最后通过门、
当前阻塞、下一 owner/权限和下一人工门之前剩余包，附证据路径。
```
