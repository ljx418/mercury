# V3 全阶段 PRD 覆盖事实盘点

日期：2026-11-05。性质：只读事实盘点的单文件记录，**不是独立外审、checkpoint、实施授权或 PASS 裁决**。

本文件只负责需求、实现、既有证据、oracle 与缺口的对应关系。总计划、批次卡、执行顺序和 execution-control 由主协调维护；这里不创建平行控制面，不分派新的实现任务。

## 1. 范围与判定口径

- 已读取主 PRD、Chat + Know 收敛规格及开发/验收计划、post-WP-B rebaseline、媒体 stage gate、continuous plan、execution-control，以及下列有界源码和公开证据。
- 未读取 Cookie 文件、凭据库、私有媒体、私有数据库或历史私有 run；未运行 Chrome、Runtime 服务、Provider、网络、候选入口、语义评审或 sentinel。
- 本次只运行两个无写入文档验证器，均使用 `python3 -B`；没有运行产品行为测试。本次唯一写入为本文件。
- 下文的 `G1..G6`、`K01..K12`、`H01..H10` 是已有文档编号；表格中的“能力族”不是新设需求 ID。`CX-H01..CX-H06` 仅在发现真实定义时才允许赋予逐项语义，本盘点不替主协调补造编号。
- 不计算完成率。合同 fixture 数、测试总数、代码存在、历史 LIMITED PASS、独立语义判断和人类签署是不同证据，不能互相代替。

| 状态 | 本文件含义 |
|---|---|
| 已验收 | 当前 execution-control 明确保留的限定结果；不扩大到相邻能力或整个 V3 |
| 未验收 / 已实现待验收 | 已定位生产接线或实现交付，但没有当前整合候选的完整验收闭环 |
| 未验收 / 未实现 | 已读生产入口没有该能力，或交付包明确承认未实现；不表示已穷尽仓库所有实验代码 |
| 未确认 / 未核验 | 定义、当前行为、候选绑定或签署无法由本次允许读取的材料确认 |
| 延期 / 显式延期 | 有明确范围决策，且必须保留旧失败与旧分母；不记为通过 |
| 历史限定验收记录 | 对既有审查文档所载事实的引用，不是本次对当前 build 重新判 PASS |

## 2. 当前坐标与事实层次

本节旧读取状态为**盘点开始时快照，现已更新，最新读 EC**。据主协调本批更新通知，control 已调整为 `awaiting_independent_review / GC-B6AE-I1`；这是审查调度状态修正，不是 I1 PASS，也不关闭下述产品缺口。

| 项目 | 本次读到的事实 | 不可推导的结论 |
|---|---|---|
| 盘点开始时机器坐标快照 | 当时 [execution-control:13][EC] 为 V3 / V3-5.10 / Stage B / B-6，`offline_implementation_awaiting_claudecode`；现已更新为 `awaiting_independent_review / GC-B6AE-I1`，最新读 EC | 调度更新不能据以宣布 I1 或 B6 已通过 |
| 最近合同门禁 | D1 为 contract freeze；26 schemas、230 fixtures、40 manifest payloads。新版本显式改变产品和验收合同，旧 V2.1/v1 字节保持 | 不是产品行为证明；不得写 `contract change: none` |
| 最近产品 checkpoint | execution-control 的 `lastPassedProductGate` 为 GC-B6AD，见 [该字段:443][LASTPRODUCT] | 不是 GC-B6AE 实施验收 |
| 新实施交付 | [P1-P5 交付:6][AEDELIVERY] 已写 `OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT`；同文件:17 明列未闭合义务；主协调已更新 I1 审查调度 | 产品缺口未闭；没有 I1 PASS，不可进入 fresh candidate |
| 已保留结果 | execution-control:70 起列 WP0、WP-A、WP-B、Stage-B-B5 为 passed；Stage-A 为 limited_preserved | 不代表 Chat/Know、Stage B、Stage E 或 V3 已验收 |
| 下游 | B7、C、D、E、V3-6、V3-7、CLOSEOUT-R 都 blocked | standing Stage B/C 授权不等于通过前置门禁；已消费 child-06 不复活 |

P1-P5 的已披露缺口须整体带入后续计划，不因交付标题写“implemented”而消失：[T01-T28 对照:25][AEMAP] 明列 T07、T10、T11、T13、T14、T16、T18、T20、T22、T24、T27 为部分证明。尤其 T24 缺真实本地播放器呈现像素证明，T22 缺版本专属 aggregate adapter；其余缺 CFR 30000/1001、VFR、B-frame、多流、长 GOP/稀疏窗、完整预算、cancel/commit 与 reader/revoke 屏障竞态、逐边界崩溃及 artifact/catalog/seek 变异。T07 的 v1 早删保证引用旧 suite，尚须明确兼容绑定。

实施测试记录也必须保留原始退出语义：[验证记录:38][AEVERIFY] 的 Extension 全套首次 exit=1，随后四文件定向重跑 exit=0；90 files / 750 tests 是合并描述，不能改述为“一次完整 suite exit=0”。本次不裁决该验证是否满足 I1。

## 3. 产品权威与主要来源索引

行号是本次读取时的定位，历史文档的日期性状态不可覆盖 EC。

| 引用 | 定位与用途 |
|---|---|
| P | [01-prd.md:3][P]，当前产品权威；§18.1/18.2 媒体能力；§18.9 ASR 与人工边界；§18.10 持久登录态/缓存；§18.12/13 WP-A/B；§18.14 display generation |
| C | [产品收敛规格:11][C]，§2 Runtime/日常路径，§3 Chat/Know/Settings，§5 四个核心合同，§6 V3-0X/1.4/4.1/5/6/7 |
| D | [Chat + Know 开发计划:35][D]，Runtime 增量、统一上下文/草稿/Know、导航与 V3-6/7 扩展 |
| A | [Chat + Know 验收计划:9][A]，G1..G6、四视口、同 production build、人工最小六步 |
| SG | [媒体 Stage Gate:3][SG]，上位范围；:41 顺序门禁；:62 固定 12 页；:387 项目复盘；:441 D1 增量 |
| RB | [post-WP-B rebaseline:12][RB]，WP0/A/B 保留，WP-C 延期；:115 起 C/D/E/6/7 |
| CP | [continuous plan:130][CP]，C0-C4、D0-D4、E0-E4 和 V3-6/7 骨架，不是详细实施包 |
| R14 | [V3-1.4 验收计划:5][R14]，A01..A14；[再验证审查:9][R14AUDIT]；[公开 result:4][R14RESULT] 七项检查 |
| K | [V3-4.1 验收计划:5][K]，K01..K12；[实施计划:7][KDEV]；[实施出门记录:7][KAUDIT]；[PRD 复核:13][KPRD] |
| M2/M3/M4 | [V3-2 A01..A20:13][M2]；[V3-3 A01..A16:9][M3]；[V3-4 V401..V418:7][M4] |
| M5/H | [V3-5 A01..A18:9][M5]；同文件:43 的 H01..H10；[人工包结果:16][HRESULT] 明确未产生真实 submission |
| F | [V3-6/7 详细计划:11][F]，V3-6-A01..A20、故障矩阵、seal、最终独立审查；必须处理其旧版本冲突 |

