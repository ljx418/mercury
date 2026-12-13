# 完整媒体人工窗口：full_primary_core_secondary 离线集成结果（ClaudeCode 实现）

Task: task_9f9b68f49ace / dispatch ctx_34c95efbca16
设计依据: 242-full-media-integration-plan.md（Epicurus DESIGN_READY）
工卡: 242-full-media-integration-implementation.md；范围: 242-full-media-offline-scope.json

本卡是**同一交付目标内的实现交回**，不是独立审查、不是人类PASS、不是StageC/B/V3通过。
本卡零真实浏览器/网络/Provider/Cookie/媒体/图谱/授权消费；USER的未来B graph1未在本卡消费。

## 1. 实际 owner 与函数（case → owner）

| # | case | owner（文件 : 函数/常量） | 处置 |
|---|---|---|---|
| 1 | 组合 profile 无实现载体 | `lib/human_preview.mjs` : `HUMAN_PREVIEW_COMBINATION_MODE`、`runHumanPreview` | 新增显式内部 profile `full_primary_core_secondary`；core/full 默认与历史 v2 语义不变 |
| 2 | full 流程不注册两 view、core 流程不做图谱 | 同上 : `graphCapable` / `dualView` 派生标志 | full 跑图谱与真实拖动；core 跑双 view；组合两者顺序执行 |
| 3 | 只点保存/重载冒充布局验证 | 同上 : `readConceptNodePosition` + `runHumanPreview` 的布局段 | 真实 mouse down/move/up 拖动，位置必须变化；保存→重开→位置一致 |
| 4 | 第二图谱/外来 task 可能消耗主 slot | 同上 : `guard` | 外来 task 请求在**发送前**被拒（`foreignGraphPostsBlocked`），主 slot 仍只有 1 次 |
| 5 | 旧 fullReady 布尔无法区分两个 view | 同上 : `projectCombinationRecord` + `updateCombinationReadiness` | 私有 v3 记录，五个**分离**谓词 + 五个历史(Ever)谓词 |
| 6 | 收据消费端只接受 core/v2 | `lib/preview_closeout.mjs` : `projectPreviewMetadata` → `projectCombinationMetadata` | 新增 v3 严格投影；旧 v2/core 投影逐字保留 |
| 7 | runner 不认识新 scope | `run_one_bvid.mjs` : `HUMAN_PREVIEW_SCOPES`、additional source guard | 接受新 scope（须 `--human-preview=1`），且**无第二来源即拒绝启动** |
| 8 | 证据与断言 | `test/human_preview.node-test.mjs`、`test/preview_closeout.node-test.mjs` | 组合装置 + 10 个投影用例 |

## 2. 最终文件与摘要

| 文件 | 摘要 |
|---|---|
| `scripts/stage_b_b5_3/lib/human_preview.mjs` | 新增内部 profile、v3 私有记录投影、真实布局拖动、外来 task 计数、五个分离谓词、清理异常强于先前成功 |
| `scripts/stage_b_b5_3/lib/preview_closeout.mjs` | 新增 `projectCombinationMetadata`（v3 严格投影）；`projectPreviewMetadata` 按 schema 分派；旧 v2/core 分支未改 |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | 接受 `--human-preview-scope=full_primary_core_secondary`；组合 scope 必须带 order6 第二来源；`previewMode` 原样透传 |
| `scripts/stage_b_b5_3/test/human_preview.node-test.mjs` | 新增组合装置（真实 mouse 拖动、绑定 view、A-B-A、认证路由、local fetch）；新增 10 个用例；旧 65 个用例未删未改 |
| `scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs` | 新增 v3 投影的正例与 9 个拒绝/兼容用例；旧 17 个用例未删未改 |

未改动：`test/primary_failure_attribution.node-test.mjs`、`test/preview_attribution_order.node-test.mjs`
（其用例仍成立；前者有一处**冻结 owner 哈希**因本次合法改动而失配，见 §6）。

## 3. 关键设计事实（与设计的对应）

