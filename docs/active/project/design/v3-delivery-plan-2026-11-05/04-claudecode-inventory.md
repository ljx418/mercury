# V3 全阶段交付计划 — ClaudeCode 贡献清单

角色：计划贡献者，**不是独立审计者**。
日期：2026-11-05。
状态：本文件只做只读盘点与建议。**不认证任何 PASS/NO-GO，不推进候选，不产生任何产品行为声明。**

> **本文件不构成实施授权。** §4 的批次是建议，不是已授权的实施；任何实施仍需当前 execution-control 明确允许。

---

## 0. 范围、权威与免责

本轮读了以下权威/事实源（只读）：

- `AGENTS.md`（当前 resume note）
- `docs/active/project/design/v3-execution-control.json`（机器坐标）
- `docs/active/project/design/project-stage-workflow.md`
- `docs/active/project/design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md`
- `docs/active/project/design/gc-b6ae-chapter-representations/02-workpacks-and-acceptance.md`（T01..T28 义务矩阵）
- `docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md`（精确路径：`docs/active/project/contracts/gc-b6ae/acceptance/`，大小写如上）
- `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/`（00-decision / 01-t01-t28-map / 02-capability-receipt.json / 03-verification）
- `docs/active/project/design/v3-chat-know-development-plan.md`
- `docs/active/project/design/v3-continuous-development-and-acceptance-plan.md`
- `docs/active/project/design/v3-5.10-media-experience-repair-plan.md`
- `docs/active/project/design/v3-chat-know-product-convergence.md`、`v3-chat-know-acceptance-plan.md`
- `docs/active/project/stage-gates/`（目录列举）
- 生产源码与测试：`services/local-runtime/navia_runtime/modules/media_companion/display_representation/`、`services/local-runtime/tests/`、`scripts/stage_b_b5_3/lib/`、`scripts/stage_b_b5_3/test/`、`apps/chrome-extension/src/modules/media_companion/product/`、`apps/chrome-extension/e2e/`

本轮**未**执行：任何测试、任何候选入口、任何授权消费、任何外部动作、任何 commit/push/reset/clean/revert、任何联网或依赖安装、任何产品代码改动。

**工作树状态（重要交付风险，非本轮结论）**：`git status --porcelain` 显示 235 条变更，其中 168 条为未跟踪新增。也就是说 **GC-B6AE P1..P5 的全部实现目前完全在未提交的工作树里**，包括 `display_representation/` 全部新模块、`contracts/gc-b6ae/` 冻结包、`scripts/stage_b_b5_3/lib/display_v2.mjs` 等。I1 复核将发生在一棵脏树上；候选快照也从这棵树构建。这需要在交付计划里显式处理（要么先做一次受控提交，要么让 I1 明确接受脏树基线），本文件不裁决。

---

## 1. 坐标（**读取时的历史快照**，不作裁决）

> **重要**：下表是本轮贡献**读取时**（2026-11-05 早于用户校正）从 `v3-execution-control.json` 读到的内容，**已不是当前坐标**。
> 当前 execution-control 已推进到 **`awaiting_independent_review` / GC-B6AE-I1**，且 **`implementationAllowed=false`**。
> 下表仅作为「P1..P5 实施当时所处位置」的历史记录保留；**任何后续动作一律以当前 execution-control 为准**，不得据下表推断授权。

| 字段 | 值（读取时快照） |
| --- | --- |
| coordinate | V3 / V3-5.10 Media Experience Repair / Stage B / B-6 semantic review |
| checkpoint | GC-B6AE D1 CONTRACT FREEZE PASS / P1-P5 OFFLINE IMPLEMENTATION |
| state | `offline_implementation_awaiting_claudecode` |
| nextClaudeCodeGate | `GC-B6AE-P1-P5`，`implementationAllowed=true`，`visibleActionAllowed=false` |
| forbiddenEntrypoints | `prepare_candidate.mjs` / `sequencer.mjs` / `run_one_bvid.mjs` |
| roadmap | Stage-B-B6 = current；B7 / Stage C / D / E / V3-6 / V3-7 / CLOSEOUT-R = blocked |
| 现有授权 | `authorization-v3-stagebc-20261103T023921Z`，standing，`consumed=true`；active child `-06` 已被 `gc-b6b-20261103T190349Z` 消费 |

冻结合同包自述：`26 schemas / 230 cases / 40 manifest files`，manifest digest `11a3ddc6…`。

**对本文件的影响**：§4 的集中补齐批次现在属于 **I1 之前的待核清单**，不是「等 ClaudeCode 开工」的队列；当前门是 I1 独立复核，**不是**实施。§3 的所有结论仍是「待 I1 核」的事实盘点，不是判决。

---

## 2. P1..P5：已实现 / 已测 / 未证明

**判据说明**：以下「已测」只表示**交接记录里有一条断言声称命中**，不表示**义务覆盖**，也不表示我独立验证过。测试数（70 / 25 / 1453 …）不作为覆盖率。逐条义务的**贡献者核对**见 §3.1（未经独立认证）。

### P1 — 真实本机能力证明：**已实现，已证明（主路径）**

- 新增 `services/local-runtime/navia_runtime/modules/media_companion/display_representation/`：`capability.py`、`isolation.py`、`sandbox_bootstrap.py`、`worker.py`、`rational.py`、`pixels.py`、`identity.py`、`seek.py`
- 能力收据 `02-capability-receipt.json`：`verdict=supported`，decoder = 真实 PyAV 19.0.1（310 文件 / contentSha256 `66b4228e…`），隔离 = `user+mount+network+pid namespace, chroot, seccomp, rlimits, PDEATHSIG`，`missingFacts=[]`
- 已测：`tests/test_v3_b6ae_p1_capability.py`、`test_v3_b6ae_p1_decoder.py`、`test_v3_b6ae_p1_decoder_edges.py`、`test_v3_b6ae_p1_isolation.py` → 31 passed，exit 0
- **未证明**：D0 §3 要求「先验证 mux 没把 VFR/重复/负 PTS 等场景规范化掉；fixture 无法承载就标该测试未成立」。当前夹具只承载 CFR / identity / affine remux 三种；**30000/1001 CFR、VFR、B frame、负 origin、多视频流、section offset 都没有被编写**。这不是「测试未跑」，是**夹具不存在**。