## 4. 非媒体能力覆盖矩阵

“自动 oracle”列描述已要求或尚需冻结的可观察通过条件，不表示本次执行过。人工观察只负责体验与可信度，不承担机器可验证事项。

| 能力族 / 已有 ID | PRD 定位 | 已有实现 / 证据 | 已有计划包 | 当前状态 | 自动 / 人工 oracle 与尚需工作 |
|---|---|---|---|---|---|
| V3-0X 产品域与 L0 | P:3；C §1/4/6 | [readiness:77][READINESS] 记录方向已获确认，原型与产品分开；总规格仍有候选标题 | D §3 V3-0X | 未确认：方向记录存在，非产品验收 | 自动核对权威、实体与需求映射；人工确认不等于代码批准。补当前文档状态、版本和批准记录索引，不改历史 |
| V3-1.4 / G1 / A01-A08、A10-A14 手动启动与短会话 | C §2.1/2.3 | [companion.py:83][COMPANION]、[session.py:81][SESSION]、[LocalRuntimeAccess:48][RUNTIMEUI]；R14RESULT 记录错 Origin、bootstrap、刷新、停止、换实例、清理、无秘密 | R14、D §V3-1.4 | 未验收：当前 build 待复验；历史 LIMITED PASS 保留 | 真实安装入口启动、短期 session、旧实例拒绝、重连、单实例、secret/cleanup；人工看安装/启动负担。不得拿启动脚本被子进程调用代替桌面入口与完整安装体验 |
| Runtime 分发、安装/升级/卸载 | C §2.1；READINESS:79 | [安装器:20][INSTALLER] 生成 .sh/.cmd launcher；R14AUDIT:48 明言不是签名安装包 | V3-1.4 仅限定 launcher；无本次可确认的完整分发验收包 | 未验收：包装待补；升级/卸载未确认 | 冻结支持 OS/WSL、解释器和依赖、extension ID 绑定、升级保留数据、卸载边界、失败恢复；正式分发包装在 V3-7 前关闭 |
| RuntimeStatus、停止影响与空闲策略 / G1、A09 | C §2.3、§3.3、§5.1 | SESSION:72 只返回 status/instance/start/bootstrap；RUNTIMEUI:92 直接 stop；[app.py:991][STOPAPI] 受认证请求后定时 SIGTERM | R14 A09 只写响应/退出，未覆盖 C 的任务影响提示 | 未验收：基本停止已实现；完整状态/任务提示未实现于所读路径 | 补 process/pairing/session/version/activeTaskCount/effectiveModel/error 的权威投影，停止前活动任务/影响确认和真实 cleanup；空闲退出是可选，不擅自强制实现，但需明确默认不启用或可见策略；浏览器关闭不杀 Runtime 需独立正控 |
| 普通网页读取、清洗、问答、摘要、来源 / G2 | C §3.1；A G2 | [sidepanel:1809][WEBCHAT] 的 sendChat/ensurePageContext、[sidepanel:3390][WEBREAD] 的页面读取，复用 PageContext/Page Reading；KPRD:9 只说保持已有实现 | D §V3-4.1；A G2，未发现当前 V3 普通网页固定样本包 | 未验收：已有实现；当前真实网页全链未核验 | 同 build 固定真实文章/技术文档，正文非标题替代、引用可定位、空正文 fail closed；URL/SPA/同 URL 内容变化使旧上下文失效；人工核验阅读和可信度。不能继承 V1 日志为 V3 PASS |
| ContextEnvelope / V3-4.1 | C §5.2，D:49 | 搜索产品源码与 contracts 未定位统一 ContextEnvelope；当前仍是 ExtractedPageContext 与媒体 task/projections 两条输入 | KDEV:7 实际收窄为网页 Draft/Item，没有对应统一 envelope 包 | 未验收 / 未实现：未定位产品 owner 与机器合同 | 冻结 contextType/adapterId/canonicalUrl/title/contentHash/evidence/capabilities、namespaced metadata、失效与切换规则；两种输入经同一权威进入 Draft，禁止复制媒体事实 |
| 视频上下文进入 Chat 再提取知识 / G3+G4 | C §1/3.1/4/6 | 媒体卡在 Chat 中；[runtimeClient:2015][KCLIENT] 草稿创建固定 web_page，未消费 VideoOutline/task generation；媒体导出仍标 deferred_to_v4 | D:49 明确要求复用 VideoOutline/MediaTaskStore；KDEV 未承接视频 | 未验收 / 未实现：视频到 Draft 的产品闭环 | 冻结 task/revision/semantic generation/evidence/sourceRefs 到 Draft 的只读投影及时间锚点；原始媒体不入知识库；与旧 `knowledgeImportStatus` 语义协调，不能因旧 deferred 字段把本次显式保存也延期 |
| 网页草稿内容提纯 / G4、K01 | C §2.2/3.1/5.3 | KCLIENT:2016 取正文或 visible_text 或 title，摘要为前 280 字；sourceRefs 固定 anchor=main | KDEV、K01 | 未验收：文本复制草稿已实现；语义提纯/范围选择未确认 | 区分“原文摘存”与“结构化提纯”，冻结输入范围/来源与摘要质量 oracle；不能把前缀切片自动称为已验证知识提纯，也不能让空正文凭标题通过 G2 |
| Draft 编辑/取消/确认 / G4、K02-K04 | C §5.3；A G4 | [DraftCard:20][DRAFTUI]、[sidepanel:1063][KFLOW]、[store:57][KSTORE] 有编辑/取消/save；存储有单事务与幂等分支 | K02-K04；KAUDIT:29/30 | 未验收：基础已实现、历史组件/API 证据；完整 UI 路径未验收 | 取消 Item 数不变、确认唯一 Item、模型无法绕过确认；当前 cancelled/saved 分支仅显示文字，未暴露再次提取/reset，需补“取消后再次提取并保存”真实路径；草稿跨页面/会话/重启的绑定与恢复策略需冻结 |
| Draft/Item 合同完整性 | C §5.2-5.4 | [knowledge schema:6][KSCHEMA] 只定义 Item；sourceRefs.items 仅 object；Draft 有 TS 类型及运行时校验，但本次未找到独立强类型 Draft/Context schema | KDEV:11 要求冻结 Draft/Item/错误码；现有 schema 不覆盖全部对象 | 未确认：机器合同与生产语义覆盖不完整 | 补 Draft 状态/确认事务、sourceRef 网页 anchor 与视频时间、provenance/hash 的精确闭合及负例；不要把 schema meta PASS 当作合同行为 PASS |
| Know CRUD、四种排序、优先级、人工生命周期 / G5、K05-K08、K10 | C §3.2/5.4 | KSTORE:106/131/151/170；[ItemsPanel:20][ITEMUI]；[测试:39][KTEST]；KAUDIT 记录 LIMITED PASS | K01-K12 | 未验收：已有真实 SQLite 最小实现与历史限定验收，当前端到端未验收 | 多条目排序确定性、编辑/revision、active/aging/archived 只由显式动作改变、确认删除、重启一致；多窗口冲突与失败无假成功；删除只声明 local_single_store |
| Know 搜索、自定义字段、备注、来源证据详情 | C §3.2；A G5:36；K02/K07 | ITEMUI 只有标题/摘要/正文/标签/优先级/状态；KPRD:13/19 明确 customFields 无 UI；数据库支持 customFields，无独立备注字段 | 总目标存在；局部计划未完整承接搜索/备注/来源详情 | 未验收 / 未实现于当前 V3 面板 | 补非语义搜索、customFields 编辑、备注语义及保存恢复、来源/evidence 展示；备注若复用 body/customFields 须明示合同；不能把 V4 语义 Query 延期当作基础搜索延期 |
| Know 来源反跳 / G5、K09 | C §3.2:65；A G2/G5 | [sidepanel:2742][KJUMP] 仅打开第一个 URL，时间用秒级 #t；没有消费网页 anchor，也没有此路径的实际播放器回读 | K09 写 URL/视频时间恢复，但没有细化网页锚点 oracle | 未验收：打开 URL 已实现；精确锚点/时间反跳未证明 | 网页引用目标高亮/定位；视频 source/task/part/time 校验与 observed time receipt；失败显式可恢复。普通打开来源不能代替精确反跳 |
| Chat/Know 一级导航、Settings 辅助、隐藏 Agent/Debug / G6、K11 | C §1/3.3；A G6 | [sidepanel:3037][NAV] 有 Chat/Know、DEV 条件 Agent/Debug；Set 仍在同 tool-rail；:511 生产旧值回退 | D:53；K11 | 未验收：生产隐藏逻辑已实现；层级/恢复/视觉未核验 | production build 实测一级仅两域、Settings 为辅助；旧 session/deep link、direct/reload/Back/reopen、四视口、焦点与键盘。不能仅凭 DEV 条件存在判 G6 PASS |
| 双容器 Know/旧 Workspace 边界、0 Mock / K11-K12 | C §3.2/8；A No-Go | [workspace:49][WORKSPACE] 仍为旧 source/ask/graph/permissions 路由；[adapter factory:517][OLDADAPTER] 默认 mock；V3 Side Panel 已用 /v3/knowledge | K11-K12 只笼统要求 0 Mock；V3-5-A07 还要求 Knowledge routes 不回归 | 未确认：旧路由是否暴露和当前环境 adapter 未运行核验 | 盘点所有生产入口与路由，冻结旧 Workspace 的隐藏/兼容/迁移方式，证明 V3 主路径不落入旧 Mock；不因旧代码存在就断言当前用户已经看到 Mock，也不据 Side Panel 单点真实推导全局 0 Mock |
| Settings 权限、ASR 模型、安装/恢复、资源 | C §3.3；P §18.5/18.9/18.12 | MediaPortalSettingsPanel、AsrModelSettingsPanel、MediaDependencySettingsPanel；WP-A checkpoint 已验收；旧模型管理有 LOCAL LIMITED PASS 记录 | V3-2-0a A01-A16；WP-A A01-A24；V3-3 Provider 管理包 | 已验收：WP-A 限定；其余当前整合未验收 | 同 build 验证请求/实际模型、质量定位、磁盘/RAM/下载、取消/离线包、权限撤销、verified snapshot 不热切换；安装成功不能变成 production-qualified；与 RuntimeStatus 整合 |
| 通用可用性、安全、离线与恢复 / K12、G1-G6 | A §2、§4；P §10 | 有旧单测/组件和媒体截图记录；KAUDIT:38 明确缺 Chat->Know 真实 Chrome 截图包 | A:47-52，K12，V3-6 fault matrix | 未验收 / 未核验 | 360/420/768/1280、Axe serious/critical=0、键盘、长正文滚动、文本不遮挡；断开/停止/过期/权限失效、提交失败、无正文与清理中状态真实；错误不得伪装空库或成功；公开 secret/path/profile scan=0 |

