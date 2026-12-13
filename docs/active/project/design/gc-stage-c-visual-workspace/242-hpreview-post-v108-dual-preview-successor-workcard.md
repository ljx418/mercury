# H-PREVIEW：V108 后继双视频人工预览（ordinal 45 / postV108）接线工作卡

状态：离线只读盘点后的**实施工作卡**。不是准入、不是 PASS 声明、不含真实动作。来源：Orca task_18383db2a2a0；承接[双视频关键路径](../v3-dual-preview-delivery-critical-path.md)与其四项缺口。

坐标：V3 / Stage C / H-PREVIEW。V108 已消费（`actualExecutionStatus=HPREVIEW_V108_NO_GO`，`operationSlotSpent=true`、`localSlotSpent=true`、`retryAllowed=false`）。order-6 补充第 3 槽已闭合（`realTransportReached=true`、`dualPreviewDelivered=false`、`ownedRootRemoved=true`）。本卡只准备**一次新的双视频人工预览**的后继接线：不重放 V108，不新增产品入口／下载管道／HTML 生成器，order-6 诊断**不成为**产品依赖。

## 一、最短路线（结论）

复用现有 **postV107 分支**的全部静态检查、绑定与测试，但把"每个 ordinal 一组布尔开关"改为 **ordinal 驱动的后继描述查表**。这样 ordinal 45 是**数据变更**（两份控制 + 新记录），而不是第 83 处代码插入。

现状代价已量化：`postV107` 在 `qualify_post_v74_chromium.mjs` 出现 27 次、在 `bounded_human_preview_operation.mjs` 35 次、在 `lib/preview_v79_successor.mjs` 20 次，另加 Python 两张 ordinal 表（`MOUNTED_STANDING_PREDECESSORS`、`static_admission_key`）。照抄一条 postV108 布尔梯 = 82 处 JS + 2 处 Python 的同构插入，且每增一 ordinal 再付一次。

因此实现分两层：
1. **描述层（数据）**：新增一份"明确的后继范围"记录（控制 + Stage Packet 的新键），写明 ordinal=45、前驱=V108 计划/收尾、静态准入、pin proof、strict 资格、控制键。
2. **读取层（代码）**：3 个 JS + 2 个 Python 把 ordinal 梯换成查表，**对 ordinal ≤44 的既有断言逐条保持等价**（历史证据仍只与冻结记录对拍，不与当前树重算；唯一与当前树对拍的是**新**计划的 sourcePins）。

## 二、四条已核实事实（盘点结论）

### F1 资格入口的实际调用者

- 本地浏览器资格唯一入口：`scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs`（`--validate|--supervisor|--worker`）。`admission()` 只在 `control.nextClaudeCodeGate.status === "standing_local_qualification"` 且存在 `gate.standingLocalQualificationAdmission` 时进入 `standingLocalAdmission()`（该文件 :295-332）。
- 双视频唯一入口：`scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs` → `bounded_human_preview_operation.mjs`（不直接呼叫底层 runner）。
- 治理消费者：`scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py`（两份控制 + Stage Packet manifest）。
- **当前控制不可启动任何一条路径**：`nextClaudeCodeGate.status="offline_design_required"`，且 `gate.standingLocalQualificationAdmission` 与 `control.previewStandingAuthority` **均为 null**。这正是必须登记新后继范围的原因，而不是重发计划。
- 最新支持的后继分支：`lib/preview_v79_successor.mjs` 的 `readV107Successor`（ordinal 44，`isV107Successor`=ordinal 44，:436-456、:2427、:2546）。它产出的本地计划 `242-hpreview-v108-standing-local-plan.json`、双视频计划 `242-bounded-B-prelaunch-v108-reviewed.json`、静态准入 `242-hpreview-v108-dual-static-admission.json`、pin proof `242-hpreview-v108-execution-pin-proof.json`。**树内不存在 postV108 分支**（`grep V108 lib/preview_v79_successor.mjs` 无命中）。

### F2 后继入口只认可一种"浏览器资格收据"

