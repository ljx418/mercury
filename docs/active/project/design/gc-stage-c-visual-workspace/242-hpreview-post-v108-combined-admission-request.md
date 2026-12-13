# V108 后继：离线接线与条件执行合并申请（ordinal 45 / postV108）

**本代命名**：本包产出的后继代为 **V109**。`isV107Successor`（ordinal 44）产出 V108，故 ordinal 45 的后继兄弟实现名为 `isV108Successor` / `readV108Successor` / `readClosedV108PreviewBasis`，记录文件前缀为 `242-hpreview-v109-*`，静态准入控制键为 `postV108StaticAdmission`。工作卡 §A 的命名与此一致，无 off-by-one。

状态：待登记，未授权实施或启动。坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。
前序：[V108 收尾](242-hpreview-v108-execution-closeout.json)，SHA-256 `2733c78981a702378b4482457ebc0384be3a3c005e19d62cee40fd903a24f4f5`，`operationSlotSpent=true`、`localSlotSpent=true`、`retryAllowed=false`。V108 的原始收据、扣账和根不重放、不改写；order-6 补充第 3 槽已闭合（`realTransportReached=true`、`ownedRootRemoved=true`、`dualPreviewDelivered=false`），其额度与双视频包互不替代。
来源：[双视频关键路径](../v3-dual-preview-delivery-critical-path.md) 与[接线工作卡](242-hpreview-post-v108-dual-preview-successor-workcard.md)（工作卡为只读盘点产物，其改动量与跨代重构**未冻结**，见下节偏差说明）。

## 一、离线范围及验收