### P2 — 世代事务与配额：**已实现，主路径已证明**

- 改：`task_store.py`、`comprehension/service.py`；新：`display_representation/{contracts,service,storage}.py`
- 已测：`test_v3_b6ae_p2_display_operation.py`、`test_v3_b6ae_p2_contracts.py` → 29 passed
- **未证明**：T10（cancel/commit 两种先后次序的**有序 barrier**，非 sleep）、T11（每个 write/fsync/rename/commit/response 边界的崩溃矩阵）、T18（每个预算的 exact 与 one-over 全矩阵）

### P3 — 采集溯源与缓存租约：**已实现，但证据归属分散**

- 改：`media_cache.py`、`input_authority.py`、`acquisition/downloaders/yt_dlp.py`；新：`acquisition/timeline_provenance.py`
- **观察**：P3 **没有独立的 focused 测试文件**。T04/T05/T06 的断言落在 `test_v3_b6ae_p2_display_operation.py`，T14 的映射断言落在 `test_v3_b6ae_p1_decoder_edges.py`。这在「义务→生产 owner→测试」映射上可接受（D0 §4 允许跨文件），但意味着 **P3 的失败没有独立的回归护栏**：P2 文件一旦重排，P3 义务可能一起消失而无人察觉。
- packet 里列给 P3 的 `product_materializer.py` 与 `dependencies/manager.py`（「dependency content identity」）在本批**没有随 P3 变更单独出证**。
- **未证明**：完整 part/remux/time provenance 的全形态（同 T14 变体）、依赖内容身份。

### P4 — 正常产品路径：**已实现，T24 除外**

- 改：`app.py`、`runtimeClient.ts`、`MediaWorkspaceShell.tsx`、`ComprehensionViews.tsx`、`MediaJumpbackController.ts`；新：`apps/chrome-extension/src/modules/media_companion/product/mediaDisplayTarget.ts`
- 已测：`test_v3_b6ae_p4_display_api.py`、`test_v3_b6ae_p4_seek_target.py` → 10 passed；扩展 `MediaDisplayGeneration.test.tsx` + `mediaDisplayTarget.test.ts` → 9 passed
- **未证明**：T24（见 §3.2）。`mediaDisplayTarget.ts` 只做到「Rational → double 只在最终播放器边界」+ digest 前像 + 窗口校验；**没有任何地方真正把 target 交给一个播放器并取回呈现帧像素**。

### P5 — 验收族：**部分实现，两项 ENCODING 强义务未证明**

- 新：`scripts/stage_b_b5_3/lib/display_v2.mjs`、`display_capture.mjs`、`png_reader.mjs`、`schema_validator.mjs` + `lib/python/schema_validate.py`
- 改：`run_one_bvid.mjs`（v2 display 分支在 `run_one_bvid.mjs:2606`）、`action_ledger.mjs`（v3 dispatch）、`public_evidence.mjs`（`PUBLIC_DISPLAY_PROJECTION_FILENAME = "08-display-projection.json"`，`public_evidence.mjs:400`）、`execution_closure.mjs`（`EXECUTION_CLOSURE_FILES` 逐条声明 GC-B6AE 契约包，共 51 条）
- 已测：`b6ae_display_v2.node-test.mjs`（18 例）+ `b6ae_display_capture.node-test.mjs`（7 例）→ 25 passed
- **未证明（4 项）**：

  1. **大包与资源边界**。ENCODING「Types and Canonical JSON」明文：「P5 must prove large valid PNG bundles, exact/one-over transport/resource limits and cleanup; D1 capacity arithmetic and shape fixtures do not prove the subprocess behavior.」现有唯一传输负例是 `b6ae_display_v2.node-test.mjs:129`，用 16 bytes 上限证明 `B6_SCHEMA_INPUT_TOO_LARGE` 被拒；`encodedBundleUpperBound`（`:142`）只是**算术**，不是子进程行为。**没有一次真实的大 PNG bundle 走完 prepared Python 子进程**，也没有 256 MiB in / 64 KiB out / 20 s / 2 GiB 的 exact 与 one-over。
  2. **version-specific aggregate adapter**。见 §3.3（同时是文档冲突）。
  3. **v2 acceptance mode 的官方接线**。ENCODING「Versions and Dispatch」要求「A future explicitly dispatched v2 acceptance mode」；现实中 `NAVIA_B6_DISPLAY_MODE` **只在 `run_one_bvid.mjs:2606` 被读取**，`prepare_candidate.mjs` 与 `sequencer.mjs` 无任何 v2 派发接线。也就是说：**即便拿到新授权，官方入口默认也不会跑 v2 路径**。
  4. **v2 家族的生产者缺失**。`review_bundle.mjs:41` 仍是 `REVIEW_BUNDLE_SCHEMA = "v3-5.10-b6-review-bundle/v1"`；`b6_authority.mjs:14` 仍是 `B6_AUTHORITY_SCHEMA = "v3-5.10-b6-candidate-authority/v1"`。整个 harness 内**没有 authority/v2 的生产者**，也没有 review-bundle/v2 的生产者。`display_capture.mjs` 只产出了 v2 的 capture-manifest 一件。

### 2.1 合并门记录（引用，不重跑）

| 门 | 结果 | exit |
| --- | --- | --- |
| Runtime 全量 | 1453 passed / 3 skipped | 0 |
| Stage B offline | isolated 6/6 + main 1018/1018 | 0 |
| 扩展 typecheck / build | 无诊断 / 构建成功 | 0 / 0 |
| 扩展测试（`npm test`） | 首次全量：86 files / 719 tests，**4 个 pool worker 启动超时** | **1** |
| 扩展测试（四文件补跑） | 4 files / 31 tests passed | **0** |
| 扩展测试合计（交接记录口径） | 90 files / 750 tests | 首次全量 1 / 四文件补跑 0 |

扩展测试行的 exit **不是统一 0**：首次全量是 **1**（pool worker 启动超时，无测试失败），随后对无法启动 worker 的四个文件单独重跑是 **0**。`03-verification.md` 已如实记录这一区分；此处不把它折算成一次成功的全量运行。

