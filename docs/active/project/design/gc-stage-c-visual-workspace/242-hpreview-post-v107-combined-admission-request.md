# V107 后继：离线纠偏与条件执行合并申请

状态：待登记，未授权实施或启动。坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。
前序：[V107 收尾](242-hpreview-v107-execution-closeout.json)，SHA-256 `270bc478a26b8030ca459a503659a28a59fc50779518d8e7f89809a1201caafc`；原计划 `30973eba2105ee2b806cd18f1efb7d50321d5c18cfc4befabbbd83fba10e682e` 已消费。原始收据、扣账和根不重放、不改写。历史拒绝详见[归因](242-hpreview-post-v107-ordering-and-successor.md)。

## 离线范围及验收

| 工作 | 唯一写入范围（相对仓库根） | 定向验收 |
| --- | --- | --- |
| A：来源拒绝 | `scripts/stage_b_b5_3/run_one_bvid.mjs`、`scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs`、`scripts/stage_b_b5_3/lib/preview_closeout.mjs`、`scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs` | 从 runner 实际选取的 authority 行保留 `cancelled` / `failed` / `unknown`，与同任务 acquisition GET 分栏；保留 v1 原样可读，若增字段，只版本化内部嵌套观察。正确行 + GET 不可用仍保留行事实；HTTP 200 不替代行事实；拒绝错运行、错来源、错绑定、正向状态伪装及畸形字段。不能把已有 GET 身份校验宣称为新的 authority epoch 或来源资格。 |
| B：监控与退出分离 | `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs`、`scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs` | 复用生产无批次 scratch 组合及 `candidate_flow` 的 `sequencerExit`。先证明当前逻辑已拒绝 `scratchRemoved:true` 加 `terminalUnconfirmed:true`，不为这个已安全分支重写。再对照实际同一子进程退出在监控采样之后到达、缺匹配 closure、明确替换、暂不可读且未退出。以真实直接子程退出及匹配 phase closure 为清理必要条件；明确漂移禁止自动删除和发信号，不能用后来退出的事实抹掉监控拒绝。保持原截止、预检归属、根身份及 readiness 条件。 |
| C：后继准入接线 | B 的 `bounded_human_preview_operation.mjs`、`scripts/stage_b_b5_3/lib/preview_v79_successor.mjs`、`scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs`、`scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` | Codex 整合后以 `ordinal=44` 绑定 V107 已消费的双视频和原清理补证；不得要求把 V107 原运行的退出/根清理改成绿色。沿用原生产静态入口，将最终计划中不依赖本地资格的检查放到首次浏览器扣账之前。正控准入；带测试 pin、改生产字节、缺独立审查、错身份或缺清理证明各自拒绝。正式双视频仍须本次实际退出和清理收据。 |

控制登记只涉及 `docs/active/project/design/v3-execution-control.json`、`docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json` 及该包 `PAYLOAD_MANIFEST.sha256`，以及本包必要的计划、审批、复核、冻结和终态材料。Runtime、浏览器桥接入口、`candidate_flow.mjs`、公开产品合同、图谱提示词、请求上限与验收阈值不变。C 与 B 的共用文件由 Codex 单写，A 可独立委派。只在定向对照证明需要变更时动源；非贡献者复核合并后的实际字节，而不是以本申请代替结束审查。开发验证只跑受影响的既有套件和控制校验；测试只进入审查清单，不进入执行快照。

B 的迟到退出只用于证明清理，不恢复预览就绪：必须有先前核实的直接子进程身份、可证的进程消失或同身份 zombie、同一子进程在原界限内确实退出、受绑定的 phase closure 可验证。`/proc/stat` 有效且起始 tick 冲突应锁存为漂移，即使之后 `cmdline` 读不到或原子进程退出，也不得授权发信号、删除或移交。单独覆盖不可读、格式异常和未绑定时现有启动行为；不能把 `null` 统一解释成退出窗口，不能把父进程退出充作 runner 退出。

并行只读复核已完成：A 核对 runner 的状态来源、旧收据兼容和最小写入面；B 核对无批次组合的现行删除保护、迟到退出所需证据，以及后继接线不涉及通用浏览器桥接入口。这是准入方案复核，不是实现复核或运行通过证明。

| 启动前引用 | 当前 SHA-256 |
| --- | --- |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | `24bf147e2e5fd6c0f01651c40454246a2dddbcc9c7db26e59fbc59e819541ceb` |
| `scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs` | `3e8513e8b96463f40da1fecbe8db7a8a612388ffa97730bee5733fe109e211ee` |
| `scripts/stage_b_b5_3/lib/preview_closeout.mjs` | `08ad43901932420403d3fcd4e324c92ff53292c4f306d8d6977923f08859c1bb` |
| `scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs` | `42c6e12f98971bfee69e38fe117e7a073a9a4852f41f821f7ac89fb60d9d0b72` |
| `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | `c3b59f6a8b05547c94350724292cfec7a521d113986f2d0032a7ae364bdf8dad` |
| `scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs` | `42a5f21bbbc529af02c390105a864add22f84f8137da435c965df84c8ae891b0` |
| `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs` | `cb6449783466a7cc0ca29fedf5f0d9405cdef2e1ba83abbc846cf3c3a467fe74` |
| `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` | `77f368a58b639118fd70976cb75ec0e8d0385782dc5e43f9512cd044a831ba44` |
| `scripts/verify_v3_execution_control.py` | `7e32b0813e95ca9962ec5dd29a200c2d5d306775b6446fab147d7198dbbfba0b` |
| `scripts/verify_v3_stage_packet.py` | `83c560e093b3c6cd67e4f7d882c918e4c0eb6a1c1df0151381831eb54549b6bb` |

## 同一次审批下的条件执行

离线步骤外部预算全部为零。只有以下条件同时具备，才启用新的执行窗口：用户已批准本包的条件执行；最终实际字节、静态生产准入正负对照和独立复核都通过；新身份、新根、有效时限、原预算和耐久扣账已绑定；两份控制验证通过。若缺失，不启动、不扣账。strict 请求及接收方保持原字节且资格仍有效时复用 V107 合成资格，额外 strict 探针预算为零；不匹配就停，不临时扩大授权。

最多一次全新断网同构建自有静音 Chromium 资格，不接触 Cookie、真实网页或 Provider；实际退出与自有清理通过后，最多一次顺序双视频真实运行。只读取一次用户授权的 Cookie 来源，不复用旧暂存凭据；保持原锁定 Provider。order 5 完整视图含一次图谱通过后才启动 order 6 核心视图。每源最多八次请求，合计最多十六次，order 5 的唯一图谱计入八次，order 6 图谱零；公开元数据请求最多两次；零重试、替换、reserve 或并发。单会话上限三十分钟，新的最后准入、会话停止、父清理和资源删除时刻随本次运行单独绑定，其余效果不超 V107 锁定预算。置前或出现可见窗口前告知，只操作自有窗口，无需人工现场确认。

终点为同次中文 HTML、C0–C4、脱敏截图、请求对账和清理证明，供异步人工审阅。失败只交付该次首拒和确定事实，不拼接历史材料；H-PREVIEW 不代替 Stage C 正式出门或 V3 完成。
