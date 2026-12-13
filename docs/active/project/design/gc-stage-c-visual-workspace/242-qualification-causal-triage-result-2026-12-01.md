# 242 集中验收因果归组与记录补正（只读）

Task: task_3b1272467160 / dispatch ctx_b1949f38a397（承接 task_1cd34ee84ba9 / ctx_1c010f455284）
本卡是**只读归组**：未改任何产品、测试、守卫、治理控制或历史结果；未执行/收集 L3 模块；
未读任何已销毁的资格 DATA/CODE 根；唯一新增文件是本报告与相邻 JSON receipt。
原结果 `242-consolidated-qualification-result-2026-12-01.md/.json` **原样保留**，补正全部另写。

## 0. 冻结输入核对（先后各一次，均相同）

| 输入 | 结果 |
|---|---|
| 产品 9 pins（242-preview-package-source-freeze-2026-11-30.json） | 探针前后逐字节相同 |
| 测试隔离 3 pins | 探针前后逐字节相同（b3e2428a…／fe7153e3…／90af187b…） |
| 持久原始 CODE（operator_isolation，只读） | 未写入；guard/carrier 由它机械重构后逐字节等于 259196…／c49fbcbb… |

## A. 审计补正（只从已看过的工具输出与现存合规记录）

### A1. 上批实际失败 case、命令与真实退出

| 域 | 命令 | exit | 计数 | 曾持久化的日志摘要（已看过的输出） |
|---|---|---|---|---|
| Runtime | `pytest tests/ -x -q --tb=short --durations=15`（原 guard + 原 carrier） | 1 | 193 passed / 1 failed（fail-fast，其后未跑） | 首败节点 `tests/test_v2_data_service_client.py::test_v2_data_service_client_probe_connected_and_schema_valid`；拒绝类别 `validation refused an unowned network endpoint`；耗时 58.42s |
| Frontend | `npm run typecheck` → `npm test` → `npm run build` → `npm run build:e2e` | 0 / 1 → 0 → 0 / 0 | Vitest 102 files / 1026 tests；两次被记录的执行器环境更正后全过 | 首败文件 `e2e/validate-v2-external-brain-productization-report.test.mjs`；失败文本 `jsonschema runner failed: … ModuleNotFoundError: No module named 'referencing'` |
| Harness | `node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview` | 1 | 95 文件被选 / L3 canary 1 个 deferred 未跑 / 1809 tests / 1779 pass / 30 fail | 失败族：action_ledger（`additionalTasks is not defined`）、S5/H1/R1/R4/P2、J2/J3/J5/R3.7/R5.3/R8.3（`the candidate must prepare: EXECUTION_CLOSURE_TOOL_BINDING_INVALID`）、磁盘相关（`free disk is 665423872 bytes; at least 4294967296 are required`） |
| Other（Node） | `node --test` × 18 个清单模块 | 1 | 197 tests / 191 pass / 6 fail | `PX6_T04_EVIDENCE_MUTATED: snapshot commit checkout failed: error: unable to write file …`；`EXTERNAL-INPUT BLOCK: … free disk …` |
| Other（Python） | pytest 两组：runtime-modules / repo-scripts | 0 / 1 | runtime-modules 68 passed；repo-scripts 302 pass / 26 fail / 2 errors | `ValueError: historical D1 reference drift`（verify_gc_b6ae_contracts.py:28）；`AssertionError: Regex pattern did not match.`（test_verify_gc_b6b_source_proof_policy.py:180）；`bilibili_learning` 两模块收集期 ERROR |

**时刻**：上批各域根的**精确**开始/结束时钟时刻 UNKNOWN（只留下工具输出里出现过的顺序与单步时长）；
已证实的只有：Runtime pytest 用时 58.42s、前端 Vitest 494.88s/1026 项、上批交回时间戳
`2026-11-30T18:33:47Z`（该次 worker_done 的 autoReleaseAt）、本卡各探针根的开始/结束见 §B。

**曾持久化的日志**：上批四个域根的原始日志只在该批 owned 根内存在，**已随根销毁**，其内容不可再回读；
上表只复述当时工具输出里已出现的结构事实，不追溯编造正文。