`03-verification.md` 已诚实记录两次因主机争用而作废的 Runtime 全量运行。**这不构成义务覆盖，也不构成 Stage PASS**（`project-stage-workflow.md` §5.1 A 层：实现内循环不产生阶段 PASS）。

---

## 3. T01..T28 未闭合义务

### 3.1 覆盖核对（**贡献者逐项核对，非独立认证**）

> **口径声明**：本节不是独立复核，也不构成认证。我以贡献者身份**逐项核对**了 D0 `02-workpacks-and-acceptance.md` §4 的原文变异要求与交接文件 `01-t01-t28-map.md` 的自述。
> 下文的 `proved` / `partly proved` **仅引用交接文件的声明**，**未经我独立认证**；我未重跑任何测试，也未逐条验证每条断言真的命中了它声称命中的变异。
> 因此本节只能支持一件事：**指出哪些格位需要 I1 重点核对**，不能支持「某义务已闭合」。

`01-t01-t28-map.md` 自报 17 项 proved / 11 项 partly proved / 0 项 not proved。我逐项核对后**未能发现交接文件与 D0 原文之间的方向性冲突**（17/11 的划分与原文变异要求不矛盾），并补充两点该 map 没说的事实：

- **T02 的「假 bool」变异**在 map 里没有单独一条断言记录；`test_v3_b6ae_p2_contracts.py::test_every_frozen_case_agrees_with_the_production_validator`（230 例）覆盖的是 frozen cases 与生产校验器一致，不是「假 bool 字段被拒」的独立断言。交接文件将其归为 proved，但**证据链比 map 描述的薄**，建议 I1 单独核对这一条。
- **ENCODING 有三项 P5 强义务在 T01..T28 里没有任何编号位置**：大 PNG bundle、exact/one-over 传输与资源上限、v2 acceptance mode 接线。**覆盖映射本身有洞**——不是「某个 T 没做」，是「这三条义务不在义务表里，所以任何 T 表统计都不会显示它们缺失」。

### 3.2 重点一：T24（真实本地播放器）

D0 原文（`02-workpacks-and-acceptance.md:92`）：

> | T24 | 精确 target 经真实本地播放器执行 | target hash 原样；呈现帧像素与已知 fixture 相符；2 秒旧收据不冒充逐帧证明 | jumpback |

三个子要求，当前状态：

| 子要求 | 状态 | 依据 |
| --- | --- | --- |
| target hash 原样 | **已证明** | `mediaDisplayTarget.ts` 的 `DISPLAY_TARGET_DOMAIN` + 共享 parity 向量（Runtime 与扩展同源），`mediaDisplayTarget.test.ts` + `test_v3_b6ae_p4_seek_target.py` |
| 呈现帧像素与已知 fixture 相符 | **未实现** | 全仓没有任何「把 target 交给播放器 → 取回呈现帧 → 与 fixture 比对」的路径。`MediaJumpbackController.seekToDisplayTarget`（`MediaJumpbackController.ts:82`）校验 origin / 页身份 / target 合法性 / 窗口归属后发起 seek 并产出 `MediaDisplaySeekReceipt`，**收据不携带呈现帧像素** |
| 2 秒旧收据不冒充逐帧证明 | **未实现** | 我在 `MediaDisplaySeekReceipt` 上**未看到**与「本次 seek」绑定的单调序号或时间戳字段。**这是否构成一个身份漏洞，只是 I1 的待核假设**：不能由「字段缺失」直接裁定——可能存在别的绑定来源（调用方上下文、播放器侧状态、发出时的时序约束），也可能确实没有。**必须由 I1 独立判定** |

> **口径**：上表第二列的「已证明 / 未实现」是**贡献者的阅读判断**，不是认证结论。其中第三行的表述已按此收窄为**待核假设**；第一、二行属可直接读码确认的事实。

**跨阶段影响**：`v3-continuous-development-and-acceptance-plan.md` §6.2 的 Stage C `C1`（稳定真实帧预览与视频相对时间轴）与 `C2`（双向 seek + 收据）直接依赖这件事。**T24 是 Stage C 的技术前置，不应留到 Stage C 才发现**。D0 §3 也已规定「浏览器呈现测试用本地合成视频和自有 headless 上下文，需要 D1 包明确列入本地测试许可」——本批 D1 packet 的 Permissions 段允许 "headless local-player tests"，许可已在，缺的是实现。

### 3.3 重点二：T22（v2 aggregate）——**冻结文本之间存在冲突，我不裁决**

三处相关原文：

1. D0 `02-workpacks-and-acceptance.md:90`：

   > | T22 | limited+完整展示、complete+缺图、capture失败、cleanup失败 | 任一都不得 B6 machine-positive；不消费 review/sentinel | aggregate |

2. D1 `02-implementation-packet.md:43-45`：

   > T01..T28 in D0 02-workpacks-and-acceptance.md are mandatory. Map every duty to production owner, positive/negative case and real exit status.

3. ENCODING「Review Compatibility」（`:296-298`）：

   > Existing aggregate v1 must not be invoked on authority/v2 as if its validator supported it. **Implement a version-specific adapter later**, preserving four axes >=4, critical=0, complete six-source denominator, order-3 double session/different committed position, identical claim sets/verdicts and axis drift <=1. No retry or threshold relaxation.

   同时 ENCODING「Closure and Public Derivation」（`:243-244`）要求：

   > Aggregate machine-positive is **recomputed from the existing complete-source rules AND new display closure**; the new display document alone cannot authorize review.

   且 `:210-216` 规定 authority/v2 是 POSITIVE-ONLY，包含「all capture predicates」。

**冲突点**：ENCODING 明确把 version-specific adapter 写成 "later"，而 D1 packet 说 T01..T28 全部 mandatory。两种读法：

- **读法 A（严格包）**：adapter 被 ENCODING 延期到 v2 候选阶段，那么 T22 在本批**无法闭合**，P5 报告的 `GC-B6AE OFFLINE IMPLEMENTED` 对 T22 是高估的。
- **读法 B（切两半）**：ENCODING 延期的是**语义评审聚合**（四轴 / critical=0 / order-3 双会话位置 / 轴漂移），而 **machine-positive 的重算**已被 ENCODING 明文要求包含 display closure 并由 authority/v2 承载；在此读法下 T22 的 display-closure 半边**必须在本批闭合**，defer 只覆盖 review 聚合。