- **顺序**：source5 正常采集与来源资格 → 原有 synthesis 与 V2.1 发布/显示闭合 → source5 全量
  workspace/同源 seek → 原确认 UI 取消一次（证明未发送）→ 确认一次图谱 → 图谱 published+cleanup
  complete → **真实拖动/保存/重开** → source6 独立正常 core 处理/发布/展示/seek → A-B-A → 有界人工窗口。
- **额度**：source5 家族≤8 且 graph≤1；source6 家族≤8 且 graph0。组合只消费**原主 task 图谱 slot**
  （`createGraphAdmission` 仍绑定主 task，maximum=1）；第二来源与外来 task 的图谱请求在发送前被拒，
  不转移、不重置、不退款。
- **两个核心 view**：主 view 登记精确 task/revision/source（revision 与 sourceIdentity 来自该 task 的
  workspace binding），次 view 复用原 secondary 来源资格、发布与 seek；A-B-A 用原 `verifyCoreViewSwitching`。
  **requested=2 而只有主 task 成功永远不是 ready。**
- **五个分离谓词**：`primaryCoreReady` / `primaryFullReady` / `secondaryCoreReady` / `pairReady` /
  `completeMediaFeedbackReady` 为**当前**事实（两 view 当前存活，不是仅 everReady）；
  `*EverReady` 为历史事实；清理异常会同时清除两者（清理异常强于先前成功）。
- **不本地改图谱语义/证据**：布局只经原 UI 拖动与原保存/重开路径，位置读自 live canvas 的渲染变换，
  证据仍来自原 graph service journal 与原生成/cleanup 终态。

## 4. case → owner 验收映射（离线）

| 用例（node --test） | owner | 断言要点 |
|---|---|---|
| the combination profile runs the full primary flow and the secondary core flow in one browser | runHumanPreview | v3 记录；图谱恰好 1 次；layoutDragged/Reopened 为真；两 view 的 task/revision/source；A-B-A 三行；五个 Ever 谓词为真 |
| a foreign task graph request is refused before it is sent | guard | `graphPostsAdmitted=1`；`foreignGraphPostsBlocked=1`；只转发 1 次；窗口不就绪 |
| a primary graph failure never becomes a ready window | runHumanPreview | `graphTerminal=failed`；primaryFull/完整窗口不为真 |
| a missing secondary never becomes a pair | prepareAdditionalCoreTab + runHumanPreview | 只 1 个 view；`secondaryCoreEverReady/pairEverReady` 为假；失败归因为 unknown 且非正 |
| a cross-task view never becomes a pair | verifyCoreViewSwitching | 串 task 被拒；`pairEverReady` 为假；无 A-B-A 证据 |
| the layout proof needs a real drag and not only a save click | runHumanPreview 布局段 | 只点保存→`drag did not move a node`，layoutDragged/Reopened 为假 |
| an expired generation never reopens unchanged | 布局重开比较 | `did not reopen unchanged`；窗口不就绪 |
| a layout save conflict never becomes a ready window | UI 保存路径 | 保存冲突即失败；窗口不就绪 |
| a cleanup failure is stronger than an earlier success | finally 清理段 | `graphCleanupKnown=false`；primaryFull/pair/完整窗口的 Ever 事实被清除 |
| the historical core and full defaults keep their own record and scope | record schema | core/full 仍是 v2；不带组合字段 |
| the combination projection keeps the separated readiness of its own v3 record | projectCombinationMetadata | 五个 Ever 谓词、A-B-A 三行、次 view 发布、两 view |
| the combination projection refuses a missing identity or a foreign task | 同上 | 7 个变体全部 null |
| the combination projection refuses a graph overrun and a foreign graph request | 同上 | 5 个变体全部 null |
| the combination projection refuses a duplicate task and a wrong revision | 同上 | 重复 task / revision 0 / 外来 source 全部 null |
| the combination projection refuses a missing A-B-A and an unbound secondary publication | 同上 | 缺 A-B-A / 缺次 view 发布全部 null |
| the combination projection refuses a window without the primary artifact binding | 同上 | 无 primaryProof.artifactBound → null |
| an honest negative combination record is projected and never becomes ready | 同上 | 负向记录被如实投影且不为正 |
| the historical v2 core record keeps its own projection next to the v3 one | 同上 | v2/core 仍是 core 投影，无 v3 字段 |
| the combination record never projects private text, a path or a Provider identity | 同上 | 三类私有值都不出现 |

