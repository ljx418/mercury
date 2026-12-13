# 集中离线验收结果（ClaudeCode 串行执行者，2026-12-01）

Task: task_1cd34ee84ba9 / dispatch ctx_1c010f455284
矩阵: 242-consolidated-offline-qualification.json（owner=Codex）；执行依据: 242-consolidated-qualification-execution.md
bootstrap 方案: 242-consolidated-qualification-bootstrap-plan.md；产品冻结: 242-preview-package-source-freeze-2026-11-30.json

本卡是**只验证、不改源码**的串行执行：未改任何产品、测试、conftest、guard/carrier、合同、阈值、
Provider/model/key、历史证据或治理控制；未读取任何已销毁的 CODE 根或旧 DATA；未运行真实
Chrome/窗口、真实 Provider、用户媒体、图谱或 B7/StageC 签署。实施者运行测试**不等于**独立 PASS。

## 0. 准入核对（全部满足后才开始）

| 条件 | 当前 control 值 | 结论 |
|---|---|---|
| qualificationExecutor | ClaudeCode | 满足 |
| fullGatesAllowed | true | 满足 |
| claudeDispatchAllowed | true | 满足 |
| testFixtureChangesAllowed | false | 满足 → 本卡零源码写入 |

冻结哈希核对（只匹配，不刷新）：test-only 三文件与 scope 声明**逐字节相同**；产品 9 pins 与
242-preview-package-source-freeze-2026-11-30.json **逐字节相同**（执行前后各核对一次）。

## 1. 真实守卫资产（各域新根内机械重构，验证资产，不是 guard 逻辑修改）

- 持久原始 CODE（只读）：operator_isolation 目录下 sitecustomize.py（原 SHA 87d34274…，28918 字节）与
  isolated_entry.py（原 SHA c49fbcbb…，6069 字节）。原 CODE **未写入**。
- 每个新根内按已审查的两处摘要字面量重构（ASR launcher 2bac71…→dd1d50c7…；display 链
  93c811…→6c2a20fd…），得到 guard SHA **25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e**、
  28918 字节；carrier 6069 字节、SHA c49fbcbb… 不变。文件 0600、目录 0700；未安装任何软件/模型，
  未复制用户密钥。
- 准入证明：每个域先用原 `binding_acquisition_fixture.operator_bootstrap_state()` 证明 **verified**
  （不是自建版本/哈希判断），再在同一合格入口跑目标。

## 2. 每域结果

| 域 | 命令 | 实际 exit | 计数 | 结论 |
|---|---|---|---|---|
| Runtime | 原 guard 下 `pytest tests/ -x -q --tb=short --durations=15`（pytest cache 指向本域 owned 根） | **1** | 193 passed / 1 failed（fail-fast，其后未跑） | **NOT COMPLETE** |
| Frontend | `npm run typecheck` → `npm test` → `npm run build` → `npm run build:e2e`（串行） | 0 / **0** / 0 / 0 | typecheck 0；Vitest **102 files / 1026 tests 全过**；两个构建均 0 | **PASS** |
| Harness | `node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview` | **1** | 95 个文件被选（L3 canary 1 个 deferred，未运行、不计 PASS）；1809 tests / 1779 passed / **30 failed** | **NOT COMPLETE** |
| Other | 18 个 Node 清单文件 `node --test` + 19 个 Python 模块分两组 pytest（原 guard） | 1 / 0 / **1** | Node 197 tests / 191 passed / **6 failed**；Python runtime-modules **68 passed (exit 0)**；Python repo-scripts 302 passed / **26 failed** / 2 errors | **PARTIAL** |
| interaction / private recorder | 未启动 | — | 见 §5 | **NOT_RUN** |

### 2.1 Runtime 域的失败分类（保留真实退出）