## 5. K01-K12 精确覆盖与证据边界

定义全部来自 [K:7][K] 起的固定矩阵，不能用“12 项都有代码/测试”替代逐项端到端证据。KAUDIT 的历史 LIMITED PASS 不在此撤销，但也不外推。

| ID / 定义行 | 已有证据或实现 | 当前验收缺口 / 自动 oracle |
|---|---|---|
| K01 / :7 真实网页建草稿 | KCLIENT:2015，KTEST:12 为 example.com 合成 candidate | 未验收真实网页来源；须证明当前 URL/hash/title/body 绑定、Item 数不变，不能把 test 文本“真实页面”当真实采集 |
| K02 / :8 草稿字段编辑 | KSTORE:78、DRAFTUI:24；customFields 后端可更新 | 未验收；补 customFields UI 与所有字段 revision 正控/负例、用户选择来源范围的约定 |
| K03 / :9 取消不落 Item | KTEST:26 直接 Store 断言 | 历史组件证据；补用户取消及 UI 再次创建的组合路径 |
| K04 / :10 唯一事务/幂等 | KSTORE:106、KTEST:39 | 历史 Store/API 证据；补双击、重试、失败中断及 UI 明确确认后的唯一 Item |
| K05 / :11 Runtime 重启一致 | KTEST:49 重新构造 Store，不是完整 Runtime/浏览器进程重启 | 未验收完整重启；比对 Item 字段、revision、时间戳、列表和选中详情；草稿恢复规则另需明确 |
| K06 / :12 四种排序 | KSTORE:131、ITEMUI:20；测试仅少量条目 | 未验收四种多条目排序及稳定 tie-break，不可由单条 priority 查询代替 |
| K07 / :13 Item 编辑 | KSTORE:151，KTEST:51/100，ITEMUI:33 | 未验收所有字段 UI 更新、revision 冲突与 updatedAt 单调；补并发/失败不显示成功的 oracle |
| K08 / :14 人工生命周期 | ITEMUI:39、KTEST:51 | 未验收 active/aging/archived 三状态实际操作与重启恢复；不要求 V4 自动调度 |
| K09 / :15 来源反跳 | KJUMP:2742 仅首来源 URL/#t | 未验收网页 anchor 和真实视频 seek；补不支持来源、错误 part、0ms、多个 sourceRefs 的明确行为 |
| K10 / :16 普通删除 | KFLOW:1155 有 confirm，KSTORE:170 删除 Item | 未验收确认/取消、删除后重启及失败恢复；冻结删除对原草稿/sourceRefs 的本地语义，不升级 Durable Forget |
| K11 / :17 导航和 0 Mock | NAV 的 DEV 条件；V3 Item 面板 | 未验收全生产路由；补旧 Workspace/旧 session 入口和 Settings 辅助层级 |
| K12 / :18 安全与可用性 | KTEST:78 认证 API 往返；KAUDIT:38 承认缺真实 Chrome 包 | 未验收四视口、Axe、键盘、真实数据、secret scan；合同负例必须对应实际公开 API，不只 Store |