- `operation.browserQualification` 必须是精确三键 `{plan, review, receipt}`（`bounded_human_preview_operation.mjs` :2262、:1327 `evaluateStandingDualAuthority`）。
- receipt 必须在 `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-<runId>/qualification.json`，schema `navia-hpreview-standing-local-receipt/v1`，并带同目录 `PAYLOAD_MANIFEST.sha256` 与 `browser-observer.json` + `BROWSER_OBSERVER.sha256`（`verifiedStandingBrowserObserver`，:1414）。
- **不被接受**：order-6 本地合成资格收据（`navia-order6-local-qualification-closeout/v1`，`242-hpreview-post-v108-order6-local-qualification-result.json`；其单次合成 Chromium 已消费且 `qualificationPassed=false`）、V66 路线收据（`navia-route-a-v66-chromium-supervisor/v1`）、严格合成 Provider 资格（那是 `strictSyntheticQualification`，属 Provider 端点，不属浏览器）。
- 结论：**"零数据本地浏览器" = standing-local 效果额度**（browser 1 / cookie 0 / provider 0 / publicMetadata 0 / sources [] / retries 0），必须由新的 envelope+approval 承载；不得用已消费的 order-6 合成资格顶替。

### F3 V108 的本地资格已被证明不可复用（新鲜度）

V108 standing-local plan 的 86 个 sourcePins 中 **5 个已与当前树不符**：

```
scripts/stage_b_b5_3/lib/extension_fixture.mjs
scripts/verify_v3_execution_control.py
scripts/verify_v3_stage_packet.py
scripts/test_verify_v3_execution_control.py
services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py
```

且扩展构建已变：当前 `apps/chrome-extension/chrome-mv3-unpacked/background.js` sha256 = `4244ab73…`，V108 记录为 `da01c234…`（V108 pin proof 的 `backgroundJsSha256`/`extensionManifestSha256` = `da01c234…`/`e0e64160…`）。

双视频侧 `prepareStandingDualPredecessor`（`lib/preview_local_standing_admission.mjs` :122-144）要求本地计划全部 pin 仍匹配、双 slot 递增、runId/authorizationId/rootBasename 全新、浏览器身份与构建挂载逐字段相同 → V108 收据在当前树下必然被拒。**必须新做一次同构建的 standing-local 资格（全新 plan/review/receipt 三键）**；"同构建"指本次后继内本地资格与双视频用同一构建，不是复用 V108 的构建。

### F4 现有尝试扣账的位置

- 唯一机器可检扣账存储：`previewAttemptStorePath()` = `~/.local/state/navia-hpreview-attempts`（`lib/preview_operation_custody.mjs` :11-13），身份由 `ROUTE_A_ATTEMPT_STORE_IDENTITY` 固定（`bounded_human_preview_operation.mjs` :905，`{dev:2096, ino:106719, uid:1000}`）。本地资格入口与双视频操作器**共用**该存储（`claimPreviewAuthorityEnvelope` → `claimPreviewAttempt`，`lib/preview_authority_envelope.mjs` :83-100）。
- **持久链接**：该函数在任何外部效果之前占用四槽——`hpreview-envelope-<decisionId>-total-<slot>`、`<effect>-<effectSlot>`、`<after-previousCloseoutSha256>`，加运行身份。其中 `after-…` 的键是**本地资格收据的 sha256**，于是"零数据本地浏览器 → 双视频"成为同一存储内的持久链接：同一收据无法支撑第二次双视频启动（`claimPreviewAttempt` 拒绝重复 runSha256/authorizationSha256）。
- **要避免的形态**：order-6 补充通道每次另立 docs 侧账本（`navia-order6-real-transport-debit/v2`，按 packageId 计数，`242-hpreview-order6-*-live-debit.json`）；且 `verify_v3_execution_control.py` 只核对 `validationPackages.order6TransportDiagnostic` 的字面 dict 与时钟，**从不核对 maximumStarts 是否已被消费**（:8674-8680）。双视频不得复制这套 ledger。

## 三、固定的两份授权（精确）