## 5. 命令与退出

| 命令（cwd=repo） | 结果 | exit |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/human_preview.node-test.mjs` | 75 pass / 0 fail | 0 |
| `node --test scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs` | 27 pass / 0 fail | 0 |
| `node --test scripts/stage_b_b5_3/test/primary_failure_attribution.node-test.mjs` | **1 fail（冻结 owner 哈希，见 §6）** | 1 |
| `node --test scripts/stage_b_b5_3/test/preview_attribution_order.node-test.mjs` | 3 pass / 0 fail | 0 |
| 上述四个文件合跑 | 105 pass / 1 fail（同一处冻结哈希） | 1 |

未跑（按本卡要求）：全 StageB 套件、全 Runtime 回归、全 frontend 回归。它们属于整包稳定后的
集中 PREVIEW-FULL（由协调者准备合法守卫环境与独立审查后执行）。

## 6. 精确冻结冲突（需要协调者处理，未自行重冻结）

`242-primary-diagnostic-forward-patch.json`（Codex 治理文档，本卡未修改）把 owner 文件字节钉死：

- owner 文件：`scripts/stage_b_b5_3/lib/preview_closeout.mjs`
- 文档钉住的 sha256：`60874bfcbb23a96e14ccac4dada87fe45d8ac696132adab51edeb1c0e2c5055f`
- 本次改动后的 sha256：`126f2d9b43083500f22d54d10ef20db60f2f08662e66529cb0f4d2cc0270f74a`
- 断言位置：`scripts/stage_b_b5_3/test/primary_failure_attribution.node-test.mjs:18`
  （`assert.equal(sha(owner bytes), patch.owner.sha256)`）

**为什么必须改这个 owner 文件**：设计 §2/§7 明确要求 closeout 消费端同步新私有投影
（`projectPreviewMetadata` 原本只接受 core/v2/graph0），且本卡范围显式允许该文件。
**未受影响的部分**：历史 core/v2 投影逐字保留；`projectedControllerSha256` 仍成立（未来 controller
源码由冻结 baseline + 固定 replacements 派生，不依赖 owner 字节）；`baselineFileSha256` 仍成立。
**需要的动作**：由文档所有者（Codex）在独立审查时把 `owner.sha256` 更新为新哈希，或明确指示本卡代改。
本卡不自行改写证据文档，也不把该断言改松。

> **同包后续已解决（见 §9）**：按协调者明确指定的版本化方式，历史文件与其字节**原样保留**
> （原文件 SHA `7505c9d539f669a97bf91eeb3d991f8b7a9f1b0104c065ac2e1db806af4814ea`、旧 owner
> `60874bfc…` 均未改写），另建**离线兼容候选** successor 文档承载当前 owner 的测量值；
> 既有测试改为**读两份文档**并交叉核验，而不是删掉哈希断言或把当前字节与旧 pin 混比。

## 7. 残留义务与风险

1. **未跑义务**：全 StageB / 全 Runtime / 全 frontend 回归、集中 PREVIEW-FULL、真实人工窗口、
   真实图谱生成与布局拖动（真实浏览器）、正式 B6/B7/host/sentinel 验收、Stage C 实际签署。
2. **本卡的实现者测试不是独立/真实/人类PASS**：非贡献者统一审查与合格新运行前置由协调者完成。
3. **真实组合运行的前置**：新 scope 需要 order6 第二来源的 child grant（既有 `verifyChildGrant`
   owner 消费）、全新身份/根/解释器/资产；本卡未准备这些，也未消费任何授权。
4. **语义残余**：e2e/预览的 question 桥在前一包已改为共享分类器派生；preview 计划若使用无页面语义的
   提问，与私有 permit 的 `intentHint` 不匹配时按 403 fail closed（上一包已记录）。
5. **预算**：USER 的 B 选择（graph1/共享8/重试0）本卡未消费、未转移、未重置。

## 8. 编辑方式披露

本 CLI 环境仍**没有 apply_patch**（`which apply_patch` 无输出）。改用可追溯方式：GNU patch 2.7.6 +
统一 diff（`diff -u --label <repo 相对路径>` 生成补丁，`patch -p0 --forward` 应用），补丁文件留在
`/tmp/navia-patch/*.patch`。未声称使用了不可用工具；未改动任何范围外文件。


## 9. 同包最终审查纠正（Epicurus 只读审查 NOT_READY 的四项）

Task: task_7e9e5931964f / dispatch ctx_3282c622b632（承接 ctx_34c95efbca16 的实现）。
四项归组纠正，不向 USER 再索取继续；原实现结果与本次失败事实保留，历史未重写。

### 9.1 四项纠正与实际 owner

| # | 审查指出 | owner（文件 : 位置） | 纠正 |
|---|---|---|---|
| 1 | 当前 ready 缺证明依赖、current⇒ever 无一致性 | `lib/preview_closeout.mjs` : `projectCombinationMetadata` | 五个**当前**谓词各自验约束（主视图证据/布局/图谱终态、次视图发布、双 view + A-B-A、清理已知），并强制 current⇒ever；矛盾不投影正；正常关闭后 ever 真、current 假合法 |
| 2 | graphPostsAdmitted 必须允许 0 的合法负向；Ever 不得被当前 allRequestedViewsReady 否定 | 同上 | admitted ∈ {0,1}（上限 1 不变）；真正 full-ready 必须**恰好 1** 且 published+cleanup+布局；Ever pair 只由 A-B-A 与两视图自身事实证明，不用当前可用性 |
| 3 | finally 关闭资源后仍记成可体验 | `lib/human_preview.mjs` : `runHumanPreview` 的 finally | 关闭后**清除全部当前 ready**；正常关闭保留有证据的 ever；清理失败更强（清除 ever + 显式失败/cleanup 状态），不以抹历史代替失败状态 |
| 4 | 登记 revision 只比 task/正数；A-B-A 不绑定 revision/sourceIdentity | `lib/human_preview.mjs` : `prepareAdditionalCoreTab`、`verifyCoreViewSwitching`；`lib/preview_closeout.mjs` : `projectSwitches`、投影 | 次视图由**实际 owner** 从其 workspace binding 登记精确 revision+sourceIdentity 并校验其 publication 的 revision；A-B-A 行携带并核验登记的 revision/sourceIdentity；投影要求 view↔publication 精确绑定 |

### 9.2 实际 owner 产出/消费（不是 fixture 字段）

- `prepareAdditionalCoreTab`（新增 `bindTaskRevision`，仅组合 profile 开启）从**该 task 自己的**
  workspace binding 读取 `taskRevision` 与 `sourceIdentity`，登记进该视图事实，并要求其
  publication 的 `taskRevision` 与之相等；不一致即 `display_unavailable`，身份漂移即 `identity_changed`。
  core profile 不开启，旧 v2 记录的形状与意义不变。
- `verifyCoreViewSwitching` 对每个视图核对**实时 workspace binding** 的 revision 与 sourceIdentity
  与登记值一致，并把登记值写入切换行；漂移即拒。
- `projectSwitches` 与组合投影据此核验：A-B-A 行必须等于登记的 revision/sourceIdentity；
  view 的 publication 必须等于登记的 revision；主视图另与 machine 的 artifact revision 绑定。

### 9.3 历史 pin 的版本化（协调者指定方式）

- 历史 `242-primary-diagnostic-forward-patch.json` **字节原样保留**，其 SHA 仍为
  `7505c9d539f669a97bf91eeb3d991f8b7a9f1b0104c065ac2e1db806af4814ea`，旧 owner pin
  `60874bfc…` 未改写。
- 新建**离线兼容候选** `242-primary-diagnostic-forward-successor-media-v3.json`
  （`schemaVersion = navia-primary-diagnostic-forward-successor/v1`，
  `status = OFFLINE_COMPATIBILITY_CANDIDATE`，`independentReviewPending = true`，
  `liveActionAllowed = false`，`stagePass = false`），精确引用历史 patch 的 file/sha256 与旧 owner
  sha256，并**测量**当前 owner（`5e5f1712feeecc77a921502deafdc6084940a0eb068cabdd43db98e38f9c7580`）；
  它明确不是独立批准、不是真实/人类资格，保留的 core/v2/诊断语义逐条写明。
- `test/primary_failure_attribution.node-test.mjs` 改为**读两份文档**：严格核验历史 baseline、
  controller 与 replacements 的全字节，交叉核验历史 patch SHA 与旧 owner pin，再以 successor 绑定
  核验当前 owner SHA，并继续驱动原三例真实 projection/persist/cleanup。**未删除任何哈希断言，
  未把当前字节与旧历史 owner pin 混比，未刷新旧文件哈希。**

### 9.4 命令与退出

| 命令（cwd=repo） | 结果 | exit |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/human_preview.node-test.mjs` | 76 pass / 0 fail | 0 |
| `node --test scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs` | 32 pass / 0 fail | 0 |
| `node --test scripts/stage_b_b5_3/test/primary_failure_attribution.node-test.mjs` | 3 pass / 0 fail | 0 |
| `node --test scripts/stage_b_b5_3/test/preview_attribution_order.node-test.mjs` | 3 pass / 0 fail | 0 |
| 上述四个文件合跑 | **114 pass / 0 fail** | 0 |

新增/修正的最小正负用例（均在上述两个目标模块内，未新建公共合同或容错豁免）：
当前 ready 缺证明 → 拒绝；current⇒ever 矛盾 → 拒绝；正常关闭（ever 真 / current 假）→ 如实投影；
图谱 0 次的合法负向 → 如实投影；full-ready 但非恰好 1 次 → 拒绝；Ever pair 不被当前可用性否定 →
如实投影；publication revision 不符 → 拒绝；A-B-A 行 revision/sourceIdentity 不符 → 拒绝；
owner 侧：次视图 publication 的 revision 不同 → owner 拒绝；关闭窗口后当前 ready 全清、ever 保留；
清理失败 → ever 亦被清除。

### 9.5 残留义务（与 §7 相同，不因本次纠正减少）

全 StageB / 全 Runtime / 全 frontend 回归、集中 PREVIEW-FULL、真实浏览器/图谱/人工窗口、非贡献者
统一审查与合格新运行前置仍待协调者闭环；successor 候选**只是离线兼容候选**，其独立审查由协调者取得
后另记，本卡不自签。零真实动作、零 guard 执行、零 disposed DATA 读取；bootstrap 的合法准备属协调端
后续，不是本卡重跑全套或改变守卫的许可。

## 10. 同包因果补齐：真实关闭视图后的历史证明（Epicurus 复核后仍 NOT_READY 的残留）

Task: task_9f25b95c06de / dispatch ctx_3e33ab8290fc（承接 ctx_3282c622b632）。
**本卡不宣称此前任何一轮已经 SOURCE_READY**：前两次实现的独立/真实/人类资格仍未取得。

### 10.1 残留的确定因果链

`pairEverReady` 仍要求 `views[0/1].lastObservedCoreReady`；真实过程为
双 view + A-B-A 完成 → 关闭 secondary → 真实 `refreshCoreViewAvailability`
（`lib/human_preview.mjs`，把 `secondary.facts.coreReady` 置 false）→ **Ever 仍真** →
`projectPreviewMetadata` 返回 null → 整份历史证明丢失。上一轮的“normal close”新测试只清顶层
ready，没有走这条真实 view 状态迁移，因此漏过。

### 10.2 一次闭合的改法（owner 与约束）

| # | 改法 | owner（文件 : 位置） |
|---|---|---|
| 1 | **Ever 不再依赖当前 coreReady**：改由**已绑定 revision/sourceIdentity 的历史 A-B-A** 与各 view
    自身的证明（`switchVerified`、各自的 `seekLocated`、次 view 自己的 `publication`）支撑。历史不等于
    当前可体验，也不承诺布局当前存活 | `lib/preview_closeout.mjs` : `projectCombinationMetadata` |
| 2 | **当前 pair 仍必须依赖当前就绪/存活**：`pairReady` 需要 `allRequestedViewsReady` **且**
    `primaryCoreReady` **且** `secondaryCoreReady` **且** 两 view 的当前事实（当前 coreReady 与
    seekLocated）；历史可以为真而当前 pair 必须为假 | 同上（当前分支） |

### 10.3 驱动真实生产链的回归（不是手写顶层布尔）

`test/human_preview.node-test.mjs` 新增用例：**运行真实的 `runHumanPreview` 组合 profile**，
让次 view 在人工窗口的真实 liveness 轮次中真正关闭（页面 `isClosed()` 变真 → 真实
`refreshCoreViewAvailability` 把 `secondary.facts.coreReady` 置 false → 真实 `writeState` 写出
**实际写出的 private v3 记录**），再把该记录交给**真实 `projectPreviewMetadata`** 消费（机器回执
由真实 `projectPreviewMachine` 投影，primaryProof 绑定 revision）：

- 关闭后 `views[0].coreReady=true`、`views[1].coreReady=false`；
- 历史仍在：`pairEverReady` / `secondaryCoreEverReady` / `completeMediaFeedbackEverReady` 为真，
  **投影非 null**；
- 当前为负：`pairReady` / `secondaryCoreReady` / `completeMediaFeedbackReady` 为假，
  `allRequestedViewsReady` 为假，投影中的 `pairReady=false`。
`test/preview_closeout.node-test.mjs` 另有两例投影级回归：合法关闭的非 null 历史、当前 pair 非正、
以及“当前 pair 缺当前就绪 → 拒绝”（同一记录去掉当前 pair 宣称后仍为合法非 null 记录），
既有正常 pair 控制与矛盾当前 positive 拒绝用例保留。

### 10.4 命令与退出（目标四文件一次合并跑）

| 命令（cwd=repo） | 结果 | exit |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/human_preview.node-test.mjs scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs scripts/stage_b_b5_3/test/primary_failure_attribution.node-test.mjs scripts/stage_b_b5_3/test/preview_attribution_order.node-test.mjs` | **117 tests / 117 pass / 0 fail** | 0 |

未跑全套（全 StageB / 全 Runtime / 全 frontend）、未重建任何阶段或 USER 门限。

### 10.5 successor 候选的最终测量

改动完成后重新测量 owner 并更新本包 successor 候选
`242-primary-diagnostic-forward-successor-media-v3.json`：

- `currentOwner.sha256` = `fd501fc8b16afb129cf24583cee085b6646564d1d38aef873758358ec166a6e6`
  （最终实际模块的测量，不是独立批准）
- `historicalPatch.sha256` = `7505c9d539f669a97bf91eeb3d991f8b7a9f1b0104c065ac2e1db806af4814ea`
  与 `historicalOwnerSha256` = `60874bfc…` **原文件字节与旧 pin 均未改动**
- `status=OFFLINE_COMPATIBILITY_CANDIDATE`、`independentReviewPending=true`、
  `liveActionAllowed=false`、`stagePass=false` 不变。

### 10.6 剩余义务

完整回归仍未跑：等稳定源码取得实际独立 READY 后由协调者集中执行（PREVIEW-FULL + 合法守卫环境）。
bootstrap 的 operator 探针新根已被协调端精确销毁（`242-bootstrap-verified-and-disposed-2026-11-30.json`），
本卡**未读取、未复用**该根。独立审查、合格新运行前置与正式 B6/B7/host/sentinel/Stage C 签署仍属
协调端后续；本卡不签独立/真实/人类 PASS。