## 6. 媒体主干与全部剩余阶段

| 能力族 / ID | PRD / 计划定位 | 已有证据或实现 | 当前状态 | 自动 / 人工 oracle 与尚需工作 |
|---|---|---|---|---|
| V3-0 合同/原型；V3-N-001..025 | P §18；SG §2；[requirement registry:421][NEGREG] | 25 个 requirementKey 覆盖租约/授权/引用/清理/同源/时间/门户绑定等，SG 载文档门禁 | 未确认当前产品全量覆盖；仅合同资产事实 | 保留 25 项逐项映射；schema/semantic negatives 不等于生产拒绝路径；N004 知识导入延期、N019 凭据存储须与后续版本边界协调 |
| V3-1P、V3-1.1 页面身份/门户/seek | P §18.1/18.2；SG:83 | SG:86-90 记录真实 12 页限定 PASS；MediaPortalAdapter/Registry/Bilibili adapter、background action/command | 历史限定验收保留；当前 build 未核验 | 当前页/分 P/时长、窄域权限、非法 seek、普通网页 activeTab、真实播放器时间；未来门户不可继承 PASS |
| V3-1.2 会话、V3-1.3 凭据传输 | P §18.2/18.3；SG:100/121 | SG:119/130/132 载 QUALIFIED/PASS；session/credential 模块 | 历史限定验收保留；当前兼容未核验 | exact Origin、20s one-shot、60s lease、同 task、到期/撤销/重启、0 秘密公开；不把 lease 元数据当平台登录证明 |
| V3-2-0a/0c、V3-2-A01..A20 获取/字幕/ASR | P §18.4-18.9；M2 | SG:264 记录 V3-2 LIMITED PASS；acquisition、local ASR、model manager | 历史限定验收保留；当前整合未验收 | 12 唯一 URL、6+3+1+1+1、3 ASR 全长/hash/覆盖、route 顺序、取消/故障/清理；按当前 revision 5 分类记录实际 route；不复活旧质量 PASS 或实验 capture 必过要求 |
| V3-3-A01..A16 采样/OCR/VLM | P §18.1/18.2；M3 | SG:268-273 记录 10 OCR/8 VLM 与 LIMITED PASS；视觉 pipeline/Provider settings | 历史限定验收保留；当前整合未验收 | 同 task/source/part、24/12/8 预算、逐 dispatch 授权/撤销、分型证据、故障/清理；人工只在产品阶段核可信度 |
| V3-4 V401..V418 TaskStore/三视图 | P §18.1；M4 | SG:247 的 12 页 10 ready+1 degraded+1 blocked；task_store.py/outline.py | 历史 LIMITED PASS 保留；新代际整合未验收 | aggregate/event/outbox 原子性、CAS/幂等/崩溃、证据闭合、旧任务/路由恢复；媒体存储不是 Know 持久化验收 |
| V3-5-A01..A18 双容器/Ask/seek/export/history | P §18.2；M5 | product/MediaWorkspaceShell、MediaJumpbackController、product_services；旧集成候选与人工包存在 | 未验收：功能基线已实现，正式 H 未闭合 | 同 task/revision、8 canonical routes、5 类 seek 回读、grounded answer/拒答、历史恢复、Markdown ZIP/JSON hash、四视口；与 C/D 新体验联合回归 |
| V3-5.1、5.2/5.2a、5.3 后续质量/异步交互 | P:2271/2275；[总验收:2178][QUALITY] | 旧机器候选及 36 问记录不代表当前内容质量；5.1 人类质量失败后进入质量修复 | 未验收：质量未总关闭 | 全片结构/事实/视觉/跨章/拒答、流式可见反馈、异步进度/取消/恢复；不得以旧 machine candidate PASS 覆盖后续人类失败 |
| V3-5.6/5.7/5.8 易用性/一次启动/私有根 | C §3.1；P §18.1/18.2 | v3-5-product-integration 有 scroll、one-step、private-root 的局部结果 | 未确认当前回归，不单独授予总 PASS | 主动作可达、长内容滚动、一次用户动作、私有路径隔离；纳入 Stage A/E 和 G/K，不把局部改动包作最终验收 |
| V3-5.9 持久登录态与缓存 | P §18.10:2437 | portal_settings.py/media_cache.py、MediaPortalSettingsPanel 已有实现；本次未复算其独立完整验收 | 未验收 / 当前未核验 | OS vault 唯一秘密落点、开关/校验/删除、5 GiB/24h、同 part 单份缓存、权限/链接/LRU/删除、设置披露；私有媒体本次不读取 |
| WP0 relay/输入安全 | P §18.11；SG:5；RB:14 | EC 保留 passed；relay v11、安全 handoff/cleanup owner；R6 历史为 58/65 supported 与 0/7 experimental | 已验收：当前保留的裁剪主路径；原全 capture 不 PASS | 回归支持主链、default-off、durable handoff 和终态清理；不把 0/7 实验生命周期改成跳过通过 |
| WP-A A01..A24 依赖就绪 | P §18.12；[checkpoint:5][WPACHECK] | 24 项、真实 A23/A24 和 generation 结果；dependencies manager/Settings | 已验收：EC 保留 | 新任务使用 verified snapshot；下载/摘要/自检/原子发布/取消/重启；只做兼容回归，不重复立项 |
| WP-B B01..B30 显式本地导入 | P §18.13；[最终验收:3][WPBCHECK] | 固定分母闭合，EC 保留；local_import 模块/LocalMediaImportClient/LocalMediaImportCard | 已验收：EC 保留 | 用户单文件字节、当前 source 绑定、2 GiB/4h/7680x4320、双消费者 barrier、早删、重选恢复；不把新版 display 不支持 local import 误称原 WP-B 退回未实现 |
| WP-C tabCapture 重新资格化 | P:2151；RB:41；SG:5 | 历史实现/安全证据保留；experimental/default-off | 延期 / 显式延期 | 不计当前首版必过输入；须另有具体未覆盖场景、产品决定和真实可信生命周期正控才能重新立项 |
| Stage A / NJ-01..NJ-10 | P:2275 起；EC:86 | limited_preserved；Stage A 原负向旅程仅限定样本/fixture/四视口证据 | 已验收：限定保留；完整整合未验收 | 最终 Stage E 重验 Runtime/权限/路由/取消/错误状态、同源权威、真实交互；保留原限制 |
| Stage B B0-B5 / grounded comprehension | P:2275 起；RB:18；EC:91 | B5 passed 保留；comprehension 合成/质量门禁有实现 | 已验收：B5 限定；Stage B 未验收 | 不用结构合规代替准确性/覆盖/内容价值/章节边界；不放宽六源、单 Provider、八次上限、隐私和失败闭环 |
| GC-B6AE D1/P1-P5/I1、B6/B7 | P §18.14；[冻结实施包:21][AEPACKET]；AEDELIVERY/AEMAP | D1 已冻结；P1-P5 报告候选；I1 无 PASS；EC 最新六源 machine negative，前一 machine-positive 曾 semantic NO-GO | D1 已验收仅合同；产品未验收 | 先关闭本文件 §2 列出的 T 义务并 I1；之后才可 fresh 六源、独立 blind review、双 session sentinel、B7 复算；本次不执行这些动作 |
| Stage C C0-C4 视觉 Workspace | P:2271/2275；CP:130 | 旧 Timeline/Mindmap/seek 存在；不等于 C 新目标完成 | 未验收；新增完整能力实现程度未确认，gate blocked | 冻结 C0；真实帧、相对时间、wheel/drag/keyboard/zoom/playhead/双向同步、概念边证据、布局持久化、旧任务兼容、无闪动、四视口 |
| Stage D D0-D4 导出 | P:2275；CP:149 | [MediaWorkspaceShell:492][MEDIAEXPORT] 只有 JSON/Markdown ZIP；[product_services:350][EXPORTSERVICE] 为格式导出路径 | 未验收：基础导出已有；五风格新闭环未定位完整实现 | 冻结 D0；长文移出 Outline、至少五个 prompt-distinct 风格、范围/长度/真实帧/预览、取消/重启/hash/证据闭合；生成图不可冒充源帧 |
| Stage E E0-E4 整合产品 | CP:167；RB:129 | 仅骨架；H/最小 V3-5.1 review 未闭合 | 未验收 / 未确认详细 packet，gate blocked | E0 六视频交互/内容矩阵；E1 自动、E2 独立内容/交互、E3 人类、E4 证据整合；必须补 G/K/CX 非媒体义务，不只媒体 |
| V3-6-A01..A20 全量生产候选 | C:149；D:57；F:25；CP:179 | 既有媒体详细矩阵与 finalization schema；无当前全 V3 单候选结果 | 未验收，gate blocked | 原 12 页不替换；同 production build 加真实网页、Runtime 生命周期、Draft/Item 事务/持久化、Know UI；故障/回归/清理/隐私/seal；仅重放已签署 H/CX |
| V3-7 最终独立审查 | C:150；D:61；F:73 | 独立复算规范存在，无当前最终 PASS | 未验收，gate blocked | 独立 reviewer 重算 bytes/hash/分母/授权/清理/签署与候选绑定；同时覆盖网页/Know/Runtime，不代签 H/CX，不用本盘点充当外审 |
| V3-CLOSEOUT-R 项目复盘 | SG:387 | 复盘包结构和退出条件存在，EC blocked | 未验收，技术 PASS 后才执行 | 计划/实际、返工根因、门禁成本、角色、验证成本、已接受流程改进和独立 closeout；TECHNICAL PASS 与 V3 CLOSED 分开 |
| V4 / V5+ / V6 非本阶段能力 | C §3.4/7；P 顶部路线 | Query/知识图谱、跨来源 RAG、自动老化/维护、对话记忆、Durable Forget、ASR 比较优化；Agent；新门户 | 延期 / 显式延期 | 不进入 V3 完成分子；V4 知识图谱不等于 Stage C 同视频概念关系图；V3 普通 CRUD/搜索/显式保存不能随之延期 |