- 首个失败节点：`tests/test_v2_data_service_client.py::test_v2_data_service_client_probe_connected_and_schema_valid`。
- 失败类别：**守卫网络策略边界**，不是产品缺陷。测试自建的进程内 loopback HTTP fixture 被批准守卫的
  端点归属模型拒绝（`validation refused an unowned network endpoint`）。同一拒绝在**不含任何仓库代码**
  的最小探针中可复现（进程内 ThreadingHTTPServer + urllib 往返），因此与本批源码无关。
- 同一守卫下**被 spawn 的子进程**（harness 域的 isolated Runtime API）**通过**：守卫的端点归属模型覆盖
  拥有子进程，不覆盖同进程内监听者。

### 2.2 Frontend 域的两处执行器环境更正（如实保留）

第一次 `npm test`（exit 1，7 failed，同一 validate-v2 文件）由**执行器环境**造成：本域把 HOME 绑到
owned 根后，测试 spawn 的 `python3` 落到用户 site-packages 之外，jsonschema 运行器缺 `referencing`。
更正为合法工具链（venv 解释器在 PATH 首位）后同一命令 **102 files / 1026 tests 全过**。两次退出都记录在案；
未改任何源码或断言。

### 2.3 Harness 域的 30 个失败（按族归类，未逐条改写）

| 族 | 数量级 | 类别 |
|---|---|---|
| action_ledger「actual preview callbacks compose with the strict production ledger」 | 1 | **源码/测试错配**（非本批引入）：该测试从 run_one_bvid.mjs 抽取 `reconcilePreviewAttempts` 体求值，而该体引用了抽取区外的 `additionalTasks`。该引用在本次媒体包改动之前即存在（本卡 diff 只含 scope 两处） |
| S5 / H1 / R1 / R4 / P2（快照、准备、就绪组合、账本、编排） | ~15 | **缺已准备资格环境**：需要 sealed candidate lock、准备好的依赖身份、准备好的解释器与快照根；本批不创建这些身份 |
| J2 / J3 / J5 / R3.7 / R5.3 / R8.3 | ~14 | 同上（依赖闭包、preflight 与 child 身份绑定、候选锁） |
| 其余 | — | 与 **机器磁盘容量**相关：WSL 根文件系统在本批开始前已 100% 满（610 MB free，阈值 4 GB）→ 快照 checkout 与 visible-session preflight 正确 fail closed |

### 2.4 Other 域的失败分类

- Python repo-scripts（26 failed / 2 errors）：`test_verify_gc_b6b_source_proof_policy.py` 的
  「before 字节绑定」组因当前树已前进而失配（陈旧绑定，非本批引入）；
  `test_verify_v3_execution_control*.py` 与 `test_verify_v3_stage_packet.py` 的失败源于**协调者在本批
  执行期间（16:25–16:27Z）更新了 v3-execution-control.json 与 verify_v3_execution_control.py**
  （两者与各自的测试不再同步；当前 `python3 scripts/verify_v3_execution_control.py` 自身已 OK）；
  `bilibili_learning` 两个模块为收集期 ERROR。
- Node（6 failed）：4 个 PX6/快照组受脏树/磁盘容量阻断；1 个 visible-session preflight 因磁盘容量
  fail closed（明确的 EXTERNAL-INPUT BLOCK）；1 个 validate-v2 文件级失败。

## 3. Inventory 对账（414 模块）