**事实状态（与读法无关）**：`b6_aggregate.mjs` 无任何版本分派、无 v2 adapter；`b6_authority.mjs` 仍发 v1；authority/v2 无生产者。因此**两种读法之下，v2 的 machine-positive 都无法被计算出来**。这意味着：即便现在拿到新授权并跑出六源，v2 候选的 PASS/NO-GO 判定也没有可信的机器门。

**我不裁决**：这是冻结合同之间的矛盾，需要 D1 的 adjudicator（Codex 主会话）明确 T22 在 v2 包内的闭合范围是 (a) 完全延期到 v2 候选阶段、(b) 仅延期语义聚合、还是 (c) 必须在本批闭合。**在裁决前，任何 I1 结论都不应把 T22 记为闭合**（无论读法 A 还是 B，本批都缺 v2 机器门这一事实不变）。

### 3.4 全部 11 项 partly proved 的义务与缺口

> 下表的 `partly proved` 同样是**交接文件的声明**，我只做逐项核对与缺口定位，未独立认证。

| ID | 已证明的部分 | 缺的部分 | 归属批（建议 §4） |
| --- | --- | --- | --- |
| T07 | 新 display 操作对 local import 准入即 unavailable | 「原视频在 ASR 前删除 + v1 展示不变」只靠既有 Runtime 套件间接覆盖；应有一条直接断言 | CT-9 |
| T10 | store 内的 fence | cancel/commit 两种次序的**有序 barrier** 未驱动 | CT-6 |
| T11 | 恢复路径能中止未完成操作 | 每个 write/fsync/rename/commit/response 边界的崩溃矩阵 | CT-6 |
| T13 | 读租约在读前后开关 | 「删除 ACK 前 reader 关闭」的**并发 revoke 竞态**未由 barrier 驱动 | CT-6 |
| T14 | CFR / identity / affine remux | 30000/1001 CFR、VFR、正/负 origin、AV offset、B frame、完整 part identity、同 duration 异 origin | CT-5 |
| T16 | 歧义拒绝、相同像素去重 | 多视频流选择、missing PTS、section offset | CT-5 |
| T18 | 容量计费器 one-over | 全预算矩阵；失败/丢帧/preroll/重复请求；持续替换 semantic/display；retired reader；删除失败 | CT-8 |
| T20 | PNG 与 manifest 变异 | artifact / catalog / seek 变异 | CT-7 |
| T22 | 闭包组合（九个谓词） | v2 aggregate adapter + authority/v2 生产者（见 §3.3） | CT-1 + CT-2（待裁决） |
| T24 | target 精确性与 digest | 真实本地播放器呈现像素 + 旧收据拒绝 | CT-3 |
| T27 | 12 章单操作组合 | 长 GOP / 稀疏短窗 / 源不足 2 GiB 及超过限制 | CT-5 |

---

## 4. 一个集中补齐批次（建议）

命名建议：**GC-B6AE-C「contract closure batch」**——一次离线批，单文件单 owner，批末只跑一次合并门。
**这是建议，不是冻结要求；不改变任何冻结阈值、分母或既有失败证据。**

> **当前门不是实施。** 见 §1：execution-control 已到 `awaiting_independent_review` / GC-B6AE-I1，`implementationAllowed=false`。本节应读作 **「I1 需要核什么、以及核不过时的补齐方案」**，不是「等 ClaudeCode 开工的队列」。是否实施、以何种授权实施，由 I1 之后的门决定。

### 4.1 顺序（严格串行，除标注可并行）

| # | 任务 | 前置 | 说明 |
| --- | --- | --- | --- |
| CT-1 | v2 家族接线与生产者 | D1 对 T22 的裁决可延后到 CT-2 | 官方入口显式派发 v2；authority/v2 与 review-bundle/v2 各有唯一生产者；版本混用 fail-closed |
| CT-2 | v2 aggregate adapter（T22） | CT-1 + D1 裁决 | 读法 B 之下先做 display-closure 半边；读法 A 之下本批只做接线与桩位，不伪造闭合 |
| CT-3 | 真实本地播放器呈现证明（T24） | 无（可与 CT-1 并行，文件不重叠） | Stage C 的技术前置 |
| CT-4 | 传输与资源边界（ENCODING 强义务） | CT-1 | 与 CT-2 同文件（`schema_validator.mjs` / `schema_validate.py`）→ 串行 |
| CT-5 | decoder 边缘变体（T14/T16/T27） | 无 | 与 CT-6 同在 `display_fixtures.py` + `worker.py` → 串行 |
| CT-6 | 有序 barrier 竞态与崩溃矩阵（T10/T11/T13） | CT-5 | |
| CT-7 | 验收变异覆盖（T20） | 无 | 与 CT-8 无文件重叠 → 可并行 |
| CT-8 | 预算矩阵（T18） | CT-1 | |
| CT-9 | T07 直接断言 | 无 | 最小 |

### 4.2 文件所有权（每文件一个 writer）