## 7. H01-H10：定义与当前签署状态

精确定义在 [v3-5-product-human-acceptance-plan.md:43][M5H]。统一 submission 字段在同文件:56，candidate/build/bundle 绑定在:60-63。下列状态均为**未验收：没有本次可确认的最终稳定候选有效签署**；这是事实盘点，不以旧模板或自动测试代签。

| ID / 精确行 | 原定义的用户动作和人类 oracle | 自动 oracle / 机器责任 | 当前缺口 |
|---|---|---|---|
| H01 / :45 | 打开锚点，判断身份/标题/作者/单 P/时长与字幕提示诚实 | 当前 identity、part、duration、task-time 字幕发现 | 旧“约792秒/无公开字幕”不能脱离当前事实写死；需候选绑定签署 |
| H02 / :46 | 理解五项授权、本地/云端范围、撤销与资源影响，不操作 Cookie | consent/dispatch/revoke、秘密隔离 | 新版文本合成授权与持久登录配置需在对应流程解释，不由旧五项默认覆盖 |
| H03 / :47 | 原文要求观察路线并触发一次 capture 回退，理解进度/清理/终态 | route、可信动作、终态/cleanup | 与当前 capture default-off 决策冲突；须版本化 current-scope 脚本，不删旧 H03、不伪造 capture PASS |
| H04 / :48 | 抽查大纲/时间线结构、引用、无明显无证据内容 | 全片覆盖、generation/evidence closure、时间合法 | 等 B6/C/E 最终稳定候选；旧机器结构通过不代替内容判断 |
| H05 / :49 | 理解 OCR/VLM/Transcript 类型和缩略图/文字/时间关系 | typed evidence、PNG、manifest、真实时间绑定 | 区分 display-only 章节帧和语义 citation，不能用展示帧新增 claim 证据 |
| H06 / :50 | 操作 Mindmap，判断结构一致和引用可打开 | 同源 projection、图边端点/证据、seek、布局持久化 | Stage C 新概念关系图与旧章节树的兼容需进入当前脚本 |
| H07 / :51 | 一问有证据、一问无证据，判断引用和诚实拒答 | 同 task grounding、引用支持、无证据拒答 | 最终内容与交互签署待补；不拿自动问答数量替代 |
| H08 / :52 | 五次反跳实际到达预期位置，失败不伪成功 | identity 相等、deltaMs<=2000、requested/observed 范围合法 | 还需新版精确 display target/呈现像素对应；机器回读不是人类操作替代 |
| H09 / :53 | 取消并观察 Provider 故障，恢复动作明确、不抢焦点/无限等待 | terminal、无晚到发布、cleanup、资源/请求停止 | 最终候选动态操作，不能用终态截图补签 |
| H10 / :54 | 两种导出可打开，不把导出当知识库保存/V4 完成 | ZIP/JSON members/schema/hash、范围和引用 | 新五风格与显式“保存到 Know”需要区分；不得全局禁止 V3 真实 Know 保存文案 |