| 分类 | 数量 | 归属域 | 本批覆盖 |
|---|---|---|---|
| services/local-runtime/tests/**.py | 175 | Runtime | 已跑（fail-fast，域 NOT COMPLETE） |
| scripts/stage_b_b5_3/test/**.node-test.mjs | 96 | Harness | 已跑（preview 相；L3 canary 1 个 deferred 未跑） |
| apps/chrome-extension **Vitest**（含 .test.ts/.test.tsx） | 101 | Frontend | 已跑（102 files 全过，含 1 个 mjs Vitest 模块） |
| 其余 Node（e2e/lib、sidecar Node 2 个、scripts/tests） | 23 | Other | 已跑（6 failed） |
| 其余 Python（repo 校验脚本、模块级 tests、bilibili 2 个、冻结的 test_web_preview_runtime.py） | 19 | Other | 已跑（26 failed / 2 errors / 68 passed） |

414 = 175 + 96 + 101 + 23 + 19。分类依据真实 import/runner，未按后缀遗漏 mjs Vitest 模块，未删文件、
未降级任何回归，未把环境失败改成 skip。

## 4. 每根的身份、截止、退出与清理

| 根 | 声明截止 | owned 退出 | 精确删除 | 删除后扫描 |
|---|---|---|---|---|
| Runtime 域根 | start+7200s | pytest 真实 exit 1 | 已删除 | 0 个该根残留 |
| Frontend 域根 | start+7200s | 步骤退出 0/0/0/0（Vitest 含两次被记录的环境更正） | 已删除 | 0 个该根残留 |
| Harness 域根 | start+7200s | 套件真实 exit 1 | 已删除 | 0 个该根残留 |
| Other 域根 | start+7200s | Node exit 1 / Python 0 与 1 | 已删除 | 0 个该根残留 |

删除前均确认无存活的 owned 后代（进程表按 owned 根特征核对，0 命中）；未按名字/目录前缀广杀或广删用户
进程。原始日志只在本批 owned 根内处理，销毁前只做脱敏结构投影；未把正文/路径/secret/Provider 身份
写入公开证据。四个域根现已全部精确删除并验证消失。

## 5. 本批未覆盖项（NOT_RUN）与可复用不变证据

- **interaction / private recorder**：同构建四视口 360/420/768/1280、键盘与 ARIA、旧任务、
  帧与 seek、合格私有 recorder —— 本批 **NOT_RUN**（无另行 native/真实许可；不借矩阵启动可见窗口或用户媒体）。
- **L3 canary**（scripts/stage_b_b5_3/test/canary_bvid1.node-test.mjs）：preview 相**未选**，未运行、不计 PASS。
- **真实浏览器**：仅允许的 webpage_readiness 合成 loopback fixture 使用已安装 Playwright 目录；本批未额外
  启动可见浏览器场景，未下载浏览器、未读用户 profile 或真实页面。
- **可复用不变证据**：产品 9 pins 字节不变；test-only 三文件字节不变；canonical conftest、binding_acquisition_fixture、
  guard/carrier 未改；被冻结的 successor 候选与历史 forward patch 字节未动。
- **机器容量事实**：WSL 根文件系统在本批开始前已 100% 满（free 610 MB）；这既解释了若干 fail-closed 失败，
  也意味着后续批次的根容量需要协调者先行处置。

## 6. 实际阻塞与交接（不改源码、不建新平台）

1. 守卫的端点归属模型不覆盖**同进程内** loopback 监听者 → Runtime 域在第一处此类 fixture 处 fail-fast；
   需协调者决定该模型是否应覆盖进程内 fixture，或该类 fixture 是否属于守卫允许范围。
2. 治理校验器与其测试在协调者 16:25–16:27Z 的并发更新后不同步 → 需协调者同步（控制校验器本身当前 OK）。
3. 机器磁盘容量（WSL 根 610 MB free / 阈值 4 GB）阻断快照 checkout 与 visible-session preflight。
4. action_ledger 与 source-freeze policy 的「before 字节绑定」对当前树失配。

## 7. 声明

本批完成的是**这一批实际矩阵**的执行与如实记录：PASS 仅限 Frontend 域（typecheck、1026 个 Vitest 测试、
两个构建），其余域为 NOT COMPLETE/PARTIAL 并带真实退出与失败分类。未启动六源或 B7，未消费 B 的 graph1，
未签独立/真实/人类/StageC/B/V3 PASS；完整验收即使成功也只交回 Codex 准备下一实际预览。