### A2. recordedAtUtc 的日历标签与观察时间

原 receipt 写 `recordedAtUtc = 2026-12-01T00:00:00Z`，该值在交付时**位于未来**（交付时刻为
`2026-11-30T18:33:47Z` UTC，对应本地日历日 2026-12-01）。因此它是一个**本地日历标签**，不是观察时刻。
本卡以 UTC 记录实际观察时刻；原文件按要求原样保留、不追改。

### A3. 「协调者并发修改导致失败」→ 改记因果 UNKNOWN

上批把治理/历史类失败归因于「协调者在本批执行期间并发修改了控制与校验器」。该归因**只基于 mtime**，
没有实际运行起止与前后字节摘要，按本卡纪律**改记为因果 UNKNOWN**。

可作为**当前事实**复现的（不是对上批的追认）：在当前树、`python3 scripts/verify_v3_execution_control.py`
自身返回 OK，而 `scripts/test_verify_v3_execution_control.py` 的断言期望旧消息
（"allowed files" / "source-scope binding" / "contract root" / "unconsumed child" / "binding bytes drifted"），
当前校验器实际抛的是 `temporary Codex takeover is outside its before-Stage-C scope` 与
`web source-return scope schemaVersion invalid` → **校验器与其测试夹具当前不同步**（当前事实 ✓）。

### A4. 上批 Other Python 组的 L3 选择偏差（如实保留）

上批 Other 的 Python 组用**目录清单**取模块，包含了两个 **L3** 文件
`bilibili_learning/test_llm_providers.py`、`bilibili_learning/test_video_outline.py`，
它们在生产 preview 选择器里是 **deferred**；由此产生 2 个收集期 ERROR，**超出本批选择边界**。
- 发生收集：事实 ✓（模块被 import，收集期 ERROR ✓）。
- 是否发生实际外部调用：**UNKNOWN**（收集期失败 ⇒ 测试体未执行 ✓；但导入期行为未调查 ✓）。
- 是否访问配置/凭据：**UNKNOWN**（本卡未导入这些文件、未读其密钥库 ✓，按边界不做补证）。

下一次的选择**只从生产 preview 选择器取**：`docs/active/project/design/v3-test-inventory.json`
共 414 条，preview 相 **selected 411 / deferred 3**，3 个 deferred 恰为上述两个 L3 与
`scripts/stage_b_b5_3/test/canary_bvid1.node-test.mjs`（L3 canary）。**不使用目录 glob** ✓。

### A5. 前端 PASS 的措辞边界

保留为**执行者报告**：typecheck exit 0、Vitest **102 文件 / 1026 项**、两个构建 exit 0、当前构建产物为
e2e 身份（产物内含 e2e bridge 全局量）。**不声称完整可追溯证据已齐备** ✓：上批的原始前端日志已随根销毁，
不可回读；构建时刻不追认；本卡**未重跑前端** ✓（只对当前仍在的构建作前瞻摘要 ✓）。

## B. 最小因果探针（全新 /dev/shm 根，原守卫，≤256 MiB，≤1800s）

### B1. 守卫对 loopback fixture 的接受边界 —— **并纠正上批的归因**

探针（`/dev/shm` 新根，原 carrier + 仅两处已审查摘要字面量更新后的原守卫 259196…/c49fbcbb…）：
先证明原 `binding_acquisition_fixture.operator_bootstrap_state()` 为 **verified** ✓，再用仓库自带的
`declare_owned_validation_listener` 声明桥证明 **owned 子进程** HTTP fixture（`python -u -m http.server`
127.0.0.1 正端口，至多一次 GET）✓，并对照同进程 `ThreadingHTTPServer` ✓。

| 环境 | owned 子进程 GET | 同进程 GET |
|---|---|---|
| **继承环境（含 ambient `http_proxy=http://127.0.0.1:10808`）** | AssertionError（`validation refused an unowned network endpoint`） | AssertionError（同） |
| **去代理环境（unset http_proxy/https_proxy/HTTP_PROXY/HTTPS_PROXY/all_proxy/ALL_PROXY）** | **200 ✓** | **200 ✓** |

