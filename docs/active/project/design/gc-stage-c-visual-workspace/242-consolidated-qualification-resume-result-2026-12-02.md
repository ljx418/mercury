# 同包串行离线验收（续跑结果，ClaudeCode 执行者）

Task: task_702410c3a5c6 / dispatch ctx_83139dc85f7b（承接同一 Task 的中断批次
ctx_85ad146b11b7）。执行依据：`242-consolidated-qualification-execution.md`；
矩阵 owner=Codex（`242-consolidated-offline-qualification.json`）；fixture 评审
`242-test-isolation-source-ready-corrective-2026-12-01.json`；产品冻结
`242-preview-package-source-freeze-2026-11-30.json`。相邻结构化 receipt：
`242-consolidated-qualification-resume-result-2026-12-02.json`。

本卡是**只验证、不改源码**的串行执行：未改任何产品、测试、conftest、guard/carrier、
合同、阈值、Provider/model/key、历史证据或治理控制；未读取任何已销毁的 DATA/CODE 根；
未运行真实 Chrome/窗口、真实 Provider、用户媒体、图谱或任何 L3。仓库内唯一被重写的是
**既有构建命令的生成物**（`apps/chrome-extension/chrome-mv3-unpacked`，99 个文件）。
实施者运行测试**不等于**独立 PASS。

## 0. 准入与冻结核对（全部满足后才开始）

| 条件 | 当前 control（`nextClaudeCodeGate`） | 结论 |
|---|---|---|
| qualificationExecutor | ClaudeCode | 满足 |
| fullGatesAllowed | true | 满足 |
| claudeDispatchAllowed | true | 满足 |
| testFixtureChangesAllowed | false | 满足 → 本卡零源码写入 |

- 冻结哈希（只匹配、不刷新，执行前后各核对一次）：产品 **9 pins** 与 fixture **4 pins**
  全部**逐字节相同**；持久原始 CODE（`operator_isolation`）只读且 SHA 未变。
- **fixture pin 文档遗漏（如实记录，未编辑冻结文件）**：执行文档只列出 3 个 test-only pin，
  而独立 fixture 评审绑定 **4 个**（第四个是 `services/local-runtime/tests/binding_acquisition_fixture.py`）。
  本卡四个全部核对并相同；该遗漏只记录，不改文档。
- 选择器（从冻结策略重算）：**414 总数 / 411 selected / 3 deferred**，inventory drift = `[]`。
  3 个 deferred 恰为两个 L3 Provider 模块与 L3 canary；**没有任何 L3 运行**。
- manifest / 执行文档 / 源码冻结 / fixture 评审 四份摘要逐字节匹配。

### 真实守卫资产（各域新根内机械重构）

每域新根内由**持久原始 CODE**（只读）机械替换两处已审查摘要字面量
（ASR launcher `2bac71…`→`dd1d50c7…`；display 链 `93c811…`→`6c2a20fd…`），得到
guard SHA `25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e`（28918 字节）、
carrier `c49fbcbb…`（6069 字节）不变；文件 0600、目录 0700；原 CODE 未写入。
每个域先用原 `binding_acquisition_fixture.operator_bootstrap_state()` 证明 **verified**
（`{"state":"verified","version":"codex-operational-v2"}`，exit 0），再在同一合格入口跑目标。

## 1. 每域结果

| 域 | 根 | 命令 | 实际 exit | 计数 | 结论 |
|---|---|---|---|---|---|
| Runtime | 中断批次的根（已销毁） | 原 guard+carrier → `pytest tests/` | **1** | 1433 passed / **1 failed** / 1 skipped | **FAIL**（协调者权威事实，**未重跑**） |
| Frontend | 全新根 A | `npm run typecheck` → `npm test` → `npm run build` → `npm run build:e2e` | 0 / 0 / 0 / 0 | typecheck 0；Vitest **102 files / 1026 tests 全过**（520.17s）；两构建均 0 | **PASS** |
| Harness | 全新根 B | `node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview` | **1** | 95 文件被选（L3 canary 1 deferred，未运行）；**1821 tests / 1795 pass / 26 fail** | **NOT COMPLETE** |
| Other — Node | 全新根 C | `node --test --test-concurrency=1 <module>` ×23 | 22×0，1×1 | 22 个适用 node 模块**全部 exit 0**；第 23 个为 runner 错配（见 §2.2） | **PASS（22 个适用模块）** |
| Other — Python | 根 C（第一次）/ 全新根 D（第三次） | 原 guard+carrier → `pytest … <17 模块>` | 2 / 0 / **0** | 见 §2.3 | 第一次=配置失败；第二次=**无效**；第三次（全新根）**PASS：405 passed + 123 subtests** |
| interaction / private recorder | 未启动 | — | — | 见 §5 | **NOT_RUN** |

