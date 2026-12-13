# Stage C 出门决策与验收证据映射

状态：离线准备，未选择新预算、未授权真实运行、未宣布通过。
本文件补齐当前连续交付计划，不创建新的开发阶段或重复普通授权门。

## 1. 当前两个不同阻塞

- 服务路径：W4 一次摘要 admission 失败，生产 Runtime 日志记录本运行的
  HTTP429；它是 run-level 信号，不是独立逐请求 HTTP 收据。付费停止。
  CLI额度恢复、绿色测试、新身份或导航修正均不能证明该服务已经恢复。
- 正式出门范围：当前 core 模式 graph0；Stage C C3 明确要求真实图谱证据闭合
  和布局保存/重开。核心反馈可以先交付，但不能用它代替正式 Stage C 出门。

两者不能混为“等待普通继续”。W3 原因未知和所有失败历史保持原样。

## 2. 现有权威与最小范围

| 权威/所有者 | 已确认的实际约束 |
| --- | --- |
| `v3-continuous-development-and-acceptance-plan.md` §6.2 | 正式 Stage C 前置 B7；C0-C4、四视口、键盘/ARIA、真实帧/seek、旧任务兼容、清理和独立审查 |
| `v3-preview-acceptance.spec.md` | Stage C 编码/核心反馈不以正式B7为隐藏前置；不改正式B7状态 |
| `lib/human_preview.mjs::runHumanPreview` | core graph0，full graph1；additionalSource 只允许 core，不能把双视频 core 直接解释成双图谱 full |
| [scoped-v4 freeze](../../contracts/gc-c3-concept-graph-scoped-v4/freeze.json)，目录 `docs/active/project/contracts/gc-c3-concept-graph-scoped-v4/` | approved 的离线合同；visibleActionAllowed=false，不是可见执行授权 |
| 同目录 [policy.json](../../contracts/gc-c3-concept-graph-scoped-v4/policy.json) | graph completion最多1、自动/传输重试0、共享 synthesis-family预算8；不含所有视觉/获取调用 |
| 同包 policy/graph/layout 合同及 Runtime loader | 不改冻结编码、证据交集规则、最终验证器、Provider/model、layout与来源围栏 |

合同中的 graph 操作上限210秒、HTTP180秒、清理观察30秒保持不变；真实预览的
绝对截止、私有数据期限、其他媒体/视觉预算仍须由新运行计划单独绑定。
不把 helper 的2小时上限视为自动批准的保留期；不复用已销毁运行。

## 3. 一次性材料决策

**建议顺序：继续 core-first 反馈；服务有可证实的新执行依据后，再提交一个
明确的 full-C3 有界操作，而不是降低正式出门标准或不断增加内部检查点。**

| 备选 | 精确效果 | 成本与限制 |
| --- | --- | --- |
| A 保持 core0 | 可完成摘要/时间轴/证据/seek反馈；图谱和正式Stage C继续未完成 | 图谱调用0；核心真实处理仍有原预算内调用；不保证服务恢复时间 |
| B 单次 full-C3 | 经明确同意后，使用现有 full 模式、一个 fresh order5 来源和最多一个图谱completion | 同任务共享合成预算仍最多8，图谱重试0；获取/视觉另按原界限列账；工程复用现有owner，无成功或费用金额保证 |
| C 改正式出门定义 | 从Stage C删除/推迟C3或改为limited | 属于正式合同/产品计划变更，需版本化审查；不能由协调者悄悄执行，不建议以此制造PASS |

当前未选择B/C。B不允许恢复W3/W4，不允许因429追加试探，也不允许增加到
两次图谱生成、修补无效边、换Provider/model或把legacy Chat引用升级成图谱授权。
若保持既有scoped-v4字节，不需要为了切换操作模式重写该合同；任何实际合同
变更仍须独立版本化冻结，不能混入此次预算决定。

### B 的实际准入与停止规则

1. 先有服务路径恢复/新执行依据；不以反复发送请求确认是否恢复。
2. 全新 run/grant/自有目录；原生资产合法、依赖/构建/当前源码同源；自有Runtime
   端口无冲突。保持静音、Cookie/派生文本边界、账本与精确所有权清理。
3. 一个新鲜 order5 `BV1HTbi6LERi` 任务，不用reserve/替换/历史产物注入。
   来源、合成发布、目录/文本哈希和当前任务身份先实际合格。