[旧人工包结果:3/16][HRESULT] 只证明 review bundle 准备好，并明确没有 `review-submission.json`、reviewer 或 Human PASS。P:2433 与 CP:174 要求最终稳定候选一次执行 H 和最小 V3-5.1 体验；V3-6/7 不新增代签或补写。

## 8. CX-H01-CX-H06：精确定位与定义缺失

编号范围仅定位到 C:148、D:53/61，以及少量“分母未修改”的继承声明。**未发现六项逐项定义、固定机器 schema/registry、submission 或有效签署**。A 使用 G1..G6，另在:56-61 列六个人工步骤，但没有声明它们与 CX-H 编号一一对应；两组六项自身也不是同一内容，不能暗自映射。

| ID | 已找到的精确定位 | 当前状态 | 必须补齐的定义与证据 |
|---|---|---|---|
| CX-H01 | [D:53][CXREF] 的范围引用，无单项行 | 未确认定义 / 未验收 | 独立定义其场景、操作、可见 oracle、FAIL/BLOCKED、前置机器门禁与签署字段 |
| CX-H02 | D:53/61 的范围引用，无单项行 | 未确认定义 / 未验收 | 同上；不能仅因 G2 或人工步骤2存在就认定映射完成 |
| CX-H03 | D:53/61 的范围引用，无单项行 | 未确认定义 / 未验收 | 同上；涉及媒体时处理 capture 当前范围，不继承旧 H03 PASS |
| CX-H04 | D:53/61 的范围引用，无单项行 | 未确认定义 / 未验收 | 同上；草稿取消/再次提取/确认须由真实 UI 证明 |
| CX-H05 | D:53/61 的范围引用，无单项行 | 未确认定义 / 未验收 | 同上；Know 编辑/排序/生命周期/来源返回需有当前 candidate 证据 |
| CX-H06 | D:53/61 的范围引用，无单项行 | 未确认定义 / 未验收 | 同上；不能擅自把它定义成 G6 导航或人工步骤6停止 Runtime |

供主协调建立映射的已有内容，仅作为输入而非本文件新编号：

- A 的 G1..G6 分别为手动服务、网页 Chat、B站 Chat、知识提取、Know 管理、信息架构。
- A:56-61 的人工六步分别为桌面启动、网页读问反跳、视频分析反跳、草稿先取消再保存、Know 编辑排序归档返回、停止 Runtime 并观察可恢复离线。
- 定义冻结后须建立 `CX ID -> PRD -> G/K -> 自动证据 -> 人工动作 -> submission -> build/run/bundle hash -> V3-6/7`，H 与 CX 保留独立集合，不能相互抵消。

## 9. V3-6/V3-7 的完整分母与缺失计划

F 的 A01-A20 原义分别是：A01 固定12页；A02 全新环境；A03 身份；A04 凭据；A05 路线；A06 ASR；A07 capture；A08 OCR/VLM；A09 同源投影；A10 Ask；A11 seek；A12 路由；A13 导出；A14 四视口/Axe/键盘；A15 故障；A16 清理；A17 已签署 H；A18 回归；A19 隐私；A20 seal/manifest/PRD/反假绿。定位为 [F:29][F] 起的20行，**当前全部没有本次可确认的最终候选通过结果**。

| 总出门义务 | 已有覆盖 | 仍缺的可执行计划内容 |
|---|---|---|
| 原12页媒体分母 | F、SG:62、当前 revision 5/B3 决策 | 解决 F 仍写 revision 3 与 capture 必过的过期条款；明确当前适用版本，不改旧候选 |
| 普通网页固定分母 | D:57、A:50 要求追加真实网页 | URL/类型/数量、正文/引用/无正文/页面变化的预期，采集器、oracle、失败处置均需冻结；本文件不编造样本数 |
| Runtime 生命周期 | G1、V3-1.4-A01..A14 | 最终 build 安装/启动/配对/停止/重启/浏览器重启、任务影响与分发包绑定 |
| Draft/Item 事务和持久化 | K01-K12，单测/API 资产 | 真实网页与视频到 Know、所有字段、取消再创建、幂等/冲突/失败、真实进程重启、来源精确反跳的 UI+API 组合 |
| 双容器/导航/无 Mock | G6/K11/K12、V3-5-A07/A17 | 旧 Workspace 处置，Settings 辅助层级，生产构建所有可达入口与四视口证据 |
| 人工绑定 | H 合同存在；CX 仅编号引用 | CX 定义/版本/submission；H capture 范围修订；同一稳定候选的 H/CX/最小5.1 review，不能混旧签署 |
| finalization collector/verifier | 媒体 finalization v1 存在 | 结构化承载 Runtime/web/Know/CX 与新版 display 证据；验证缺任一家族/签署/绑定即 fail closed |
| 安全/资源/恢复 | F:50 的媒体故障矩阵 | 追加非媒体的 session 失效、DB revision/写失败、断连/重启、空正文/内容变化、UI 不假成功；将“任务原件清理”和受控缓存保留分开 |
| 独立最终审查 | F:73 的只读流程 | 终审请求和载荷需覆盖 Chat+Know，不只限定媒体宣称；明确 evidence class、版本、单候选身份、公开/私有边界和准许声明 |

## 10. 冲突与状态漂移记录

以下是需主协调处理的事实差异，不是本次独立审查发现等级。旧文档/协议/已封存失败均应保留，不原地改写成 PASS。