1. **双视频**：USER 一次性验收授权 `docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json`，sha256 `73d6467d43326d4f6269b3d8f037bbbb0fe6a450ca0edef9dcfcb6f7b15d503c`，包 `validationPackages.dualHumanPreview` = `{maximumStarts:1, sourceOrder:[5,6], order5CompleteRequired:true, providerRequestsMaximumPerSource:8, order5GraphMaximum:1, order6GraphMaximum:0, retryBudget:0}`；`effectiveExpiryUtcCeiling` 2027-01-11T16:00:00Z；`activatesAnyOperation=false`。
   映射到新 envelope 的 `allowedEffects.dualPreview`（与 V108 envelope 同值）：browser 1 / cookie 1 / provider 16 / publicMetadata 2 / sources `[{order:5,bvid:BV1HTbi6LERi,mode:full,requests:8,graph:1},{order:6,bvid:BV1qM9fB8Eb2,mode:core,requests:8,graph:0}]` / retries 0。order-5 图谱 ≤1 且**计入其 8 次请求**；order-6 图谱 0；不重试、不替换。
2. **零数据本地浏览器**：同一 USER 决策下的 standing-local 效果额度，由**新的** `navia-preview-standing-user-decision/v1` + `navia-preview-authority-envelope/v1` 承载，`maximumStarts={total:2, localQualification:1, dualPreview:1}`，`allowedEffects.localQualification` = browser 1 / cookie 0 / provider 0 / publicMetadata 0 / sources [] / retries 0；窗口须落在 30 天授权上限内、且 session−now ≤ 30 分钟。
   **不得复用** V108 的 envelope/approval（`242-hpreview-v108-execution-envelope.json` / `242-hpreview-v108-execution-user-decision.json`，`decision_421f20d72bde87dea1606a0d0e151389`，窗口 2026-12-11 已过期、两槽均已消费）。

## 四、扣账复用方案（单一存储，不另立 ledger）

- 只用 attempt store。新 envelope 产生新 `decisionId` → 新槽位命名空间。
- 启动前（任何外部效果之前）：
  - 本地资格：`qualify_post_v74_chromium.mjs` 的 `claimPreviewAuthorityEnvelope` 占用 `total-1`、`localQualification-1`、`after-<V108 收尾 sha256>`；
  - 双视频：`admitBoundedPreviewAttempt`（:955）→ `claimPreviewAuthorityEnvelope` 占用 `total-2`、`dualPreview-1`、`after-<新本地收据 sha256>`。
- 效果上限只写进 envelope/approval 与计划的 `authority`/`limits`，**不新增 `*-debit.json` 计数文件**；需要人类可读记录时由计划/复核/收尾派生，不作独立计数权威。
- 因 `dualHumanPreview.maximumStarts=1` 无机器强制，**唯一真实强制点是 attempt store 的 `after-<本地收据 sha>` 槽**：一次本地资格 + 一次双视频，同一 envelope、同一条 dispatch 链。

## 五、最小文件清单

### A. 新增记录（文档，一次登记；非源码）