### 1.1 前端证据的失效与重跑（如实保留）

先前 1026 证据之后，`apps/chrome-extension` 有 3 个模块变更，因此该证据**失效**；
本卡在全新根内重新执行，命令、退出与计数如下：

- `npm run typecheck` → exit 0
- `npm test`（vitest run）→ exit 0，**102 files / 1026 tests 全过**，duration 520.17s
- `npm run build` → exit 0（production 身份）
- `npm run build:e2e` → exit 0（`NAVIA_E2E_BRIDGE=1`，**e2e 身份**；产物内含 e2e 专有消息类型）
  → 后续真实预览使用 **e2e** 产物。

执行器环境更正（如实保留）：首次进入本域时把 `python3` 解析到 venv 解释器（PATH 首位），
使测试 spawn 的 jsonschema 运行器具备 `referencing`；未改任何源码或断言。

### 1.2 Harness 的 26 个失败（按族归类）

| 族 | 数量 | 类别 |
|---|---|---|
| `EXECUTION_CLOSURE_TOOL_BINDING_INVALID`（候选锁 / 执行闭包 / 依赖身份未准备） | 21 | **缺已准备资格环境**（需协调者提供已准备的候选锁与依赖身份） |
| S5 ×3 + R8.3 ×1：`verified owned readiness / ASR assets` 缺失 | 4 | **缺已准备资格环境** |
| R3.7：候选锁在本环境不可写 | 1 | 同族（准备环境） |
| `webpage_readiness` 合成 headless fixture：获批的 Playwright Chromium（`/home/administrator/.cache/ms-playwright`，未下载、未读用户 profile）启动后**立即 SIGTRAP 退出** | 1 | 原因 **UNKNOWN**（主机根文件系统 100% 满为候选因素，未证实）；合成浏览器上限 1 已用尽，**未再启动第二次** |

与上批（`task_1cd34ee84ba9`）对照（事实差异）：`action_ledger` 的 `additionalTasks is not defined`
**已消失**（测试修正生效）；磁盘容量族失败**已消失**（本批各域根位于 `/dev/shm`，可用 7.8 GiB，
且 Node `TMPDIR` 在本域根内）；isolated real Runtime API 相 **6/6 通过**（真实 Runtime 在原守卫下启动）。

### 1.3 Other 域的三次 Python 尝试（如实保留，不改写结论）

| 尝试 | 根 | exit | 事实 | 分类 |
|---|---|---|---|---|
| 1 | 根 C | **2** | 收集期 `sqlite3.OperationalError`：`NAVIA_DB_PATH` 指向了目录 | **执行器配置失败**（非测试失败、非 PASS；无测试体执行） |
| 2 | 根 C（**复用**） | 0 | 405 passed + 123 subtests | **无效/不合格**（复用同一根，违反 fresh-root-per-run）；收据保留但**不计 PASS** |
| 3 | **全新根 D** | **0** | **405 passed + 123 subtests**（165.01s） | **PASS**（全新根、全新身份、`NAVIA_DB_PATH` 为真实 sqlite 文件且父目录先于 app import 创建、原守卫/carrier 不变） |

Source-proof Python 仅按批准方式加载历史夹具插件：`pytest -p qualification_historical_d1_fixture`
（CLI 传入，未编辑任何测试或守卫）。

### 1.4 Other 域 Node 组：runner 错配的如实分类

第 23 个模块 `apps/chrome-extension/e2e/validate-v2-external-brain-productization-report.test.mjs`
在 `node --test` 下退出 1，原因是它是 **Vitest** 模块（`package.json` = `vitest run`，
`vitest.config.ts` 无 include 覆盖，默认 `*.test.mjs` 命中），用错 runner 导致
`@vitest/runner` 上下文缺失。**分类为 wrong-runner / 无效重复，不是产品测试失败**；
该模块已被前端域 Vitest 102 files / 1026 tests exit 0 覆盖，**未重跑**。

