# 完整媒体人工窗口：最小集成设计

状态：Codex静态设计，Epicurus只读审查DESIGN_READY；未实施、未真实运行。
审查确认预算/双view/真实layout拖动/私有v3及失败门分离；不是源码或live准入。
它不替代当前QA纠正。
2026-11-30接续：Claude额度已由USER确认恢复，QA修复已冻结待独立审查；
下一步按242-full-media-integration-implementation.md离线实现本设计。
当前无真实窗口/付费动作，B选择未消费；源码与实测尚未PASS。

## 1. 当前实际坐标与优先级

V3 / V3-5.10 / Stage C / H-PREVIEW。来源返回已完成限定源码审查和W7真实返回。
W7新闻QA是Runtime本地deferred而非模型答案，四次admission不能计四次模型成功。
W7全部DATA已删除，今后仅使用原始合法资产和全新根。先完成
242-page-qa-deferred-causal-correction.md的产品判定及v2观察收据生产/消费闭环。
不能通过改问句避开新闻字样、把SSE done当模型成功或新增付费探针绕过缺陷。

USER已选择B：一个fresh order5任务最多graph1，与该任务合成共享8、重试0。
既有route A为source5→source6独立顺序及A-B-A，不是并发/队列。正式B6/B7未通过。

## 2. 已有所有者和实际缺口

| 现有位置 | 可复用事实 | 必须补的最小接缝 |
| --- | --- | --- |
| `lib/human_preview.mjs::runHumanPreview` | full主任务图谱、core双来源均已有 | 567行拒full+additional；full分支不注册两view；A-B-A/持续可用性仅core分支 |
| `createGraphAdmission`、`generationRoute` guard | 主task精确路由、持久一次性slot、结束关闭，source6图谱请求拒绝 | 新组合profile必须仍只有一个主task slot，不能复制给secondary |
| `prepareAdditionalCoreTab`、`verifyCoreViewSwitching` | 独立secondary任务/发布/展示/seek及A-B-A | 直接复用，不新增解析队列或第二图谱 |
| `run_one_bvid.mjs` 624及4363后 | CLI guard、normal consent、secondary child grant、source qualification和发布回调 | 仅为明确组合profile调整guard和参数接线；不绕授权、原生来源或发布owner |
| `reconcilePreviewAttempts` | 每任务durable count单调、<=8；未知拒绝，不重复ledger | 保持按任务核算，source5图谱计入同一journal；不把第二任务预算当主任务余量 |
| `lib/preview_closeout.mjs::readPreviewCloseout` | 两个精确owned文件读取、machine/source diagnostic、artifact/publication、secondary qualification | 当前`projectPreviewMetadata`明确只接受core/v2/graph0；需组合profile的新私有投影，旧v2不改签 |
| `comprehension/concept_graph.py::ConceptGraphService` | `_budget_facts`、`_require_budget_room`、`request_generation`、`_run_generation`已有真实共享限额 | 不另建预算owner、不退款、不重置、无余量时不发送 |
| 同服务 `expected_input`、`outbound`、`confirmation_input_sha256` | 现有生产输入/确认/recipient权威 | 由现有只读entry与实际确认消费，不从Chat引用制造图谱信任 |
| 同服务 `save_layout`、`layout_document` | 实际layout持久化与generation fence | 现helper仅save/reload，需增加一次真实拖动并证明位置改变后保存重开，不能只点保存冒充拖动 |

## 3. 最小执行形态

建议增加一个明确内部profile：`full_primary_core_secondary`，不改变旧core/full默认。
它的私有preview记录使用新版本；旧core/v2和历史数据继续原样解释。

固定顺序：fresh身份/依赖/源码构建/临时根 → source5正常采集与来源资格 →
原生产synthesis和V2.1发布/显示闭合 → source5全量workspace/同源seek →
原确认UI取消一次证明未发送 → 确认一次图谱 → 原图谱published+cleanup complete →
拖动/保存/重开 → source6独立正常core处理/发布/展示/seek → A-B-A → 有界人工窗口。

任一未知发送/账本、失败、429、身份漂移或清理异常停止相应操作，不补请求、不
替换来源/模型、不使用reserve。不因主任务成功把secondary未完成计为双视频通过。

组合不需要改变公共路由、V2.1、scoped-v4、Provider选择或质量阈值；但内部新profile
和新私有投影仍须独立审查，不能去掉旧guard却仍使用含糊fullReady布尔。

## 4. 准入与准出谓词

- `primaryCoreReady`：已绑定source5实际task/revision、合格发布、真实图片及seek。
- `primaryFullReady`：primaryCoreReady且本次图谱真实发布/cleanup闭合、证据绑定正确、
  实际layout改变后save/reopen一致。不得用源码、fixture或旧图谱替代。
