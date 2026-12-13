# V107 后继：分离 Stage A 拒绝与 runner 退出观测

坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。本文是离线归因和后继工作包，不是运行准入。

## 已证实的先后关系

1. `gc-b6b-20261211T075930Z` 的生产预检通过。order 5 启动自有浏览器和 Runtime，焦点动作记账一次。公开账本 `mediaTask=0`，但这个计数本身只表示没有记录经过 runner 校验的 201 创建结果，不能单独用来证明没有发出 POST。
2. 同次公开终态携带 `negativeAuthorityAcquisition`。锁定版 `preview_closeout.mjs::projectNegativeAuthorityAcquisition` 只从同次 order 5、无媒体任务 ID、`blocked`、`B6_STAGE_A_AUTHORITY_BLOCKED` 且阶段为 `authority-blocked` 的正式来源收据提取此项。runner 此分支在 `/v1/media/outline-tasks` POST 前抛出。因此可确认 **Stage A 拒绝先阻止创建请求**，而不是从空账本猜测。匹配身份的 `2xx` 是已阻塞 authority 对应的 acquisition 查询，非创建响应；公开 `unknown` 不区分 Runtime 的原始状态。其中 `cancelled` 与 `degraded` 等产品状态不在原观察词表，不可倒推真实值或触发者。
3. 同次 `runner-stop-observation.json` 记录资源监控以 `runner_identity_unknown` 收尾；该快照未观察到退出，也没有发送 TERM/KILL。`superviseRunnerResources` 在该分支冻结当时的事实，不会因后续 `ChildProcess.exit` 改写。独立复核确认：V107 生产挂载模式没有批次 scratch，`candidate_flow.mjs::closeBatchOnce` 即使未确认退出也会因无批次可删返回 `ok:true, removed:true`。所以 `ownedBrowserScratchRemoved:true` 既不能证明另一观察者收到了直接子进程退出，也不能据此确定告警相对于 Stage A 拒绝的先后。公开报告缺当时 `/proc` 读取结果及 runner 的直接退出事实；不能断言是自然退出窗口、身份变化或观测访问失败，也不能断言监控导致了产品拒绝。
4. `HPREVIEW_OPERATION_CLEANUP_FAILED` 是外层未能证明根可删除后的终态优先码，不是 Stage A 的产品拒绝。外层 controller 后续观察到的是 operator exit 1；随后有独立的精确清理证明。不得把后置清理补写成原运行的监控或产品成功。

生产端候选入口已收窄：`acquisition/coordinator.py::_fail_acquisition` 和 `cancel` 分别能写 `failed` 和 `cancelled`，已中断 authority 的回收分支也能写这两个值；`task_store.py::mark_source_authority` 并不是原因的唯一来源。A 线先保留 runner 已读取的 authority 行状态，以及 acquisition 查询自身的闭集状态，分别呈现，不把任一路的 `cancelled` 推断成特定的标签页、用户或 worker 触发。

证据：[已关闭运行](242-hpreview-v107-execution-closeout.json)、[公开终态](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261211T075930Z/preview-terminal.json)、[监控停止收据](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261211T075930Z/runner-stop-observation.json)。只读审查和交叉复核已做；未跑合成进程或真实操作。

## 后继工作包：两条离线验证线，一次合并

| 线 | 首轮范围 | 必须可区分的结果 |
| --- | --- | --- |
| A：产品来源拒绝 | Codex 委派只读追踪 Runtime authority 的 `cancelled` / `failed` 写入方；需要补证时限定 `lib/stage_a_diagnostics.mjs`、`lib/preview_closeout.mjs` 及既有 `test/preview_closeout.node-test.mjs`，必要的 runner 透传须列入同一包 | 区分明确取消、明确失败、原值未获证；保留已匹配但未绑定媒体任务的结论；错来源、错代次和无依据状态仍拒绝。先检查是否已有可复用闭集事件；不能证明产品缺陷就不改产品判定或重试策略。 |
| B：进程收尾 | `bounded_human_preview_operation.mjs` 及其既有定向测试；直接复用 `candidate_flow.mjs` 已有退出事实 | 覆盖生产无批次组合：同一自有子进程迟到退出且 phase closure 有/无；替换进程即便原子进程稍后退出；身份不可读且无退出；`scratchRemoved:true` 与 `terminalUnconfirmed:true` 同时出现。只在复现后修正事实合并，并单独保留原监控拒绝。根处置须有同一子进程真实退出及匹配 phase closure，仍保留预检归属、根身份和原截止；真实漂移仍禁发信号和自动删除。不新增 harness 层。 |

两线可用不同写入者，若 runner 透传与另一线重叠由 Codex 集成；由未参与实现者复核。先跑定向进程替身及已有投影正负例，不重跑未受影响的全量预检/套件。用最终候选的字节验证生产静态准入；封存生产输入但不把测试加入执行快照。strict 请求及接收方未变且证据仍有效时，复用已获证的 V107 合成资格，不额外发 POST。两条线没有形成可验证的区别前，不安排原样双视频返工。

离线实施建议按表中五个明确文件登记，`scripts/stage_b_b5_3/run_one_bvid.mjs` 作为同一包内唯一可选的第六个写入文件，仅供既有结构化收据透传；`lib/candidate_flow.mjs` 和 Runtime 源码只读。当前 `offline_design_required` 不启用源文件修改或合成进程测试，本批停留在只读生产链复核和计划更新。新的真实执行仍须有未消费的实际准入，此文不替代它。

## 人工预览交付

当前两份控制仍为离线设计；V107 本地和双视频均已消费，不能重放。合并复核之后，使用一次新范围统一绑定新候选：断网同构建自有 Chromium 资格、真实退出和清理通过后，依次验收 order 5 完整视图（图谱 1 次，计入每源八次上限）和 order 6 核心视图（图谱 0，仍最多八次）；不重试、不换源。保留同次中文 HTML、C0 双源隔离、C1 摘要与证据、C2 回跳、C3 布局重开、C4 窄窗键盘操作、脱敏截图、请求对账和清理证明。只操作自有窗口，显示或置前前告知，无需用户现场点击。交付材料供异步人工审阅，不代替 Stage C 出门签署或 V3 收尾。