22 个适用 node 模块（全部 exit 0）：

- `apps/chrome-extension/e2e/lib/r5CaptureActionInputPolicy.node-test.mjs`
- `apps/chrome-extension/e2e/lib/r5UserReachableLaunch.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxArtifactReader.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxDerivedFacts.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxExitAudit.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxHumanReviewSubmission.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxProductionPackage.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxProductionReport.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxProductionValidation.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxR3Contracts.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxR3Orchestrator.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxRawCollector.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxSnapshotComparison.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v2PxSnapshotReplay.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v3CredentialSecretScan.node-test.mjs`
- `apps/chrome-extension/e2e/lib/v3WpBVisibleSession.node-test.mjs`
- `apps/chrome-extension/e2e/lib/windowsExtensionInvocation.node-test.mjs`
- `apps/chrome-extension/e2e/lib/windowsOwnedAudioIsolation.node-test.mjs`
- `apps/chrome-extension/e2e/run-v2-px-r4-snapshot-revalidation.node-test.mjs`
- `scripts/tests/v3_test_policy.node-test.mjs`
- `services/local-runtime/navia_runtime/modules/agent_loop/sidecar/pi-agent-bridge/test/event-normalizer.test.mjs`
- `services/local-runtime/navia_runtime/modules/agent_loop/sidecar/pi-agent-bridge/test/session-manager.test.mjs`

被错误 runner 执行的 1 个：

- `apps/chrome-extension/e2e/validate-v2-external-brain-productization-report.test.mjs`

## 2. Inventory 对账（414 / 411 / 3）