- `secondaryCoreReady`：独立source6真实task/revision/发布/图片/seek，task不同，graph0。
- `pairReady`：两核心view当前存活、两份发布闭合、A-B-A实际shell/task/source/seek一致。
- `completeMediaFeedbackReady`：primaryFullReady且pairReady且账本精确/清理归属已知。
  它仍不是正式六源、独立语义评审、USER签署或Stage C PASS。

长期可用性检查必须覆盖两个已绑定view，不只看primary workspace是否关闭。
新投影拒绝缺identity、图谱超额、source6图谱、重复task、错误revision及缺失A-B-A；
保留negative/UNKNOWN，不用primary task复制为secondary fallback。

## 5. 预算、权限、时间和资产

source5合成家族总数<=8且graph completion<=1；source6保持原core任务家族<=8且
graph0。两任务的家族额度不能合并/转移；视觉/获取调用使用原有独立边界并逐项
列账，不能把总Provider数说成8。Chat额度不携带到媒体或图谱。
生产scoped-v4的operation210/HTTP180/cleanup30保持；helper已有观察等待不是额外
发送预算。具体人工窗口绝对截止和DATA期限由未来fresh计划绑定，不先给旧资产续租。

只准备原始合法安装资产，不读过期根、不安装/下载新模型、不动USER持久配置。
普通Chat legacy引用不升级为graph credential；图谱只用producing recipient与原有
verified generation。原child grant owner只消费声明的source5/6；其他grant不得消费。
资产缺失/版本漂移是明确阻塞，不用旧私有产物回填。

## 6. 原因归属与收尾

复用`readPreviewCloseout`、`projectPreviewMachine`、`projectSourceProducerDiagnostic`
和`projectSecondaryQualification`，在DATA处置前读取精确owned文件。machine缺失或
无法绑定时显式missing/invalid，不能推断C5历史UNKNOWN或假造一次来源通过。
未来parent要保存安全primary诊断与availability，不只保留runner exit1；需核对实际
生成的parent source是否消费这些字段，不能改写v30历史controller当新证明。

外层原进程所有者负责browser/Runtime/profile/scratch终态；helper只关自身view、
关闭admission及确认本次graph cleanup。清理失败强于先前成功，exact-root处置，
无前缀广删/广杀；保留终态持久化失败时独立disposal收据。父终端不是存活证明。

## 7. 实施文件与最小验收

候选代码范围：`lib/human_preview.mjs`、`run_one_bvid.mjs`、`lib/preview_closeout.mjs`。
对应已有`human_preview.node-test.mjs`、`preview_closeout.node-test.mjs`、
`primary_failure_attribution.node-test.mjs`及`preview_attribution_order.node-test.mjs`。
新组合的轻量核心用例可独立成一个fixture-only L1模块，分类须先经只读审查；
原mixed/L2文件不自动降级，完整inventory保留。

| 核心用例 | 实际owner |
| --- | --- |
| full主来源+core secondary正例、旧core/full默认不变 | runHumanPreview及runner参数guard |
| 第二图谱/foreign task、无余量、已消费重放零发送 | createGraphAdmission+生产shared journal |
| primary graph拒绝、secondary缺失/串task/A-B-A失败不ready | readiness所有者+projectPreviewMetadata新版本 |
| 一次实际layout变化后保存和重开；旧generation拒绝 | 原layout owner和实际UI路径 |
| primary早拒绝/缺机器回执仍保留可归因availability | readPreviewCloseout+真实parent消费测试 |
| 退出/取消/过期/清理失败不被早先ready擦除 | 原owned cleanup+terminal投影 |

开发仅受影响L0/L1；整个包稳定后集中一次PREVIEW-FULL，包括适用Runtime全量、
frontend/StageB完整回归、四视口360/420/768/1280、键盘/ARIA、旧任务、真实帧/
canvas/seek、独立审查。未变build/工具/源码范围明确的证明可复用；不为小修反复全量。

## 8. 网页与媒体组合的诚实范围

先补齐当前QA product/observer闭环。H-MEDIA-FULL重点是用户要求的同一浏览器
两视频及主图谱；不能因它ready而把Python导航超时或网页QA旧负例改签。
若要求网页Chat结果同时保留在媒体Runtime内，必须先证明该isolated metadata同时
保留原选中Chat和Vision配置且不复制秘密、不升级legacy引用；原
`prepareOwnedChatProviderMetadata`与`prepareOwnedVisionProviderMetadata`当前各有
不同目标文件，不能假设自动合并。未资格化时应保留为明确集成缺口，不能借旧
W7DATA迁移或再起同端口第二Runtime伪装一个统一窗口。

## 9. 后续及停止条件

上述方案尚未写入代码。当前暂停点不是新的USER产品/预算选择：B已选，graph未花费。
QA已由恢复后的同一Claude实施链交回；本集成继续该唯一实施者，无自动接管。
完成QA→本集成→集中验收→真实人工反馈；之后才闭合正式B6/host/sentinel/B7、
StageC实际签署，再继续Stage D/E、V3-6扩展验收、V3-7、收口及项目复盘。
