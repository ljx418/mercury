# H-PREVIEW V76 终态与续接

坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。运行
`gc-b6b-20261207T152810Z`；真实候选序号 13，共享启动序号 18，授权已消费。

| 环节 | 同次实测结果 |
| --- | --- |
| V74 取消纠偏 | 离线复现同源分 P 导航及不变值的 Cookie 续期误取消，已定向修正；V74 实际发起事件仍未知 |
| 浏览器和密封准入 | 修正后的本地资格检查退出 0；V76 密封预检、浏览器身份及实际启动通过 |
| Order 5 来源、发布与显示 | 来源资格、产物绑定、显示采集通过；不能据此声明证据回跳或完整视图通过 |
| Order 5 图谱及布局 | 图谱终态 `failed / CONCEPT_GRAPH_INVALID`，图谱清理 `complete`；具体校验谓词未知，布局未完成 |
| Order 6 | 按前置门未启动 |
| C0–C4、桌面交付与人工验收 | 未完成；无同次可审阅的完整 HTML 或截图，不搬用旧材料 |

公开终态同时记录 `HPREVIEW_OPERATION_BROWSER_PROC_ENTRY_MISSING`；
独立停止收据记录监督器向经验证的 runner 发送 SIGTERM，未发送 SIGKILL。
这是监督器观察，不能代替图谱失败原因。账本记录 Provider 调用 3 次，合成
收据计数为 2；端到端合计仍未知。浏览器 scratch、确切自有根已删除，
控制器观测退出 1，Runtime 端口不再监听。执行控制与 Stage Packet 恢复零外部预算。

- [公开终态](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T152810Z/preview-terminal.json)
- [监督器停止观察](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T152810Z/runner-stop-observation.json)
- [控制器退出](../../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261207T152810Z/controller-exit.json)

后续先离线对照图谱校验与失败诊断投影，再独立对照应用正常关闭和浏览器
意外丢失的监督分支；不猜测 V76 的校验子因，不读已释放的私有目录，不重跑 V76。
不放宽图谱门、预算或关闭规则，不宣布 H-PREVIEW、正式 Stage C 或 V3 通过。

## 下一批离线工作包

两条路径分别由独立审查者核对。共同准出是用定向回归证明拒绝原因
不再丢失，而不是用另一次视频代替归因。

| 路径 | 已证实的缺口 | 变更边界和验收 |
| --- | --- | --- |
| 图谱拒绝留证 | 生产 closeout 定向夹具中，只把机器 disposition 从 `complete` 改为 `failed`，合格来源和绑定产物仍为真，但原本有效的图谱诊断变为 null。另一个源码缺口是清理轮询首次发现最终失败时没有走正常观察的诊断采集。两者不等于 V76 有效诊断已存在。 | `lib/human_preview.mjs` 正常轮询与清理轮询共用拒绝观察；`lib/preview_closeout.mjs` 仅在独立来源、产物、同次图谱授权和 operation 身份全匹配时保留负向诊断。涵盖失败机器行、清理首次失败、缺失或外来绑定。不把诊断当成功或改变图谱 schema。 |
| 浏览器收尾 | 浏览器进程消失而 runner 仍在正常清理的窗口内，重观察可能无法消除首个缺失。V76 不证明缺失发生于预期关闭。 | `run_one_bvid.mjs` 在关闭已验证的自有浏览器前发出绑定 runner 身份的关闭事实；`bounded_human_preview_operation.mjs` 仅在同 runner、已验证浏览器、真实关闭事实齐备时允许短暂等待自然退出。无关闭事实、身份变化、磁盘不足或硬截止仍按现有规则停止。 |

定向回归：`preview_closeout.node-test.mjs`、`human_preview.node-test.mjs`、
`bounded_human_preview_operation.node-test.mjs` 的相关场景。不变契约和构建
按摘要复用。当前 closeout 基线 55/55，失败行对照 1/1（证明旧行为丢诊断），
执行控制和 Stage Packet 验证通过。离线纠偏实现与其独立复核尚未完成。