4. 图谱采用该任务 producing recipient、已验证的凭据代际与既有逐操作确认。
   输入/系统提示/transport/policy 摘要绑定；凭据仅原所有者在发送边界解析。
5. 图谱最多1，共享预算8不重置。余量不足则不发；失败/insufficient/429、
   发送或清理未知则停止，不自动补请求，不进行本地语义修复。
6. 仅实际合格图谱进入拖动→保存→重开验证；检查任务/revision/graph/layout
   绑定。任何读回或清理缺陷保持失败，截图/测试不得替代真实持久化证明。
7. 核心窗口、full-C3、六源候选分别有自己的身份/资源边界；顺序使用同一
   Runtime端口，不为执行正式候选销毁仍有效的人工反馈入口。

## 4. 当前验收映射：不把“已实现”写成“已验收”

| 义务 | 当前证据 | 欠缺的直接证明 |
| --- | --- | --- |
| 原生入口/会话隔离 | N7 native实际正例；W3/W4独立会话和activePage绑定 | 保留未变证明，不重新认证；不覆盖模型与视频 |
| 普通网页读取 | W4 B站/NASA已提交并绑定；MDN/Python导航timeout | 修正后的文档就绪策略需未来合规真实覆盖，合成反例不追认旧原因 |
| 摘要/问答/来源跳回 | W4摘要失败，QA未进入，无完整来源卡链路 | 原锁定模型的完整非回退输出、正确问题回答及真实跳回 |
| 顺序双视频/A-B-A | C4等历史source5正例，source6观察拒绝底因未知 | 全新两任务分别来源/转写/视觉/发布/展示/seek以及A-B-A，无跨行拼接 |
| C0身份/路由 | Router/旧任务实现及历史测试 | 当前构建的query/Back/reload、过期revision和旧任务直接验收 |
| C1真实帧/时间轴 | 既有Frame/Timeline实现和历史帧/seek事实 | 当前实际认证帧解码、相对时间轴与同任务绑定 |
| C2交互/seek | 既有Timeline/Jumpback实现 | wheel/pointer/keyboard/zoom/playhead及实际播放器同源seek |
| C3图谱/布局 | scoped-v4源码/合同资格；B23/B24实际负例 | 合格真实关系、证据闭合、拖动保存重开，无闪退/错误串源 |
| C4集成 | 当前原生/session修复42项Vitest和build0 | 360/420/768/1280四视口、键盘/ARIA/Axe严重与关键问题0、恢复/错误态 |
| PREVIEW-FULL | 旧212全量为negative，后续窄修复不能整体改签 | 包冻结后按最新完整inventory逐runner执行/归组纠正，结果覆盖全部适用模块 |
| 正式B6/B7 | 六源机器/独立host/sentinel尚未闭环 | frozen primary六源及独立结果，负门禁止盲评，不缩分母 |
| 人工反馈/正式签署 | 当前无窗口、无用户签署 | 有效窗口/URL、期限、五步体验、实际反馈与阻断项修复；不得代签 |

历史212、205、合同与失败收据不编辑。当前可复用证明须有未变源码/工具/范围
绑定；失效的才集中补跑。新模块进入完整测试inventory，不删除L2或把它们当已通过。

## 5. 执行分工和验收节奏

- Codex：单一实施/操作、因果排查、计划/证据映射、资源清理；不启动竞争写入。
- 独立非贡献者：冻结前一次集中源码/证据审查；普通NOT_READY在同包内纠正。
- USER：只对完整材料化越界决策和真实体验/签署给出意见，不承担复制窗口输出。
- 开发：仅受影响L0/L1；必要的本地native因果检查单独声明为L2，不伪称L1。
- 预览前：源码稳定后一次PREVIEW-FULL；不在每个helper/小bug后重跑全量。
- 反馈后：归组修正与集中回归，满足B7等真实前置后才可Stage C PASS。
- 后续：Stage D/E→V3-6扩展验收→V3-7独立出门→收口/项目复盘，均未完成。

只读计划命令：`node scripts/v3_test_plan.mjs --phase=development`、
`--phase=preview`、`--check`。这些命令不执行目标、不授真实操作，也不证明通过。

当前inventory已按结构化发现重建：408模块，L0=2/L1=30/L2=373/L3=3；
inventory校验通过，选择策略8项测试通过。六项确定性预览fixture经独立审查
归为L1，真实headless readiness仍为L2；未删除或自动跳过原回归义务。
此材料已由非贡献者Epicurus独立审查通过；任何B/C选择仍须实际USER意见。
