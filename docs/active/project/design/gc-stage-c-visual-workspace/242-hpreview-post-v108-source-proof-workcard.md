# V108 后继：次源来源证明定向对照

坐标：V3 / Stage C / H-PREVIEW。本文是离线工作包提案，不改变执行控制或授权。前序 [V108 收尾](242-hpreview-v108-execution-closeout.json) SHA-256 `2733c78981a702378b4482457ebc0384be3a3c005e19d62cee40fd903a24f4f5`。V108 已消费，旧根已清理，不重放或读取。Order 5 完整视图以及图谱和布局有真实证据；order 6 已创建任务，但合成前在 `pending_proof / pending_proof_observation_absent` 失败。

## 已定位的判定差异

只读核对了 V108 执行冻结的 `acquisition/downloaders/yt_dlp.py`。以下是生产代码及既有用例定义的对照，本轮未执行用例，也不能倒推 V108 的实际分支。

| 输入边界 | V108 冻结行为 | 首轮判别用例 |
| --- | --- | --- |
| 直取观测：未分类异常 | `observation_absent`；v6 中末阶段为视频／音频／序列化等实际阶段，可与 remux 区分 | `source_observation_causal.node-test.mjs` 的 `os/value/attribute/unknown/timeline` |
| 直取观测：已分类预算异常 | 时间／空间耗尽为 `budget_exhausted`；已标记非法状态为 `invalid` | 同套件 `time/size/invalid` |
| remux：已知 Merger 完成但描述符为空 | `transform_unproved`；不能用它解释 V108 的同一拒绝码 | `test_the_pending_proof_records_the_absent_transport_observation` |
| remux：有效且绑定本次调用的失败封套 | `transport_read` 的 `failure_envelope` 已持有内部原因；父侧抛无标签 `ValueError`，使已知时间／空间／非法预算原因仍报 `observation_absent` | 同套件 `wrapper_time/wrapper_size/wrapper_invalid`；`wrapper` 是无标签真实否定对照，不应推断具体原因 |
| remux：严格 JSON 返回 `null` 等非对象 | 已识别为 `invalid_envelope`，但 `set(transport)` 可先抛 `TypeError`，跳过赋予 `invalid` | 在已有 `source_observation_causal.py` 加 `null` 对照，实际走生产父判定，不复用只验证 observer 的 stub 结论 |

`secondary_qualification.mjs` 已保留通过 run/order/task 检验的 v6 安全观测；`preview_closeout.mjs` 和 bounded operator 的公开 v2 投影只发布首阶段、结果、拒绝码。公开 `qualificationEvidence:valid` 说明证据结构有效，不说明资格通过。与 V103/V104 对比可确立次源反复阻塞，不能推断它们属于同一底层异常。

## 一次性离线范围

1. 未获实施门之前仅审阅。本包建议准许一次集中断网对照，不启动浏览器、真实 Runtime 服务、Cookie/密钥读取、Provider、下载或用户媒体，既不使用旧输入也不消耗真实额度。使用既有隔离环境和夹具；不得移除测试守卫、改变源码摘要的验证逻辑或安装依赖。
2. 首先在原生产代码运行既有 `scripts/stage_b_b5_3/test/source_observation_causal.node-test.mjs`，加一次现有直取预算和空描述符定向对照。有效正控使用既有 `test_spc_the_bounded_observation_of_the_genuine_native_dash_positive_is_exact`，仅在随包审查的现有隔离守卫内使用合成媒体；资格不足时该正控标未执行，不假定绿色。补 `null`、错误绑定与有效对照只改现有 `scripts/stage_b_b5_3/test/_fixtures/source_observation_causal.py` 和该 Node 测试。
3. 若对照确认上表行为，生产写入仅 `services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py`：使用已核验的 `wrapperFailure.causeClass` 保留现有预算／非法码，非成功且非有效失败封套走现有 `invalid` 分支；无标签保持 `absent`。不降低来源证明、发布或映射要求，不改变成功数据、请求预算及公共 schema，错绑定不得获得新归因或资格。先证明修前拒例使新断言失败，再证明修后绿；核对拒绝仍不写映射、不触发有效回调、所有暂存都清理。不要把重标拒绝等同于恢复可处理视频。
4. 只有现有分阶段观测仍不足以选择下一步时，再设计对外最小闭集投影；不在本包预先批准公开 schema 改动。优先复用 `lastObservationPhase`、闭集 `payloadClass` 和已核验的原因分类；不投影原始字段、任务 ID、路径、字节内容或内部传输载荷。A/B 已独立做只读排查；若实施，由不参与改动者复核一次最终差异。

## 是否进下一次真实验收

- **只复现分类缺失：** 收尾标 `diagnostic-only`，不申请双视频运行。由 Codex 用同一对照报告提出一个能区分分支的下一步，优先离线；若仍缺真实输入证据，再提出成本更低、边界明确的单项决策，不购买一趟完整预览做诊断。
- **复现并修复一条真实可用输入被误拒的机制：** 才准备一个后继候选。保留同一来源顺序与预算，合并申请一次，生产静态正负对照后才允许新本地资格及同次顺序双视频。已审查 strict 字节和接收方不变则不重复探针。不把 V108 部分结果拼作新交付。完整交付依次为同次中文 HTML、C0–C4、截图、对账、退出与清理；之后仍有人工反馈和正式 Stage C / V3 验收。