| 分类 | 数量 | 归属域 | 本批覆盖 |
|---|---|---|---|
| services/local-runtime/tests/**.py | 175 | Runtime | **未跑**（Runtime 为协调者权威 FAIL，未重跑） |
| scripts/stage_b_b5_3/test/**.node-test.mjs | 96 | Harness | 95 已跑（1 个 L3 canary deferred 未跑） |
| apps/chrome-extension Vitest（含 .test.ts/.test.tsx/.test.mjs） | 102 | Frontend | 102 已跑全过 |
| 其余 Node（e2e/lib、sidecar 2 个、scripts/tests） | 22 | Other | 22 已跑全过 |
| 其余 Python（repo 校验脚本、模块级 tests、冻结的 test_web_preview_runtime.py） | 19 | Other | 17 已跑（2 个 L3 deferred） |
| **L3 deferred** | **3** | — | **未运行** |

414 = 175 + 96 + 102 + 22 + 19。分类依据真实 import/runner；未按后缀遗漏 mjs Vitest 模块，
未删文件、未降级任何回归、未把环境失败改成 skip。

## 3. 每根的身份、截止、退出与清理

| 根 | 声明截止 | owned 退出 | 精确删除 | 删除后扫描 |
|---|---|---|---|---|
| Frontend 根 A（`navia-qual-frontend-20261201T144528Z-118777`） | start+7200s = 16:45:28Z | 步骤退出 0/0/0/0 | 已删除 | 0 残留 |
| Harness 根 B（`navia-qual-harness-20261201T144546Z-119278`） | start+7200s = 16:45:46Z | 套件真实 exit 1 | 已删除 | 0 残留 |
| Other 根 C（`navia-qual-other-20261201T144615Z-119777`） | start+7200s = 16:46:16Z | Node 组完成、Python exit 2/0 | 已删除 | 0 残留 |
| Other-Python 根 D（`navia-qual-otherpy-20261201T161627Z-252240`） | start+7200s = 18:16:27Z | pytest 真实 exit 0 | 已删除 | 0 残留 |

删除前均确认无存活的 owned 后代（进程表按根路径与 owned run id 核对，0 命中）；未按名字/目录前缀
广杀或广删用户进程。原始日志只在本批 owned 根内处理，销毁前只做结构投影；未把正文/路径/secret/
Provider 身份写入公开证据。

## 4. 收尾检查

| 检查 | 结果 |
|---|---|
| `scripts/verify_v3_execution_control.py` | **exit 0**（V3 execution control OK，current=Stage C/H-PREVIEW） |
| `scripts/verify_v3_stage_packet.py` | **exit 0**（V3 stage packet OK，status=offline_qualification） |
| 冻结漂移 | 0（产品 9 pins + fixture 4 pins 执行前后逐字节相同；原始 CODE 未写） |
| 仓库写入 | 仅既有构建命令的生成物 `chrome-mv3-unpacked`（99 文件）；无其它源码/测试/守卫/合同/历史改动 |
| 隐私与额度 | Cookie 0、key 0、真实 Provider 0、用户媒体 0、图谱 0、L3 0、可见窗口 0、合成 headless ≤1（已用 1）、外部请求 0 |
| 环境 | 各域均**清除 ambient 代理变量**；Node `TMPDIR` 位于本域 `/dev/shm` 根内（未用 /tmp） |

## 5. 本批未覆盖项（NOT_RUN）与可复用不变证据

**interaction / private recorder（NOT_RUN）**：同构建四视口 360/420/768/1280 的**真实窗口**交互、
真实键盘与 ARIA 交互、真实旧任务（session history）与真实帧/seek 播放、合格私有 recorder 资格化
——本批 **NOT_RUN**（无另行 native/真实许可；未借矩阵启动可见窗口或用户媒体）。
其中可离线的对应面已由前端 Vitest（workspace router/shell、session history overlay、
media seek/timeline core、ARIA/键盘断言等 102 文件）与 Harness/Runtime 的对应模块覆盖；
**真实**交互面仍缺独立 native 许可。

**可复用不变证据**（本批重新核对仍成立）：

- 产品 9 pins 字节不变；fixture 4 pins 字节不变（第四个为 `binding_acquisition_fixture.py`）。
- canonical `services/local-runtime/tests/conftest.py`、`binding_acquisition_fixture.py`、
  guard/carrier 本批未改；持久原始 CODE 字节不变。
- 冻结的选择器可重算且零漂移（414/411/3）；execution-control 与 stage-packet 校验器自身 exit 0。
- 被冻结的 successor 候选与历史 forward patch 字节未动（仓库内无源码写入）。

**机器容量事实**：WSL 根文件系统在本批开始前已 **100% 满（可用 ~20 MB）**，仓库位于 `/mnt/c`
（可用 ~40 GB）；本批全部 owned 根置于 `/dev/shm`（可用 7.8 GiB），并以 `TMPDIR` 指向各域根内。

## 6. 实际阻塞与交接（不改源码、不建新平台）

1. **Runtime 域**：1 个失败 `tests/test_v3_b6b_source_producer_closure.py::test_spc_the_shared_catalog_is_a_bijection_of_the_actual_owner_sites`
   （1433 passed / 1 failed / 1 skipped，exit 1）——按协调者指示保留为 FAIL，未重跑。
2. **Harness 域 26 个失败**中 26 项全部落在「缺已准备资格环境」与「合成浏览器启动即失败」两类；
   前者需协调者提供已准备的候选锁/执行闭包/依赖身份/owned readiness 与 ASR 资产。
3. **合成 webpage_readiness fixture**：获批的 Playwright Chromium 在本机启动即 SIGTRAP 退出，
   原因 UNKNOWN；合成浏览器额度（1）已用尽，未重试，需协调者决定是否在磁盘/环境修复后另行授权。
4. **Other 域 Python**：根 C 的两次尝试分别为执行器配置失败与无效复用，均不计 PASS；合格结果来自
   全新根 D。

## 7. 声明

本批完成的是**这一批实际矩阵**的执行与如实记录：PASS 仅限 Frontend 域（typecheck、1026 个 Vitest
测试、两个构建）、Other 域的 22 个适用 node 模块与全新根的 17 个 Python 模块（405 passed +
123 subtests）；Runtime 为权威 FAIL、Harness 为 NOT COMPLETE、interaction/recorder 为 NOT_RUN。
未启动六源或 B7，未消费 B 的 graph1，未签独立/真实/人类/StageC/B/V3 PASS；
完整验收即使成功也只交回 Codex 准备下一实际预览。