| 编号 | 两端精确定位 | 冲突/缺口及处置要求 |
|---|---|---|
| C01 | 盘点开始时 EC:19/31 vs AEDELIVERY:6/17 | 原差异为 control 仍 awaiting implementation、交付已待 I1；**本批已调度修正**：主协调已更新为 `awaiting_independent_review / GC-B6AE-I1`，最新读 EC。产品缺口未闭，不代表 I1 PASS或产品验收晋级 |
| C02 | C/D/A:3 的 DOCUMENT CANDIDATE vs READINESS:77、R14AUDIT:9、KAUDIT:7 | 总计划标题落后于方向批准和局部实施；拆清产品权威生效、局部验收和剩余门禁，不拿旧 NO-GO 阻止已批准工作，也不全局标 PASS |
| C03 | C:124/147、D:49 vs KDEV:7/11 与 KCLIENT:2015 | 上位要求统一网页/视频 envelope，局部实施只交网页 Draft/Item；必须恢复到整合计划，不当作已完成 |
| C04 | C:62、K:8/13 vs KPRD:13/19 | 自定义字段是目标义务，局部复核明确 UI 未提供；局部最低闭环不构成上位需求豁免；备注/基础搜索亦须明确承接 |
| C05 | A:30、K:9/10 vs DRAFTUI:20/35、KFLOW:1092 | 要求取消后再次提取再保存，当前 terminal draft UI 无新建/reset；须补真实组合路径而非仅 Store cancel 测试 |
| C06 | C:44/70/122 vs SESSION:72、RUNTIMEUI:92 | 目标是任务影响/完整 RuntimeStatus，当前只读到简化状态和直接停止；R14-A09 范围更窄，不能称上位目标全关闭 |
| C07 | C:55/65、K09 vs KJUMP:2742 | 打开 URL/#t 与精确网页锚点/播放器时间反跳不是同一 oracle；需要连接真实 owner 并证明 |
| C08 | D:53/61 vs A:9-61、EC:130/134、CP:174 | CX 范围被承诺，但无逐项定义；control 的 V3-6 blockers 只有 Stage E/H，E3 也只列 H/5.1；补 CX/非媒体前置而非凭文字声称继承 |
| C09 | P:3、C:59-66 vs SG:23、P:2286、M4 V417、NEGREG N004、MEDIAEXPORT:492 | 旧“知识持久化/导入到V4”与 V3 显式 Know 基线混用。区分媒体导出/旧V4导入、V3 Draft确认保存、V4知识智能；旧 schema 字节不直接放宽 |
| C10 | P:2151、RB:41、SG:5 vs A G3、M2 A05/A10、M5 A04/H03、F A07 | capture 已降实验默认关闭，旧当前验收仍要求真实成功。需要新版本 applicability/脚本；保留旧编号与失败，不悄悄 N/A 或删分母 |
| C11 | SG:62/248 vs F:15、M2:7/9、H01:45 | registry revision 与平台字幕事实均有变化；当前使用 revision 5/B3，实际 route 不能由旧样本标签推导。H01 不写死过时字幕事实 |
| C12 | RB:3/19、CP:108/末尾 vs EC:13 | rebaseline/continuous prose 仍停 GC-B6K/旧下一动作；它们只能提供路线骨架，当前权限从 EC 读取 |
| C13 | KAUDIT:9/23-30 vs KAUDIT:38、KTEST:12/49、K:18 | “K01-K12 有代码/合同/测试”不是12项真实验收；合成 example.com 与 Store 重建不是真实网页/Runtime重启；需逐项证据级别 |
| C14 | C §3.3、G6 vs NAV:3037、WORKSPACE:49/73、OLDADAPTER:517 | Side Panel 隐藏 Agent/Debug 不等于全部生产路由已收敛；旧 Workspace/Mock 与 Set 同列的可达性/层级仍需验证 |
| C15 | P §18.3/旧零持久化条款 vs P §18.10:2437/2439 | 新显式 OS vault 与受控24h缓存不可被误读为所有持久化均禁止，也不能扩张成公开保存秘密/原件；明确 lease、vault、cache、staging 各自生命周期与清理 oracle |
| C16 | AEDELIVERY:15/143 vs AEMAP:48、AEVERIFY:38-53 | “批次无阻塞/已实现”与未实现真实播放器、aggregate及多项未证明义务并存；Extension exit0汇总与首次全套exit1不同。保留两层事实，I1前不承认完整义务通过 |
| C17 | C §7 的 V4 Graph vs P:2275、CP:139 | V4跨库知识图谱延期不取消 Stage C 同视频证据概念图；不要因同名把必须交付能力移出 V3 |
| C18 | M5 H10、F:81 的媒体限定声明 vs P:3、D:61 | 媒体导出不写知识库仍有效，但最终 V3 声明不能漏 Runtime/Chat/Know；H10 不得禁止另一显式保存路径的真实成功文案 |

## 11. 需一次纳入总计划的实质缺口

以下是本次已确认/已披露缺口的完整合并清单，不按文件拆成逐轮检查；非审查定级，不改变已有授权。

1. **权威追踪和全 V3 gate 覆盖**：接入 V3-0X/1.4/4.1、G1-G6、K01-K12、CX、分发包装及当前交付的状态；分别绑定历史限定证据、当前候选证据与验收义务，解决 C01/C02/C08/C12。
2. **Runtime 产品收尾**：正式分发/安装升级卸载边界、完整状态、任务影响确认、停止清理与浏览器独立生命周期；空闲策略明确，不擅自新增自启动。
3. **ContextEnvelope 与来源治理**：统一网页/媒体入口、稳定 hash/identity/evidence/capabilities、页面变化与跨代际失效；Draft/Item/sourceRef/schema 与公开 API 负例完整映射。
4. **视频到 Know**：从已发布语义产物显式提取、确认、本地持久化，保留时间/分P/证据；与 v1/V4 deferred 契约做版本化协调，禁止原始媒体进入知识库。
5. **草稿真实用户闭环**：提纯含义/输入范围、空正文拒绝、编辑自定义字段、取消后再次提取、保存后继续使用、旧草稿跨页/会话/重启策略和幂等失败恢复。
6. **Know 完整管理**：基础搜索、自定义字段、备注、来源证据详情、四排序、生命周期、普通删除和多窗口 revision 冲突；所有 UI 操作与持久化结果一一对应。
7. **来源精确反跳**：网页 anchor 和视频实际 seek/readback，多个 sourceRefs、错误/失效目标可恢复，不以打开 URL 计成功。
8. **导航与旧路径治理**：生产两域+辅助 Settings、旧 session/deep link/Workspace 可达性、无 Mock 假成功、双容器一致与四视口/键盘/离线；主操作不可只藏在默认折叠详情中而不验可达性。
9. **普通网页当前证据**：冻结真实样本和失败分母，同 candidate build 的读取、摘要、问答、引用反跳、内容变化、无正文，不复用 V1 日志冒充本轮结果。
10. **GC-B6AE 已披露义务**：§2 列出的全部 T 缺口、真实播放器、aggregate、预算/时间/多流/竞态/崩溃与版本变异，以及测试退出事实；先完成对应 gate，不由合同通过替代。
11. **B6/B7 与 C/D/E 剩余产品**：六源内容质量/独立 review/sentinel、C 全交互与证据概念图、D 五风格导出、E 集成；C0/D0/E0 仍须冻结，骨架不够执行。
12. **H/CX 定义和签署**：H的当前范围修订、六个 CX 的正式定义与 schema、最小5.1体验，最终稳定候选一次签署；独立语义评审、人类签署与本次盘点分开。
13. **V3-6 扩展 collector/oracle/finalization**：原12页+新增网页/Runtime/Know，不替换不拼接；加非媒体故障/真实重启、secret/cleanup/资源与候选字节绑定，明确缺任一家族即不通过。
14. **V3-7 与 closeout**：最终独立复算覆盖整个 Chat+Know，而非媒体限定声明；之后再执行项目复盘、流程改进与独立 closeout，不能用本盘点代替。
15. **版本化冲突统一处理**：capture延期、V4知识导入与V3显式保存、凭据/缓存生命周期、registry实际route、同视频图与知识图谱等由主协调统一裁定；所有旧字节/旧失败/旧编号留存，不暗改分母。