| 路径 | 用途 |
| --- | --- |
| `docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v108-combined-admission-request.md` | 后继范围说明（USER 面 scope 请求） |
| `…/242-hpreview-post-v108-combined-approval.json` | scope 批准（镜像 post-v107 形状：scope / predecessorCloseout / strictSyntheticQualification / offlineExternalActionsAllowed=false / activatesAnyOperation=false / conditionalExecutionApproved=true / finalIndependentReviewRequired=true） |
| `…/242-hpreview-v109-execution-intent.json` | schema `navia-hpreview-v108-successor-intent/v1`；`previous` 指向 V108 一代（plan / review / controller / terminal / terminalManifest / localQualification / browserObserver / closeout）；`buildReview` 指向 V109 build review；`local` 与 `dual` 两个 target |
| `…/242-hpreview-v109-build-review.json` | 本次构建/来源复核（pin 当前字节） |
| `…/242-hpreview-v109-execution-user-decision.json` | USER 决策记录（navia-preview-standing-user-decision/v1） |
| `…/242-hpreview-v109-execution-envelope.json` | envelope（navia-preview-authority-envelope/v1，新 decisionId） |
| `…/242-hpreview-v109-standing-local-plan.json` | 本地资格计划（navia-hpreview-standing-local-plan/v1，slot 1 / effectSlot 1，previousCloseoutSha256 = V108 收尾 sha） |
| `…/242-hpreview-v109-standing-local-review.json` | navia-hpreview-standing-local-review/v1，`IMPLEMENTATION_REVIEW_PASS` |
| `…/242-hpreview-v109-execution-pin-proof.json` | schema `navia-hpreview-v109-execution-pin-proof/v1`，approvalSha256 = 新 scope sha |
| `…/242-hpreview-v109-dual-static-admission.json` + `…-dual-static-projection.json` | 静态准入与规范投影（ordinal 45 → `navia-hpreview-v109-dual-static-projection/v1`） |
| `…/242-bounded-B-prelaunch-v109-reviewed.json` + `…-v109-independent-review.json` | 双视频计划与独立复核 |
| `…/242-hpreview-v109-execution-closeout.json` | 运行后收尾（对照 V108 收尾形状） |
| `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-<newRunId>/{qualification.json, PAYLOAD_MANIFEST.sha256, browser-observer.json, BROWSER_OBSERVER.sha256}` | 本地资格收据四件套（运行时产出） |

### B. 两份控制（仅下列键）

`docs/active/project/design/v3-execution-control.json`：`v108PreviewCloseout`、`postV108AdmissionApproval`、`v108SnapshotPinProof`、`v108StrictQualification`、`previewStandingAuthority={envelope,approval}`、`nextClaudeCodeGate.{status="standing_local_qualification", kind, standingLocalQualificationAdmission={plan,review,previousPlan,postV79Admission,postV108StaticAdmission}, browserObserver, browserMaximum=1, 其余效果=0}`、`coordinate.state`。
`docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json`：同名键 + 重算 `PAYLOAD_MANIFEST.sha256`。

### C. Harness 源码（唯一写入包，5 个文件）

```
scripts/stage_b_b5_3/lib/preview_v79_successor.mjs
scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs
scripts/stage_b_b5_3/bounded_human_preview_operation.mjs
scripts/verify_v3_execution_control.py
scripts/verify_v3_stage_packet.py
```

产品源码、扩展源码、`lib/human_preview.mjs`、`lib/preview_desktop_delivery.mjs`、Runtime 与 `services/local-runtime/**` **不改**；不新增入口、下载管道、HTML 生成器或采集系统。

### D. 测试（随各自文件所有者）

```
scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs
scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs
scripts/test_verify_v3_execution_control.py
```

### E. 明确不在范围

`services/local-runtime/**`（含 `yt_dlp.py`、`selected_download.py`、`order6_diagnostic.py`、`coordinator.py`、`processing_handoff.py`）、`apps/chrome-extension/**`、`scripts/stage_b_b5_3/order6_transport_diagnostic.mjs`、`scripts/stage_b_b5_3/order6_local_qualification.py`、公共合同与契约目录、order-6 补充额度与其 debit 账本。

## 六、正 / 负测试清单

**正例（必须通过）**