| 批 | 文件 | 备注 |
| --- | --- | --- |
| CT-1 | `scripts/stage_b_b5_3/lib/b6_authority.mjs`、`scripts/stage_b_b5_3/lib/review_bundle.mjs`、`scripts/stage_b_b5_3/lib/display_v2.mjs`、`scripts/stage_b_b5_3/prepare_candidate.mjs`、`scripts/stage_b_b5_3/sequencer.mjs`、`scripts/stage_b_b5_3/run_one_bvid.mjs` | 这 6 个文件 P5 已改过；**同一 owner 继续**，不换人，避免并发写 |
| CT-2 | **新** `scripts/stage_b_b5_3/lib/b6_aggregate_v2.mjs`；**新** `scripts/stage_b_b5_3/test/b6ae_aggregate_v2.node-test.mjs` | 不改 `b6_aggregate.mjs`（v1 字节不变） |
| CT-3 | **新** `apps/chrome-extension/e2e/v3-b6ae-local-player-e2e.mjs`、**新** `apps/chrome-extension/e2e/lib/v3B6aeLocalPlayer/`；改 `apps/chrome-extension/src/modules/media_companion/product/mediaDisplayTarget.ts`、`MediaJumpbackController.ts` | 自有合成视频 + 自有 headless 上下文；**不碰用户浏览器/Cookie** |
| CT-4 | `scripts/stage_b_b5_3/lib/schema_validator.mjs`、`scripts/stage_b_b5_3/lib/python/schema_validate.py`、`scripts/stage_b_b5_3/test/b6ae_display_v2.node-test.mjs` | |
| CT-5 | `services/local-runtime/tests/display_fixtures.py`、`services/local-runtime/navia_runtime/modules/media_companion/display_representation/worker.py`、**新** `services/local-runtime/tests/test_v3_b6ae_p1_decoder_variants.py` | 夹具 expected 由夹具作者给出，**不得调用被测 decoder 生成 expected**（D0 §3） |
| CT-6 | **新** `services/local-runtime/tests/test_v3_b6ae_p2_concurrency.py` | 用 `threading.Barrier` / `multiprocessing.Barrier`，**禁止 sleep**（D0 §4） |
| CT-7 | **新** `scripts/stage_b_b5_3/test/b6ae_acceptance_mutations.node-test.mjs` | 改 `scripts/stage_b_b5_3/lib/display_capture.mjs` |
| CT-8 | **新** `services/local-runtime/tests/test_v3_b6ae_p2_budget_matrix.py` | 改 `display_representation/storage.py` |
| CT-9 | **新** `services/local-runtime/tests/test_v3_b6ae_p4_local_import.py` | 只加断言，不改 v1 早删路径 |

### 4.3 测试命令（逐字）

```sh
# CT-1 / CT-2
node --test scripts/stage_b_b5_3/test/b6ae_display_v2.node-test.mjs \
               scripts/stage_b_b5_3/test/b6ae_display_capture.node-test.mjs \
               scripts/stage_b_b5_3/test/b6ae_aggregate_v2.node-test.mjs

# CT-3
node apps/chrome-extension/e2e/v3-b6ae-local-player-e2e.mjs

# CT-4
node --test scripts/stage_b_b5_3/test/b6ae_display_v2.node-test.mjs

# CT-5 / CT-6 / CT-8（Runtime）
cd services/local-runtime && python3 -m pytest \
  tests/test_v3_b6ae_p1_decoder_variants.py \
  tests/test_v3_b6ae_p2_concurrency.py \
  tests/test_v3_b6ae_p2_budget_matrix.py \
  tests/test_v3_b6ae_p4_local_import.py -q

# CT-7
node --test scripts/stage_b_b5_3/test/b6ae_acceptance_mutations.node-test.mjs

# 一次合并门（整批末，只跑一次；生产 Python 变更 → Runtime 全量；harness 变更 → Stage B）
cd services/local-runtime && python3 -m pytest tests/ -q
node scripts/stage_b_b5_3/test/run_offline_suite.mjs
cd apps/chrome-extension && npm run typecheck && npm run build && npx vitest run

# 文档门（批前、批后各一次）
python3 scripts/verify_gc_b6ae_contracts.py
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
python3 -m pytest scripts/test_verify_gc_b6ae_contracts.py scripts/test_verify_v3_execution_control.py -q
```

合并门记录进程 **exit**，不记 tail（`project-stage-workflow.md` §5.1 D / `03-verification.md` 惯例）。

### 4.4 正 / 负 oracle（每条必须断言具体拒绝码、状态、文件与计数，不只 assert throws）

| 批 | 正例 oracle | 负例 oracle |
| --- | --- | --- |
| CT-1 | 官方入口显式 dispatch v2 时，全链产出 `v3-5.10-b6-candidate-authority/v2` 与 `v3-5.10-b6-review-bundle/v2`，且 manifest 中的版本与 dispatch 版本一致 | 未 dispatch v2 时 v2 形状被 v1 读者拒绝（固定码），且 **v1 家族输出字节不变**（v1 回归）；dispatch v2 但缺任一 v2 生产者 → fail-closed、固定码、无半成品包 |
| CT-2 | 六行全 `complete` + display closure 九谓词全 true + 四轴 ≥4 + critical=0 + order-3 双会话位置不同且 claim set/verdict 一致 + 轴漂移 ≤1 → machine-positive | limited+完整展示 / complete+缺图 / capture 失败 / cleanup 失败 / 任一闭包谓词 false → **非** machine-positive，**不产生 review 行、不执行 sentinel**；v1 aggregate 收到 authority/v2 → 固定码拒绝（不得「假装支持」） |
| CT-3 | target 落到播放器后读取呈现帧：其 canonical RGB24 hash == 已知 fixture 帧 hash == 该章 display PNG 的 `pixelSha256`；target digest 与 ENCODING §Hash DAG 3 前像逐字节相同 | 目标落在窗口外 ±1 tick → 拒绝且**不发 seek**；拿上一次 seek 的收据（>2 s）冒充本次 → 拒绝；呈现帧 hash 不符 → 失败且**不产出 receipt** |
| CT-4 | 一次真实大 bundle（12×8 MiB display PNG + 8×8 MiB semantic PNG + 16 MiB artifact）通过 prepared Python 子进程：exit 0、输出 ≤64 KiB、子进程 RSS ≤2 GiB、墙钟 ≤20 s | input 恰 256 MiB 与 256 MiB+1 均在**写入前**拒绝；输出 >64 KiB 拒绝；>20 s 拒绝；>2 GiB 拒绝 |
| CT-5 | 30000/1001 CFR、VFR、B frame、多视频流、section offset、长 GOP、稀疏短窗各自的独立 PTS / 像素 / 采集映射符合 | 不支持的映射 fail-closed；不得把 requested timestamp 当作 decoded time；ambiguous PTS 拒绝 |
| CT-6 | fence 先者胜；cancel 不被旧 terminal-task 早退吞掉；崩溃后已提交可重放、未提交仅清理不重解码；删除 ACK 前 readers 已关闭 | 每个边界崩溃后**无 staging 可见**、**无二次改写 D**、无 orphan worker、无 FD 泄漏 |
| CT-7 | 重算后仍可被检出 | artifact / catalog / manifest / seek / binding 各一字节变异后**rehash 通过也必须检出语义身份错**；各权威不可互代 |
| CT-8 | 计量准确；持久 1 GiB / 256 MiB 不越界；未删除对象仍计费；满额 507 保留旧 head | 每个预算的 exact 与 one-over；超限时**无 partial manifest** |
| CT-9 | local import 任务在 ASR 前删除原视频，v1 展示不变 | 新 display 操作对 local import **准入即 unavailable**，且 portal 借用计数为 0 |