守卫决策追踪（观察、未改守卫）：受代理影响时连接目标被改写为 **127.0.0.1:10808**（代理端口），
守卫的端点归属表里没有该端口 ⇒ 拒绝；去代理后连接目标就是 fixture 自己的端口，
注册表记录存在且 `runId/port/host/start/fd link/marker` **全部满足** ⇒ 接受。

**纠正**：上批 Runtime 首败的真实原因是**执行器环境继承了 ambient 本地代理**
（`http_proxy/https_proxy=127.0.0.1:10808`，而 urllib 的 no_proxy 不支持 `*` 通配），
**不是**「守卫不覆盖进程内 listener」。守卫对 owned 子进程与同进程 listener **都接受** ✓。

**直接验证**：在去代理的 /dev/shm 新根、原守卫下运行
`pytest tests/test_v2_data_service_client.py tests/test_v3_asr_model_manager.py` ⇒
**27 passed，exit 0** ✓ ⇒ 这两个 Runtime HTTP fixture **不需要任何源码/测试改动** ✓，
需要的是**合格执行环境清除代理变量** ✓。

### B2. 治理/历史 source-proof 的最小重现

新根、去代理、原守卫下运行 `scripts/test_verify_gc_b6b_source_proof_policy.py` ⇒
**9 failed / 74 passed，exit 1** ✓（与上批同一组 ID ✓）：
- `test_draft_is_not_implementation_or_behavior_approval`、`test_actual_frozen_package_and_repeatable_integrity`
  ⇒ `ValueError: historical D1 reference drift`（`scripts/verify_gc_b6ae_contracts.py:28` 的同一 require 族）；
- 7 个字节绑定/不可变用例 ⇒ `AssertionError: Regex pattern did not match.`
  （`scripts/test_verify_gc_b6b_source_proof_policy.py:180`，期望 `preceding D1 byte drift`，
  实际先抛 `historical D1 reference drift`）。
归因：检查器的**历史 D1 引用摘要**已与当前树不符 ⇒ 字节绑定断言不可达（**不是**代理、**不是**空间 ✓）。

### B3. action_ledger 的词法依赖（真实组合核对）

`scripts/stage_b_b5_3/test/action_ledger.node-test.mjs:37` 用正则
`/const reconcilePreviewAttempts = \(\) => \{([\s\S]*?)\n    \};/` 从 runner 抽取回调体（1244 字符），
用 6 个形参求值。被抽体真正自由且未由测试提供的标识符是 **`additionalTasks`**，
它在 `scripts/stage_b_b5_3/run_one_bvid.mjs:4378` 声明（`const additionalTasks = new Map();`），
**位于抽取窗口之外** ⇒ 求值抛 `ReferenceError: additionalTasks is not defined` ✓。
最小对照（去代理 + RAM 根）复现同一失败 ✓ ⇒ 与代理、空间、准备环境均无关 ✓。
修复方向：**补测试上下文**（把该声明一并抽取或作为形参提供），**不得改冻结 runner 迎合提取器** ✓。

### B4. harness 对照：空间不足 vs 缺准备环境（RAM 根，去代理）

最小对照（3 个模块，44 tests）：`b6lr7_sealed_preflight_runtime`（快照族）**通过** ✓ ⇒ 上批该族的失败是
**空间不足**（WSL 根盘已满）✓；`b6j_dependency_parity`（J2 族 8 项）与 `action_ledger` **仍失败** ✓
⇒ 该族是**缺已准备资格环境**（候选锁/依赖身份/preflight 绑定），不是空间 ✓。

### B5. 探针根引用（digest/截止/销毁/owned0）