1. 全新 ordinal 45 后继身份在两份控制与 Stage Packet 一致时被接受：standing-local plan（slot 1 / effectSlot 1）+ 全新 review + 新 envelope/approval → `validate_standing_local_gate` 通过。
2. 双视频计划 `authoritySpend={envelope,approval,slot:2,effectSlot:1}` 与 `browserQualification={plan,review,receipt}` 三键齐全 → `evaluateStandingDualAuthority` 得到 predecessor（= 新本地收据 sha256）。
3. 新本地收据被 attempt store 证明：`previewAuthorityClaimMatches` 对 `total-1` / `localQualification-1` / `after-<V108 收尾 sha>` 三槽与运行身份全部为真。
4. 静态准入与 pin proof 绑定：静态投影（剔除 `browserQualification`/`browserObserver`/`postV108StaticAdmission` 后的规范字节）与 `dual_static_projection(ordinal=45)` 一致；pin proof 的 `approvalSha256` = 新 scope sha；`executionPinsSha256` = 64 个执行 pin 的规范摘要；`sourcePinCount` 与计划一致。
5. strict 合成资格**原样复用**（`docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-v107-strict-synthetic-20261211T074157Z/qualification.json`，sha256 `5a5c6bb2ff4c903d416a6805e44af4ad9aa544b118b461839ba41889a7baa911`），不重新取证、不改字节。
6. 预算逐字段相等：order-5 ≤8 请求、图谱 ≤1（计入 8）；order-6 ≤8 请求、图谱 0；provider 合计 ≤16；cookie ≤1；browser ≤1；publicMetadata ≤2；retries 0；计划 `limits` 与 envelope `allowedEffects.dualPreview` 完全一致。
7. 两份控制 + Stage Packet 三方一致，两个治理校验器退出 0。
8. 本次构建的 extension/background 摘要与挂载身份在本地计划、双视频计划、pin proof 三处一致（同构建）。

**负例（必须拒绝，且零外部效果）**

1. **旧身份重放**：V108 的 plan / 收据 / root / runId / authorizationId 任一被用作新后继 → 拒绝。
2. **错前驱**：`previousPlan` 指向 V107 或非 V108 的计划 → 拒绝。
3. **收据形状不对**：用 `navia-order6-local-qualification-closeout/v1` 或 V66 收据充当 `browserQualification.receipt` → 拒绝。
4. **pin 漂移**：任一 sourcePin 与当前树不符（含 F3 列出的 5 个已漂移文件）→ 拒绝（V108 本地收据当前必被此例拒）。
5. **扣账重复**：同一 envelope 的 `total-1`/`localQualification-1` 已占用 → `slot_spent`；同一本地收据 sha 支撑第二次双视频 → `slot_spent`；同一 runId/authorizationId 二次 claim → 拒绝；部分预留一律视为已消费，不退款。
6. **窗口越界**：now 早于 notBefore / 晚于 latestStart / session-cleanup-delete 顺序错 / session−now > 30 分钟 → `window_closed`。
7. **前驱未证**：`previousCloseoutVerified=false` 或前驱收尾 sha 不符 → `previous_closeout_unknown`。
8. **静态准入不一致**：`gate.postV108StaticAdmission` ≠ `operation.postV108StaticAdmission` ≠ 包内同名键 → 拒绝。
9. **观察者/清理不闭合**：browser-observer 非 verified、缺 PAYLOAD_MANIFEST 或 BROWSER_OBSERVER → 拒绝。
10. **预算漂移**：order-6 图谱 ≥1、order-5 请求 >8、重试 >0、cookie >1 → 拒绝。

## 七、顺序与停止条件

1. 离线实现 C 组（5 个文件，行为对 ordinal ≤44 等价）+ D 组定向测试 → 独立非贡献者复核最终字节 → 冻结。
2. 冻结后写 A 组记录（含新 envelope/approval 与 plan/review）→ 两份控制与 Stage Packet 一致 → 治理校验器通过。
3. 一次本地浏览器资格（standing-local，零数据）→ 收据四件套与 attempt store 扣账闭合。
4. 仅当第 3 步收据全绿、且 order-6 通道的真实传输/退出/清理已由既有 slot03 收据闭合（`realTransportReached=true`、`ownedRootRemoved=true`）时，推进**一次**双视频运行。
5. 失败时发布真实停止点；不重试、不替换凭据/模型/来源、不复用旧根、不重放 V108。诊断结论不得写成预览通过字段。
6. 双视频同次交付 `lib/preview_desktop_delivery.mjs` 已有的中文 HTML、C0–C4、脱敏截图与清理证明；`dualPreviewDelivered` 由预览自己的终态与截图证明，不由诊断收据复制。

## 八、不扩大声明

本卡不新增 Stage B/B6/B7、Stage C 正式出门、D/E、V3-6/7 的任何义务；H-PREVIEW 也不是这些的替代。order-6 取证额度（累计 15 次，已用 3 次）与双视频包**互不替代**，诊断不成为产品依赖。