---

## 5. Stage C / D / E、Manual Runtime、Chat/Know 尚需什么

### 5.1 Stage C — Visual Workspace（C0..C4）**：**全部未开始**

前置：`B-7 PASS`。当前 B-6 机器门为负（`0 complete / 0 limited / 0 blocked / 6 failed`，run `gc-b6b-20261103T190349Z`），B-7 因此 blocked。

| 包 | 计划内容 | 尚需的代码 / 测试 / 验收 |
| --- | --- | --- |
| C0 | 合同/所有权审计、当前 UI 基线、真实任务夹具登记 | **只产文档，不改产品**；需一份「现有 workspace 组件 ↔ C1..C4 目标」的所有权表 |
| C1 | 稳定真实帧预览 + 视频相对时间轴模型 | **依赖 CT-3（T24）**。现有 `MediaWorkspaceShell.tsx` 只渲染 display frame 与既有语义缩略图，**没有时间轴轴、播放头、相对时间标签**；需新增 timeline axis / playhead 组件与相对时间格式化 |
| C2 | 滚轮、指针、键盘、缩放、播放头、双向 seek + 收据 + stale-task fencing | 需新增 seek receipt writer（必须绑定本次 seek 的单调序号，呼应 T24 的旧收据拒绝）；需键盘与指针两条路径的独立断言 |
| C3 | 证据支撑的概念图、端点闭合、可拖拽且可持久布局，保留旧任务渲染 | 按 `v3-5.10-media-experience-repair-plan.md` §Contract 4：`vis-timeline` 与 React Flow 的**配置、生命周期与数据合同先修**，Draw.io 嵌入延期；需端点闭合断言（每条关系两端都指向存在的 evidence） |
| C4 | 响应式 / 可访问性 / 错误 / 恢复加固 | 四视口（360/420/768/1280）、Axe serious/critical=0、键盘主流程 |

退出条件（连续计划 `:145-147`）：真实帧、seek 有效、无布局闪烁、只用相对时间、图证据闭合、四视口检查、键盘/ARIA 检查、旧任务兼容、cleanup 为 0、Fatal/Major 为 0；末尾**一次合并真实 Chrome 验收**。

### 5.2 Stage D — Exports（D0..D4）**：**全部未开始**

前置：Stage C PASS。D0 是合同冻结（导出衍生合同、风格注册、授权与存储所有权），D1..D4 是一批离线可做；**外部 Provider 生成与最终真实任务矩阵属单独授权的阶段验收**，不属于 `offline_repository`。退出：五种不同输出、选定范围闭合、可重复 hash、**不把生成图当源帧**、cleanup 为 0、Fatal/Major 为 0。

### 5.3 Stage E — Integrated Product Exit（E0..E4）**：**全部未开始**

前置：Stage D PASS。E0 冻结六视频交互/内容矩阵与人工脚本；E1 自动回归；E2 独立内容与交互评审；E3 一次最终稳定候选的 H01..H10 + 最小 V3-5.1 人工评审；E4 汇总 A–E 证据且不改写历史。连续计划 `:177` 明文：「Human and independent rows cannot be automated or inferred.」

### 5.4 Manual Runtime（`V3-1.4 Manual Companion Runtime`）：**有真实代码，但 G1 全链未证明**

该名称出自 `v3-chat-know-development-plan.md:35`（**不是** `Manual Runtime` 字面词；全仓只有本轮提示词里出现过该字面词）。

已有真实实现（只读确认）：

- Runtime 路由：`app.py:954 GET /v1/companion/status`、`app.py:963 POST /v1/companion/sessions`、`app.py:991 POST /v1/companion/stop`
- 扩展：`src/modules/knowledge_workspace/LocalRuntimeAccess.tsx`（含 `local-runtime-status` testid）+ `LocalRuntimeAccess.test.tsx`；`entrypoints/sidepanel/main.tsx` 引用
- Runtime 测试：`services/local-runtime/tests/test_v3_companion_runtime.py`
- e2e：`apps/chrome-extension/e2e/v3-companion-runtime-e2e.mjs`（npm `e2e:chrome:v3-1.4-companion`），已断言 wrong-Origin 被 403 且 `V3_COMPANION_ORIGIN_MISMATCH`

尚未证明/尚缺：

- G1（`v3-chat-know-acceptance-plan.md:9`）要求的是「**点击桌面 Navia 图标启动**；在设置查看状态；停止并重新启动；首次配对后无需重复输入 token；停止前提示任务影响；秘密扫描 0 命中」。现有 e2e 覆盖的是**已配置进程 + Origin 拒绝**，不是桌面图标/launch bridge/配对句柄/后台自启禁止。
- 尚需产品面：桌面启动图标、launch bridge、配对句柄（一次性、短期 lease）、Runtime 状态 API 的产品呈现与停止前的任务影响提示。
- 边界：不得改 V3-1.3 的 exact-Origin、one-shot channel、短期 lease、秘密隔离。
- **不得把「V3-1.3 PASS」当成 V3-1.4 PASS**：Chat/Know 计划明确「redo = 否（V3-1.3）」，但 V3-1.4 本身是新增工作包。

### 5.5 Chat / Know

**规格状态**：两份规格都写着 `DOCUMENT CANDIDATE / IMPLEMENTATION NO-GO`（`v3-chat-know-product-convergence.md:3`、`v3-chat-know-development-plan.md:3`）。前置 `V3-0X 产品收敛冻结` **未完成**；其退出「只允许用户批准下一阶段；不产生产品 PASS 声明」。**因此 Chat/Know 目前处于「规格存在、实现未授权」状态**，不能进入实现批。