| 根 | 用途 | 分配上限 | 实际用量（blocks） | owned 退出 | 精确删除 | 残留扫描 |
|---|---|---|---|---|---|---|
| /dev/shm/navia-qual-triage-…（2 个） | B1 守卫探针 | 256 MiB | 57344 B ×2 | 探针 exit 0；子进程 SIGTERM → exit -15 ✓ | 已删 ✓ | 0 ✓ |
| /dev/shm/navia-qual-contrast-… | B4 harness 对照 | 256 MiB | 61440 B | node --test 正常退出 ✓ | 已删 ✓ | 0 ✓ |
| /dev/shm/navia-qual-sourceproof-… | B2 source-proof 重现 | 256 MiB | 249856 B | pytest exit 1 ✓ | 已删 ✓ | 0 ✓ |
| /dev/shm/navia-qual-runtimefix-… | B1 fixture 验证 | 256 MiB | 1249280 B | pytest exit 0 ✓ | 已删 ✓ | 0 ✓ |

每个根：当前用户所有、0700、独立 run id、开始前确定截止（start+1800s，未延长）；删除前确认无存活
owned 后代（进程表按根特征核对，0 命中 ✓）；删除后 /dev/shm 无该根残留 ✓。未改 mount、未清用户数据、
未降低原 4 GiB 磁盘门 ✓。

## C. 交付

### C1. 原结果的补正（独立列出，不改原文件）

1. Runtime 首败归因：改为「执行器环境继承 ambient 本地代理」✓（B1 已证），并记录该纠正同样影响
   上批 Harness/Other 的 urllib 型子进程失败 ✗（**未逐条重验** ⇒ 其余同族失败的具体占比 UNKNOWN ✓）。
2. 「协调者并发修改导致失败」⇒ 因果 UNKNOWN ✓（A3 ✓）；改为可复现的当前事实：治理校验器与其测试夹具不同步 ✓。
3. recordedAtUtc：日历标签 vs 观察时间 ✓（A2 ✓）。
4. Other Python 组：L3 选择偏差 2 项 ✓（A4 ✓），下一次用生产 preview 选择器 411/3 ✓。
5. 前端 PASS：保留执行者报告口径，不声称完整可追溯证据 ✓（A5 ✓）。

### C2. 一次性 test-only 修复 allowlist（提案，本卡未实施）

| 优先级 | 文件（仅测试/fixture） | 原因 | 备注 |
|---|---|---|---|
| P0 | `scripts/stage_b_b5_3/test/action_ledger.node-test.mjs` | 抽取的回调体缺 `additionalTasks` 词法上下文 ⇒ `ReferenceError` | 补测试上下文；**不改**冻结 runner |
| P0 | `scripts/test_verify_v3_execution_control.py`、`scripts/test_verify_v3_execution_control_current_fixture.py`、`scripts/tests/test_verify_v3_stage_packet.py` | 校验器消息已变，夹具仍按旧消息断言 | 同步夹具期望 |
| P1 | `scripts/test_verify_gc_b6b_source_proof_policy.py` + 一个**受控源码夹具** | 检查器历史 D1 引用摘要与当前树不符，字节绑定断言不可达 | **保留冻结证据**；用受控源码夹具而非改历史 pins |
| P1 | `services/local-runtime/tests/` 内一个**最小 owned-child 测试助手**（新建，test-only） | 为需要 owned 子进程 HTTP fixture 的用例提供既有声明桥 | 仅在确有必要时；**当前两个 Runtime fixture 不需要**（B1 已证 27 passed ✓） |

**不在 test-only allowlist 内**（属环境/准备，不属源码）：ambient 代理变量必须从合格执行环境清除 ✓；
WSL 根盘容量（快照族需 RAM 根或先释放空间 ✓）；J2/J3/J5 等族需要协调者提供已准备的候选锁/依赖身份/preflight 绑定 ✓。

### C3. 未跑与 UNKNOWN 汇总

- 未跑：完整 Runtime tests/、95 模块全套、前端重跑、任何 L3、任何真实浏览器/媒体/Provider。
- UNKNOWN：上批各域根的精确时钟时刻与已销毁日志正文；bilibili L3 模块的导入期行为；
  上批 Harness/Other 中除已复现族外各失败的确切占比；「并发修改」的历史因果。
- 本卡不签独立/真实/人类 PASS；不消费 B 的 graph1；不启动可见窗口。

### C4. 编辑方式

本 CLI 环境仍**没有 apply_patch**；本卡为**只读**任务，新增文件由 heredoc 直接写入 ✓（未改任何既有文件）✓。