没有因“未找到证据”推导产品一定失败，也没有因“源码存在”推导通过。待确认项必须在总计划中成为有 owner、明确 oracle、输入、失败处置与证据输出的义务；本文件不替主协调生成批次卡或控制状态。

## 12. 本次验证记录

| 实际执行 | 结果 | 能证明什么 |
|---|---|---|
| `python3 -B scripts/verify_v3_execution_control.py` | exit 0；13 roadmap items；Stage B/B-6 | 当前 control 结构及其绑定的合同门禁可验证，不证明 roadmap 覆盖全部 PRD |
| `python3 -B scripts/verify_gc_b6ae_contracts.py` | exit 0；26 schemas、230 cases（69 positive/161 negative）、40 manifest files、frozen | 工具明确限定为 schema structure and supplied fixtures，不证明 product semantic behavior |

两项验证在写本文件前完成。本文件没有更改其冻结输入。未执行任何产品 E2E、单元全套、独立审查或人类验收，也未重算私有证据。

## 引用目标

[P]: /mnt/c/workspace/navia/docs/active/project/01-prd.md:3
[C]: /mnt/c/workspace/navia/docs/active/project/design/v3-chat-know-product-convergence.md:11
[D]: /mnt/c/workspace/navia/docs/active/project/design/v3-chat-know-development-plan.md:35
[A]: /mnt/c/workspace/navia/docs/active/project/design/v3-chat-know-acceptance-plan.md:9
[EC]: /mnt/c/workspace/navia/docs/active/project/design/v3-execution-control.json:13
[LASTPRODUCT]: /mnt/c/workspace/navia/docs/active/project/design/v3-execution-control.json:443
[SG]: /mnt/c/workspace/navia/docs/active/project/stage-gates/v3-media-companion.md:3
[RB]: /mnt/c/workspace/navia/docs/active/project/design/v3-post-wp-b-completion-rebaseline.md:12
[CP]: /mnt/c/workspace/navia/docs/active/project/design/v3-continuous-development-and-acceptance-plan.md:130
[READINESS]: /mnt/c/workspace/navia/docs/active/project/design/v3-chat-know-readiness-audit.md:77
[R14]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-1-page-session-baseline/v3-1.4-manual-companion-runtime/acceptance-plan.md:5
[R14AUDIT]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-1-page-session-baseline/v3-1.4-manual-companion-runtime/revalidation-audit-2026-10-08.md:9
[R14RESULT]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-1-page-session-baseline/v3-1.4-manual-companion-runtime/runs/v3-1.4-revalidation-20261008T030000Z/public/result.json:4
[COMPANION]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/companion.py:83
[SESSION]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/modules/companion/session.py:72
[RUNTIMEUI]: /mnt/c/workspace/navia/apps/chrome-extension/src/modules/knowledge_workspace/LocalRuntimeAccess.tsx:48
[INSTALLER]: /mnt/c/workspace/navia/services/local-runtime/scripts/install_navia_companion.py:20
[STOPAPI]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/app.py:991
[WEBCHAT]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/sidepanel/main.tsx:1809
[WEBREAD]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/sidepanel/main.tsx:3390
[K]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-4.1-chat-know/v3-4.1-acceptance-plan.md:5
[KDEV]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-4.1-chat-know/v3-4.1-development-plan.md:7
[KAUDIT]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-4.1-chat-know/v3-4.1-implementation-exit-audit.md:7
[KPRD]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-4.1-chat-know/v3-4.1-prd-spec-review.md:13
[KCLIENT]: /mnt/c/workspace/navia/apps/chrome-extension/src/runtimeClient.ts:2015
[KFLOW]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/sidepanel/main.tsx:1063
[KSTORE]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/modules/knowledge_v3/store.py:57
[KSCHEMA]: /mnt/c/workspace/navia/docs/active/project/contracts/v3_knowledge_workspace_v1.schema.json:6
[KTEST]: /mnt/c/workspace/navia/services/local-runtime/tests/test_v3_knowledge_workspace.py:39
[DRAFTUI]: /mnt/c/workspace/navia/apps/chrome-extension/src/modules/knowledge_workspace/KnowledgeDraftCard.tsx:20
[ITEMUI]: /mnt/c/workspace/navia/apps/chrome-extension/src/modules/knowledge_workspace/KnowledgeItemsPanel.tsx:20
[KJUMP]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/sidepanel/main.tsx:2742
[NAV]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/sidepanel/main.tsx:3037
[WORKSPACE]: /mnt/c/workspace/navia/apps/chrome-extension/entrypoints/workspace/main.tsx:49
[OLDADAPTER]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/modules/memory/data_service_adapter.py:517
[NEGREG]: /mnt/c/workspace/navia/docs/active/project/fixtures/v3-media-companion-contract-fixtures.json:421
[M2]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-2-media-acquisition/v3-2-acceptance-plan.md:13
[M3]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-3-vision-acceptance-plan.md:9
[M4]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-4-outline-taskstore-acceptance-plan.md:7
[M5]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-5-product-human-acceptance-plan.md:9
[M5H]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-5-product-human-acceptance-plan.md:43
[HRESULT]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-5-product-integration/v3-5-6-acceptance-result.md:16
[F]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-6-7-final-development-acceptance-plan.md:29
[QUALITY]: /mnt/c/workspace/navia/docs/active/project/04-acceptance-plan.md:2178
[WPACHECK]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-completion/wp-a-media-dependency-readiness-corrective-2026-10-19/80-codex-checkpoint.md:5
[WPBCHECK]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-completion/wp-b-final-acceptance-2026-10-21/00-final-report.md:3
[AEDELIVERY]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/00-decision.md:6
[AEVERIFY]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/03-verification.md:38
[AEMAP]: /mnt/c/workspace/navia/docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/01-t01-t28-map.md:25
[AEPACKET]: /mnt/c/workspace/navia/docs/active/project/design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md:21
[MEDIAEXPORT]: /mnt/c/workspace/navia/apps/chrome-extension/src/modules/media_companion/product/MediaWorkspaceShell.tsx:492
[EXPORTSERVICE]: /mnt/c/workspace/navia/services/local-runtime/navia_runtime/modules/media_companion/product_services.py:350
[CXREF]: /mnt/c/workspace/navia/docs/active/project/design/v3-chat-know-development-plan.md:53