已有代码（只读确认）：`src/modules/knowledge_workspace/` 有 `KnowledgeWorkspaceShell.tsx`、`KnowledgeDraftCard.tsx`、`KnowledgeItemsPanel.tsx`、`KnowledgeQuickSurface.tsx` + test、`SaveToKnowledgeCard.tsx`、`SourceDetailReader.tsx`、`AskWithSourcesPanel.tsx` 等；`runtimeClient.ts` 已有 `ContextEnvelope` / `KnowledgeDraft` / `KnowledgeItem` 类型。**但这些是 V1.2/V2 时代产物，不是 V3-0X 收敛后的 Chat/Know 现状**——「不把历史 prototype 当现行 PASS」在此适用。

尚需：

| 工作包 | 尚需内容 |
| --- | --- |
| V3-0X | 权威 PRD 增量、L0 架构、交互原型、总开发/验收计划、风险 ADR；**产出物只有文档** |
| V3-1.4 | 见 §5.4 |
| V3-4.1 | `ContextEnvelope` / `KnowledgeDraft` / 最小 `KnowledgeItem` 投影；Chat 内提取·预览·编辑·取消·保存；Know 的真实列表·详情·标签·自定义字段·排序·归档·普通删除；**移除产品路径中的 Mock 成功态**；重启恢复必须用真实本地数据 |
| V3-5 扩展 | 主导航收敛到 Chat/Know，Settings 辅助，Agent/Debug 不进生产导航；新链 `web→Chat`、`video→Chat`、`extract→confirm→Know edit→source jump-back`；**原 H01..H10 不改写**，新增 `CX-H01..CX-H06` |
| V3-6 扩展 | 原 12 页 B 站单 run 分母不变；同 build 追加普通网页固定样本、KnowledgeDraft/KnowledgeItem 事务、Runtime 手动生命周期、Chat/Know UI 证据 |
| V3-7 | 只读重算原 V3-5 H01..H10 + V3-6 12 页 + 新 CX-H01..CX-H06 / Chat/Know 分母 |

**验收分母**（`v3-chat-know-acceptance-plan.md`）：G1 手动本机服务 / G2 当前网页 Chat / G3 B 站视频 Chat / G4 知识提取 / G5 Know 管理 / G6 信息架构；自动化门槛含 360/420/768/1280 四视口、Axe serious/critical=0、键盘主流程、普通网页与 B 站真实数据同一 production candidate build、cleanup barrier、公开包 secret/path/profile 扫描 0 命中、PRD 检视逐项回答且无 N/A；人工最小 6 步。

**文档冲突（我标注，不裁决）**：开发计划声明「新增 `CX-H01..CX-H06` 核验 Runtime/Chat/Know 体验」，但验收计划只定义了 `G1..G6`，**两份文件之间没有 CX-H01..CX-H06 与 G1..G6 的对应表**。编号体系不统一，必须在 V3-0X 收敛时统一，否则最终审计的分母无法确定。

---

## 6. 哪些极端变体可以后置，哪些必须保留

**这是建议，不改变任何冻结要求。** 后置的含义是「不挤进同一个批，可以排在后面」，**不是「可以不做」**——所有义务最终仍须闭合。

### 可以后置（低风险、可排后）

| 项 | 理由 |
| --- | --- |
| T14 的 B frame / 多视频流 / section offset / 同 duration 异 origin | 真实 B 站源是 CFR 单流；这些变体主要防的是解码器通用健壮性，不是当前分母的必答题 |
| T16 的多视频流选择 | 同上 |
| T27 的长 GOP / 稀疏短窗 / 源不足 2 GiB | 可用合成夹具补，不必与真实分母耦合 |
| T18 全预算矩阵 | 除 one-over 关键路径外，其余可拆批 |
| T20 的 artifact / catalog 变异 | 可与 seek / binding 变异分两轮 |
| T11 的每个崩溃边界 | 可先做 write/fsync/rename/commit 四个关键边界，其余后置 |
| P3 的独立 focused 测试文件 | 是护栏质量改进，不是义务缺失；可与 CT-5/CT-6 顺带落地 |

### 必须保留（内容身份 / 安全 / 原子发布 / 日常播放）

| # | 项 | 理由 |
| --- | --- | --- |
| 1 | **T22 的 v2 machine-positive 计算**（CT-1 + CT-2） | 后置 = 机器门无法被正确计算 = 任何 v2 候选的 PASS/NO-GO 判定都不可信。这是「授权机器门」本身的正确性 |
| 2 | **authority/v2 与 review-bundle/v2 的生产者与显式版本派发** | 后置 = 版本族混用，违反 ENCODING「One new candidate uses one protocol and one bundle family」「Unknown and mixed versions fail」；也违反 v1 字节不变原则 |
| 3 | **T24 真实本地播放器呈现像素 + 旧收据拒绝**（CT-3） | 日常播放正确性；且是 Stage C C1/C2 的技术前置 |
| 4 | **T10 / T11 的 fence 与崩溃原子性** | 原子发布：无 staging 可见、已提交可重放、未提交不重解码、无二次改写 D |
| 5 | **T13 读租约与删除 ACK 的先后** | 越权读取；删除确认前必须先关 reader |
| 6 | **T04 / T05 / T06 缓存租约与撤销** | 内容身份 + 源生命周期（不延长留存、不豁免驱逐、先撤销后删） |
| 7 | **T19 隔离**（网络、外部媒体、内存、输出上限、进程包含） | 安全边界；已有证明，应保持 |
| 8 | **T03 绑定逐字段比对** | 内容身份；每个字段单独变异都必须拒 |
| 9 | **T12 进程与清理**（子孙进程、父退出、FD、删目录失败） | 泄漏与清理完整性 |
| 10 | **T26 执行闭包** | 已证明；新增 v2 契约文件必须同步进 `EXECUTION_CLOSURE_FILES`，否则密封闭包会漏 |

---

## 7. 最短到人工预览的路线 vs 最终验收

### 7.1 最短到人工预览（不含任何最终验收结论）

**前提**：CT-3 完成（T24 真播放器像素证明）+ 一个**本地合成视频**任务（不依赖 B 站真实源、不依赖 Provider、不依赖 Cookie）。