| 组 | 唯一写入范围（相对仓库根） | 定向验收 |
| --- | --- | --- |
| A：后继身份 | `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs`、`scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs`（**仅加性扩展**，见下节） | 新增 ordinal 45 的后继兄弟分支：`readClosedV108PreviewBasis`、`readV108Successor`、`readV108SnapshotPinProof`、`v108ExecutionPinsMatch`、`readV108StrictQualification`、`v108ControlMatches`、`v108LocalPlanPinsMatch`、`isV108Successor`；并接线三处**分派点**：`isMountedStandingSuccessor`（加入 `isV108Successor`）、`mountedStandingPrevious`（ordinal 45 → V108 前驱）、`readV79Successor`（`postV108` 提前返回）。对 ordinal ≤44 的既有断言**逐条保持等价**：既有代际的常量、判定与绑定一律不改写、不重排。 |
| B：资格入口 | `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` | `standingLocalAdmission()` 与 `admission()` 接受 ordinal 45 的后继范围；本地资格三键（plan / review / receipt）形状与 `navia-hpreview-standing-local-receipt/v1` 一致；浏览器效果额度上限为 browser 1 / cookie 0 / provider 0 / publicMetadata 0 / sources [] / retries 0。既有代际的字节上限与准入判定不变。 |
| C：双视频操作器 | `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | `operation.browserQualification` 仍必须是精确三键 `{plan, review, receipt}`；`evaluateStandingDualAuthority` 在 ordinal 45 上得到前驱＝新本地收据的 sha256；`postV108StaticAdmission` 与包内同名键一致；order 5 ≤8 请求且唯一图谱计入 8、order 6 ≤8 请求且图谱 0、provider 合计 ≤16、cookie ≤1、browser ≤1、publicMetadata ≤2、retries 0。**新 envelope / approval / decision 必须记录迁移后的真实操作者角色并按 path + SHA-256 绑定 `postV108OperatorRoleMigration`**（见「操作者署名与冒用防护」）。**并执行 C1 观测性修正**（见下节）。不新增入口、下载管道、HTML 生成器或采集系统。 |
| D：两份治理校验 | `scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` | 两份控制与 Stage Packet 的新键一致；`python3 -B scripts/verify_v3_execution_control.py` 与 `python3 -B scripts/verify_v3_stage_packet.py` 均退出 0。既有代际的校验分支不被放宽或删除。**本代须增量扩展的 ordinal 表逐处列明**（不是跨代重构）：`MOUNTED_STANDING_PREDECESSORS[45]`、`STATIC_DUAL_ORDINALS` 增 45、`static_admission_key(45) == "postV108StaticAdmission"`、`read_static_admission` 的 path 绑定（`242-hpreview-v109-dual-static-admission.json`）、最终候选文件名绑定（`242-hpreview-v109-dual-static-projection.json`、`242-bounded-B-prelaunch-v109*.json`）、双视频 strict 资格分支改取 `v108StrictQualification`（= V108 收尾 strictSyntheticQualification，SHA-256 `5a5c6bb2…`）而非 ordinal 45 静默回落 `v99StrictQualification`。 |
| E：定向测试 | `scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs`、`scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs`、`scripts/test_verify_v3_execution_control.py`、`scripts/tests/test_verify_v3_stage_packet.py` | 正例：全新 ordinal 45 身份在两份控制与 Stage Packet 一致时被接受；预算逐字段相等；静态准入与 pin proof 绑定；strict 合成资格原样复用；两份校验器退出 0。负例：旧身份重放、错前驱、收据形状不对、pin 漂移、扣账重复、窗口越界、前驱未证、静态准入不一致、观察者/清理不闭合、预算漂移——各自拒绝且**零外部效果**。 |

控制登记只涉及 `docs/active/project/design/v3-execution-control.json`、`docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json` 及该包 `PAYLOAD_MANIFEST.sha256`，以及本包必要的计划、审批、复核、冻结和终态材料。Runtime、浏览器桥接入口、`lib/human_preview.mjs`、`lib/preview_desktop_delivery.mjs`、公开产品合同、图谱提示词、请求上限与验收阈值不变。

### C1 观测性修正：order-6 首拒必须携带可判别事实

V108 的公开 order-6 拒收收据（`navia-hpreview-order6-refusal/v2`）只保留 producer 拒收的三元组 `{stage, outcome, refusal}`，把生产者自己已经算出的**分阶段结果与净化观测**（`descriptorState`、`lastObservationPhase`、`exceptionFamily`、`causeClass`、`enteredCount`、`completedCount`、`transport`）全部丢弃。结果是：order-6 首拒只留下 `pending_proof_observation_absent` 这个**不可再分的名字**，公开层无法判断它是「没有观测到写入」还是「写入了但观测读不到」，而这正是本次要继续推进的唯一未知量。同一份事实其实已经存在于私有的二级源资格记录里（`secondaryQualification.diagnostic`），只是没有投影到公开收据。

本包在组 C 内做一处**纯投影**修正，不改判定、不改资格、不改预算、不改产品源码：

- 公开 order-6 拒收收据升为 `navia-hpreview-order6-refusal/v3`，在既有 `stage` / `category` / `qualificationEvidence` / `producerRefusal{stage,outcome,refusal}` 之外，追加 `producerRefusal.stages`（SOURCE_PRODUCER_STAGES 的逐阶段 `{outcome, refusal}`）与 `producerRefusal.observation`（生产者已净化的观测块）。
- 追加内容**只来自**本次运行自身的二级源资格记录，逐字段按既有键集与取值域校验；不合格即拒绝发布该收据（fail-closed），不得回退为旧的三元组形态。
- 私有材料、Cookie、凭据、原始媒体与未净化载荷仍不得进入公开收据；投影面与 order-5 已在公开终端里发布的 `primarySourceAttribution.diagnostic` 保持同一形状与同一净化来源。
- 旧形状（v1 / v2）继续被接受与校验，既有代际与既有收据的字节不改写；本修正只影响本包之后新发布的 order-6 拒收收据。

本修正**不**声称知道 order-6 的真实成因，也不改变任何失败分类码；它只保证下一次首拒能一次性带出可判别事实，使「同一签名再失败」时能够直接进入因果分类，而不是再次得到一个无判别力的名字。

### 与工作卡草案的偏差（明确记录）

工作卡 §一建议把「每 ordinal 一组布尔开关」改成 ordinal 驱动的查表重构。本包**不采用**该跨代重构，改为**纯增量的 postV108 兄弟分支**：既有 `postV107` 及其以前的分支、判定、绑定与常量一律不动，只新增 ordinal 45 所需的同名兄弟实现。

理由：工作卡是只读盘点产物，其改动量与跨代重构**未被冻结**；本次交接明确要求「优先最小生产入口和旧代等价」。纯增量实现的旧代等价性是**结构上可证的**（旧分支字节不变、既有断言一字不改），而查表重构必须逐条重新证明 44 代等价，回归面大得多。本包对工作卡的其余要求（文件清单、正负测试清单、顺序与停止条件、不扩大声明）逐条继承。

### 操作者角色迁移

冻结记录中的真实操作者仍写 `Codex`，**不改写、不冒用**。本次 USER 交接把主控与真实操作角色显式迁移到本会话的 ClaudeCode 主控（"Navia-ClaudeCode主控"），原 Codex 会话不再并行写入、操作或监督。迁移不是外部权限扩大：当前门仍为 `offline_design_required`、所有外部动作预算为零，且外部动作仍受既有 USER 授权与新 envelope 约束。迁移记录见 [操作者角色迁移](242-hpreview-post-v108-operator-role-migration.json)，须经独立非贡献者复核后由治理校验器按 path + SHA-256 绑定；未绑定即视为未迁移，本包停在离线范围。

### 登记时的门字段与操作者归属（显式决定）

独立复核要求在两种登记写法中作出显式选择。本包取**有界接受**（第二项）：既不保留 `owner == "Codex"` 这个已经不真实的标签，也不把检查放宽为接受任意字符串。

- 登记时 `nextClaudeCodeGate.owner` 写 **`"ClaudeCode"`**（即本次 USER 交接指定的主控角色）。
- 两份校验器的 `owner` 检查改为**有界接受**：仅当控制中**存在**按 path + SHA-256 绑定的 `postV108OperatorRoleMigration` 键，且该记录逐项成立时，才接受 `owner == "ClaudeCode"`；除此之外**仍只接受** `"Codex"`。既有分支的语义不放宽为「任意 owner」。
- 该迁移记录必须成立的不变量（两处校验都逐项断言）：`externalActionsAllowed == false`、`stagePass == false`、`formalStagePassClaimed == false`、`frozenRecordsUnchanged == true`、`requiresIndependentReview == true`、`approvedBy == "user"`、`migrationKind == "explicit_role_migration"`。
- 登记时 `allowedProductFiles == []` 且 `productSourceChangesAllowed == false`：**产品源码冻结**。治理校验器为新 profile 增一条**显式的 product-frozen 分支**（旧分支一字不动），使「声明产品冻结」既可通过又被强制。
- 登记时 `allowedHarnessFiles` 恰为组 A/B/C 的**四个**文件（`preview_v79_successor.mjs`、`preview_authority_envelope.mjs`、`qualify_post_v74_chromium.mjs`、`bounded_human_preview_operation.mjs`），`harnessSourceChangesAllowed == true`。治理校验器的 `harness_files` 表为新 key **显式登记这四个文件**（旧 key 条目一字不动），使离线实现范围在机器上可检，而不是靠空表默认值。共享 envelope 校验器的加性扩展理由见下节。
- `allowedTestFiles` 恰为组 E 的四个测试文件；`allowedGovernanceFiles` 恰为两份校验器、两份控制、Stage Packet `stage-control.json` 与其 `PAYLOAD_MANIFEST.sha256`。
- 所有外部动作预算（provider / graph / cookie / browser / publicMetadata / userMediaTasks / downloads / retry / reserve）**仍为零**；`consumedOperation` 仍指向已消费的 V108 身份（`gc-b6b-20261211T114235Z`，`retryAllowed=false`），不复活、不退款。

### 操作者署名与冒用防护

两份仍然有效的 USER 授权（`docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json`、`docs/active/project/design/v3-order6-five-additional-diagnostics-2026-12-13.json`）写着 `realOperator: "Codex"`。**这两份冻结授权保持原字节不改写**（改写活授权本身是污染）。为避免本包以 Codex 的授权链发起真实动作却署他人之名，本包要求：

- 新的 `navia-preview-standing-user-decision/v1` 与 `navia-preview-authority-envelope/v1` **必须记录迁移后的真实操作者角色**（`operatorRole`），并按 path + SHA-256 **绑定 `postV108OperatorRoleMigration`**。
- 两份校验器与双视频操作器对该字段做一致性检查：**操作者字段发生变化时，必须存在绑定迁移记录**；缺绑定即拒绝该 envelope/decision，冒用 Codex 身份在机器上不可通过。
- 旧代际的 envelope/decision 没有这两个字段，旧分支的精确等值断言**一字不改**；新字段只在 ordinal 45 的分支上被要求。

### 继承基线与本包修正

### 共享 envelope 校验器的加性扩展与继承源（显式决定）

本包需要两处**事先声明**的边界扩展，二者都不改变既有代际的判定结果，也都不新增外部动作：

1. **共享 envelope 校验器的加性扩展**：`scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs` 加入本包 `allowedHarnessFiles`（共四个文件）。扩展内容只有一处：envelope 与 decision **可选**携带 `operatorRole` 与 `operatorRoleMigration` 两个键，二者**同在或同无**；存在时 `operatorRole` 必须是非空字符串，`operatorRoleMigration` 必须精确为 `{path, sha256}` 两键且 sha256 为 64 位十六进制。旧代际的 envelope/decision 不含这两个键，其接受与拒绝结论逐条不变（键集合断言仍为精确等值，只是允许这一组可选键整体缺席）。本包的 `readV108Successor` 与两份治理校验器再在这两个键上追加「必须等于迁移记录绑定值」的检查，因此冒用 Codex 身份在机器上不可通过，而旧代际不被放宽。
2. **继承源（inherited source）**：工作树中 `services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py` 与 `scripts/stage_b_b5_3/lib/extension_fixture.mjs` 的当前字节**不属于本包**——它们由已闭合的 order-6 补充取证线产生，并被该线的计划记录逐字节绑定（`242-hpreview-order6-supplement-03-live-plan.json` 的 `sourcePins`）。本包**不改写、不重新实现、不声明**这两处源码；V109 构建复核按那条已闭合记录原样绑定其 pin。机器校验要求：新复核 pin **等于**该已闭合记录里的同一路径 pin，且**等于**磁盘当前字节。除这两条路径与本包登记的写入路径外，其余历史 pin 一律保持旧值不变——「未登记不得改源」的不变量因此仍然在可执行层面成立，而不是靠放宽断言成立。
3. **strict 合成资格的原样复用语义**：沿用 V107 那一代的冻结合成收据（`hpreview-v107-strict-synthetic-20261211T074157Z/qualification.json`，SHA-256 `5a5c6bb2…`），**不重新取证、不新增 Provider 额度**。该收据的新鲜性基准仍以它自己那一代的前序收尾（V106）为准；本代只校验三件事：控制键 `v108StrictQualification` 与前代控制键 `v107StrictQualification` **指向同一份收据**；收据的 `sourceSha256` 等于本代构建复核对该提示词文件的 pin；收据的完成时间早于本代本地资格开始时间。复用**不**构成对任何失败成因的推断，也不放宽任何失败分类码。

### 继承基线与本包修正

定向测试的继承基线（2026-12-13 只读实测，本包开始前）：`post_v74_qualification.node-test.mjs` 56 项 / 39 通过 / **17 失败**；`bounded_human_preview_operation.node-test.mjs` 206 项 / 205 通过 / 1 失败（退出 0）。17 项失败的因果分类已核实，**不是**本包引入：

- 15 项为「qualifier reads pinned sources of …」的**字节上限漂移**：共享 owner 文件（`preview_v79_successor.mjs` 现 286,038 B、`verify_v3_execution_control.py` 现 702,167 B）超过旧代际冻结的上限。旧代际上限是**冻结事实**，本包不改写旧代上限；ordinal 45 另立与当前字节相称的新上限。
- 2 项为 `isMountedStandingSuccessor(frame(44)) === false` 这类**过期负向守卫**（V107 接线后 ordinal 44 已是挂载后继）。本包在组 E 的测试文件内把它更新为与事实一致的断言，并新增 ordinal 45 的正负用例。

本包**不得**把上述 17 项记为通过，也不得用「本包通过」掩盖它们。

## 二、同一次审批下的条件执行

离线步骤外部预算全部为零。只有以下条件同时具备，才启用新的执行窗口：用户已批准本包的条件执行；最终实际字节、静态生产准入正负对照和独立复核都通过；新身份、新根、有效时限、原预算和耐久扣账已绑定；两份控制验证通过。若缺失，不启动、不扣账。

- **双视频**：USER 一次性验收授权 `docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json`，SHA-256 `73d6467d43326d4f6269b3d8f037bbbb0fe6a450ca0edef9dcfcb6f7b15d503c`，包 `validationPackages.dualHumanPreview` = `{maximumStarts:1, sourceOrder:[5,6], order5CompleteRequired:true, providerRequestsMaximumPerSource:8, order5GraphMaximum:1, order6GraphMaximum:0, retryBudget:0}`。映射到新 envelope 的 `allowedEffects.dualPreview`：browser 1 / cookie 1 / provider 16 / publicMetadata 2 / sources `[{order:5,bvid:BV1HTbi6LERi,mode:full,requests:8,graph:1},{order:6,bvid:BV1qM9fB8Eb2,mode:core,requests:8,graph:0}]` / retries 0。order-5 图谱 ≤1 且**计入其 8 次请求**；order-6 图谱 0；不重试、不替换。
- **零数据本地浏览器**：由**新的** `navia-preview-standing-user-decision/v1` + `navia-preview-authority-envelope/v1` 承载，`maximumStarts={total:2, localQualification:1, dualPreview:1}`，`allowedEffects.localQualification` = browser 1 / cookie 0 / provider 0 / publicMetadata 0 / sources [] / retries 0；窗口须落在 30 天授权上限内、且 session−now ≤ 30 分钟。**不得复用** V108 的 envelope/approval（窗口已过期、两槽均已消费），也不得用已消费的 order-6 合成资格收据顶替。
- **strict 合成资格**：原样复用 `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-v107-strict-synthetic-20261211T074157Z/qualification.json`，SHA-256 `5a5c6bb2ff4c903d416a6805e44af4ad9aa544b118b461839ba41889a7baa911`，不重新取证、不改字节；额外 strict 探针预算为零，不匹配就停，不临时扩大授权。
- **扣账**：只使用 `previewAttemptStorePath()` 的既有耐久存储，不新增 `*-debit.json` 计数文件。本地资格占用 `total-1`、`localQualification-1`、`after-<V108 收尾 sha256>`；双视频占用 `total-2`、`dualPreview-1`、`after-<新本地收据 sha256>`。同一收据无法支撑第二次双视频启动；部分预留一律视为已消费，不退款。

最多一次全新断网同构建自有静音 Chromium 资格，不接触 Cookie、真实网页或 Provider；实际退出与自有清理通过后，最多一次顺序双视频真实运行。只读取一次用户授权的 Cookie 来源，不复用旧暂存凭据；保持原锁定 Provider。order 5 完整视图含一次图谱通过后才启动 order 6 核心视图。置前或出现可见窗口前告知，只操作自有窗口，无需人工现场确认。

终点为同次中文 HTML、C0–C4、脱敏截图、请求对账和清理证明，供异步人工审阅。失败只交付该次首拒和确定事实，不拼接历史材料；H-PREVIEW 不代替 Stage C 正式出门或 V3 完成。

## 三、启动前引用

下表是**登记时的字节快照**，用于说明起点；本包实现后这些文件必然改变，因此机器校验一律以构建复核的 `sourcePins` 与执行 pin proof 为准，不得拿本表当冻结事实。表中 `preview_v79_successor.mjs`、`verify_v3_execution_control.py`、`verify_v3_stage_packet.py` 三项的字节**已含登记前落地的 ordinal 45 骨架改动**（V108 收尾常量与 ordinal 45 分支入口），因此它们与 V108 代构建复核里的同名 pin 不同；该差异是登记前既成事实，不属于本包实现范围，也不构成对历史 pin 的改写。

| 文件 | 当前 SHA-256 |
| --- | --- |
| `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs` | `0de05566a7acee19c3a781ac560183a9ba7dc38cb540801e161bdc773064ff43` |
| `scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs` | `e6613c46d4db1d9ad08950f26e2610743881a6f1e1958cf142cb1c72253d0a5a` |
| `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` | `ceac1f5979697857dbcd900b62327d342145dccac8e08104f4ef40bf6810d8ab` |
| `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | `9bc12b0769c06d2e987c025e595a5c29766decb98f6de0b7df9d8b16c493342d` |
| `scripts/verify_v3_execution_control.py` | `359fc3cc35bd0d3ba08ff09499dfc1ddeb765d3cc1e5c746906fe1eb4d10350a` |
| `scripts/verify_v3_stage_packet.py` | `c01e7c3e148ce43326f3886e0649be24f8bbea533c91069f905283f6e0fe00db` |
| `scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs` | `23a89d48766bbaf1e72c01f89eab302aee46c2979e3b6f3bce2d2da042a3124b` |
| `scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs` | `2d663721355ecbf19c2d5b3c54dc36546eeec7c37ce650621027d9b6c3efdac1` |
| `scripts/test_verify_v3_execution_control.py` | `41ecf46a94bfc392868093c257453f9de909089a137c71b6744bfcb73405d0e1` |
| `scripts/tests/test_verify_v3_stage_packet.py` | `ec94fe2377a11efeaa849a66230e279b079d77966c4b2c3dc827138600ea337a` |

## 四、明确不在范围

`services/local-runtime/**`、`apps/chrome-extension/**`、`scripts/stage_b_b5_3/order6_transport_diagnostic.mjs`、`scripts/stage_b_b5_3/order6_local_qualification.py`、`lib/human_preview.mjs`、`lib/preview_desktop_delivery.mjs`、公共合同与契约目录、order-6 补充额度与其 debit 账本、本包新记录之外的任何历史冻结记录。

本包不新增 Stage B/B6/B7、Stage C 正式出门、Stage D 导出、Stage E/H01–H10、V3-6 的 12 场景、V3-7 独立审计的任何义务；H-PREVIEW 也不是这些的替代。