**能给用户看到的**：本地合成视频 → 侧边栏 Chat → 该章的 display PNG → 点击章节 → 播放器精确跳到该帧 → 画面与 fixture 逐像素相符。

**这条路线不需要**：Provider、B 站六个冻结源、Cookie、盲评、sentinel、新授权、六源候选。

**这条路线不能证明的**：comprehension 质量、六源分母、机器门、B-6 / B-7、Stage C 的任何一条退出条件。它只是**产品正确性的一条纵切片**。

### 7.2 最终验收还差什么

顺序（不可跳）：**B-6 机器正**（六源 + display closure + v2 家族）→ **独立 host 评审 + order-3 双会话 sentinel** → **B-7 独立复算** → **Stage C（C0..C4）** → **Stage D（D0..D4）** → **Stage E（E0..E4）** → **人类 H01..H10 + CX-H01..CX-H06 签署** → **V3-6 12 页 + web/Know 单 run** → **V3-7 独立只读审计** → **V3-CLOSEOUT-R 项目/流程复盘**。

其中 B-6 机器正**当前被 §3.3 的 v2 机器门缺失直接卡住**：即便拿到新授权，v2 家族的机器门也算不出来。

### 7.3 任务级工作量范围（**不承诺 Provider 成功率，不承诺墙钟交付日期**）

单位：人日。前提已逐条列出。

| 任务 | 范围 | 前提 |
| --- | --- | --- |
| CT-1 v2 接线与生产者 | 3–6 | 需先冻结「v2 mode 如何被官方入口显式 dispatch」的形状（不允许靠继承环境变量） |
| CT-2 v2 aggregate adapter | 2–4 | **依赖 D1 对 T22 闭合范围的裁决**；读法 A 之下本批工作量降到 0（只接线） |
| CT-3 T24 真播放器 | 2–4 | D1 packet 已允许 headless local-player tests；需自有合成视频 + 自有 headless 上下文 |
| CT-4 传输与资源边界 | 1–2 | 需一次真实大 bundle 的机器（8 MiB PNG × 20 的磁盘与内存预算） |
| CT-5 decoder 变体 | 2–4 | 夹具作者需独立给出 expected，不得由被测 decoder 生成 |
| CT-6 barrier / 崩溃 | 3–6 | 需要跨进程 barrier；不能用 sleep |
| CT-7 验收变异 | 1–2 | |
| CT-8 预算矩阵 | 1–3 | |
| CT-9 T07 | 0.5–1 | |
| I1 合并 checkpoint | 1–2 | **Codex 所有，不在本轮范围**；且 I1 面对的是一棵 235 条变更的脏树 |

合计（不含 I1）：**约 15.5–32 人日**。这只是补齐 GC-B6AE 关闭义务的量级，**不是 V3 剩余工作量的量级**——V3-6 / V3-7 / Stage C / D / E / 人工签署是项目级剩余工作，不适合用任务级估算表达，本文件不给日期。

---

## 8. 最重要的三项缺口

1. **v2 家族没有生产者，T22 的闭合范围在冻结文本里互相矛盾。**
   `b6_authority.mjs:14` 仍发 `candidate-authority/v1`，`review_bundle.mjs:41` 仍发 `review-bundle/v1`，`b6_aggregate.mjs` 无 v2 adapter，authority/v2 全仓无生产者；同时 `NAVIA_B6_DISPLAY_MODE` 只在 `run_one_bvid.mjs:2606` 被读，官方入口不派发 v2。结果：**v2 的 machine-positive 算不出来**，v2 候选的 PASS/NO-GO 无可信机器门。而 ENCODING:296-298 把 adapter 写成 "later"、D1 packet:43-45 又说 T01..T28 mandatory——**这两句必须由 D1 adjudicator 裁决，我未裁决**。

2. **T24 没有真实本地播放器执行，且它是 Stage C 的前置。**
   target 精确性与 digest 已证明，但**呈现帧像素从未被证明**——这是读码可确认的事实。另外，`MediaDisplaySeekReceipt` 上我未看到绑定本次 seek 的单调序号或时间戳；**「这是否构成身份漏洞」是 I1 的待核假设，不由字段缺失直接裁定**，可能另有绑定来源。这条缺口（呈现像素缺失）直接挡住 Stage C `C1`/`C2`，越晚补越贵。

3. **P5 有三项 ENCODING 强义务既没实现、也没有 T 编号。**
   「large valid PNG bundles / exact+one-over transport-resource limits / cleanup」只有一条 16 字节的传输负例；「v2 acceptance mode 的官方接线」不存在。这三条**不在 T01..T28 表里**，所以任何基于 T 表的覆盖率统计都不会显示它们缺失——覆盖映射本身有洞。

---

## 9. 只读证据索引（本文件的事实来源）

- 坐标：`docs/active/project/design/v3-execution-control.json`
- D1 包：`docs/active/project/design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md`
- 义务矩阵：`docs/active/project/design/gc-b6ae-chapter-representations/02-workpacks-and-acceptance.md`
- 冻结编码：`docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md`
- P1..P5 证据：`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/{00-decision.md,01-t01-t28-map.md,02-capability-receipt.json,03-verification.md}`
- 阶段路线：`docs/active/project/design/v3-continuous-development-and-acceptance-plan.md`
- Chat/Know：`docs/active/project/design/v3-chat-know-development-plan.md`、`v3-chat-know-product-convergence.md`、`v3-chat-know-acceptance-plan.md`
- 媒体体验：`docs/active/project/design/v3-5.10-media-experience-repair-plan.md`
- 方法论：`docs/active/project/design/project-stage-workflow.md`

**再次声明**：本文件是计划贡献，不是审计结论，也**不构成实施授权**。当前门是 I1 独立复核（`awaiting_independent_review`，`implementationAllowed=false`），不是实施。§5 的「已有实现」是对源码与测试存在性的只读确认，**不等于该能力的验收通过**；§4 的批次是建议，**不等于已获授权的实施**；§7.3 是工作量范围，**不是交付日期**；§3 的 `proved` / `partly proved` 均为**交接文件的声明**，**未经独立认证**，其闭合与否由 I1 判定。
