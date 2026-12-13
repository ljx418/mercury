# 集中验收内的测试隔离共因修正 — 结果报告（ClaudeCode）

Task: task_f03ff66a83e1 / dispatch ctx_326e3162afc7（第三轮：改用协调者已准备的真实代码入口）
前序：task_888a2454416e / dispatch ctx_066da9c82bf3（第二轮，Epicurus 复核后仍 NOT_READY）
工卡: 242-qualification-test-isolation-correction.md；范围: 242-qualification-test-isolation-correction.json
写入范围：**仅两个既有测试模块 + 一个 test-only 共享 helper**（产品、conftest、
binding_acquisition_fixture、原 guard/carrier 均未触碰；scope json 未扩展）。
零真实浏览器/Provider/Cookie/媒体/下载/新模型；零图谱与授权消费；未读任何资格根。

## 0. 四轮的事实与保留

- **第一轮（ctx_dc4d82ef26ea）**：新增 helper，两个测试模块改为调用它并加了 collection-order
  控制。**Epicurus 复核 NOT_READY**：①helper 只认目录名前缀，不是 canonical owner；②子进程缺
  pre-import secret/socket 控制；③父级未持有子进程控制根，清理靠 `atexit(ignore_errors=True)`。
- **第二轮（ctx_066da9c82bf3）**：逐条纠正了上述三项，并新增了真实模块 collection 控制、
  prefix decoy 拒绝、canonical 可选 ASR 缺失、pre-import native/socket 拒绝、父级清理控制。
  **Epicurus 复核仍 NOT_READY**：canonical 控制用 `-S` 主动跳过 site（不等于真实 guarded）；
  两个模块的常规 standalone 入口未执行 pre-import 防护；child TMPDIR 不在父 control 根下。
- **第三轮（ctx_326e3162afc7）**：直接使用 scope json 中 `readOnlyPreparedCode` 的**真实代码入口**
  （guard `259196…`、carrier `c49fbc…`，均为已批准 CODE，非旧 DATA/日志/DB/密钥），
  移除上一轮为无 guard 启动新增的 `-S`/pure-site 绕路，并把 child 的可写根收进父 control 根；
  正式 guarded 34/48/82/40 全通过。**Epicurus 最后复核仍 NOT_READY**，给出恰好两处最小修正（见 §2）。
- **第四轮（本卡）**：按该两处修正，把 helper 的源码来源改为**当前真正已安装 operator**，
  不再读取任何任务 scope 的 CODE 字段或其期限；旧 CODE 根已于 16:11:03.155Z 被协调者精确删除。


## 2. 本轮两处最小修正（Epicurus 最后复核）

1. **prepared_code() 不再是任何未来测试的源码来源。**
   删除 `prepared_code()` 及其对 scope json `readOnlyPreparedCode` / `deleteByUtc` 的读取。
   新增 `installed_operator_code()`：**只消费本次真正已安装 operator 的既有绑定**——已加载的
   `sitecustomize` 模块本身、它所在的目录（guard 与 carrier 就在其旁边）以及它自己的 authority
   （`NAVIA_VALIDATION_GUARD_SOURCE_SHA256` / `NAVIA_VALIDATION_TRAMPOLINE_SHA256`）。
   **不搜索、不回填、不续租任何旧根**；摘要只作**一致性断言**，不是第二份资格来源。
2. **require_qualified_guard() 直接使用原 owner 的判定。**
   资格判定改为 `binding_acquisition_fixture.operator_bootstrap_state()`——原 fixture 的
   finder/root/marker/source 权威——并要求其实际 `state == "verified"`；自建的 version/hash-only
   判断已删除（`qualified_guard_state()` 同样返回原 owner 的结果）。

## 3. 新增的小控制（牙齿）

`test_v1_5_runtime_profile.py::test_the_isolation_helper_consumes_the_installed_operator_and_no_task_scope`：
断言 helper 源码中**不含**任何任务 scope 路径、`readOnlyPreparedCode`、`readOnlyFreshBootstrapCode`
或 `prepared_code`，并断言**当前已安装 operator** 的 guard/carrier 同目录、其摘要等于 operator
自己的 authority，且真正的 `operator_bootstrap_state()` 为 `verified`。

牙齿的事实：scope json 的 `readOnlyPreparedCode` 指向的旧根已被协调者于 16:11:03.155Z 精确删除
（guard/carrier 均 `exists: False`）——**任何仍从该路径取源码的实现都会失败**；本卡的 helper
在**全新的 fresh CODE 根**下运行并通过。

## 4. 命令与退出（第四轮，全部走 fresh CODE 根的真实 guarded 入口）

| envelope 的 tail | 结果 | exit |
|---|---|---|
| `services/local-runtime/tests/test_v1_5_runtime_profile.py -q` | 35 passed | 0 |
| `scripts/stage_b_b5_3/test/test_web_preview_runtime.py -q` | 48 passed | 0 |
| 两个模块**同一 collection** | 83 passed | 0 |
| **协调者的失败组合**：`tests/test_agentic_turn_runner_mock.py` + `tests/test_v1_5_runtime_profile.py -q` | **41 passed** | 0 |

外层命令按 scope json 的 `readOnlyFreshBootstrapCode` 准备本次真实 operator 环境（guard/carrier
字节仍为 `259196…`/`c49fbc…`，有效期至 2026-11-30T17:41:03Z）；**test helper 本身不读 task scope
路径**，只消费本次真正已安装的 operator。

## 5. 第三轮的纠正（保留）

1. **真实 guarded 入口**：本卡的每个子进程与两个模块的常规入口都通过协调者准备的 carrier
   启动：`实际 venv Python -B <isolated_entry.py> '<单个 JSON envelope>'`，envelope 为
   `kind=module|payload=pytest|tail=目标用例argv|origArgv=对应原 Python -B -m pytest argv`。
   **不模拟 bootstrap 缺席**：先证明真正的 `operator_bootstrap_state` 为 `verified`，再在同一
   合格入口跑小组合。`runtime_test_isolation.prepare_code()` 校验两份已批准 CODE 的字节哈希与
   有效期；**过期即停止该测试，不延长**。helper 不 import、不修改、不删除、不激活 guard/carrier。
2. **常规两个模块入口也须确认合格防护或拒绝**：`ensure_runtime_isolation` 首先调用
   `require_qualified_guard`——没有合格 guard 的裸 standalone **明确 fail closed**（不再有
   “无 guard 也能跑”的兼容路径）。合格 guard 存在时，helper **复用**其既有网络/凭据策略，
   **不叠加会误伤合法 loopback 的全局拦截**；凭据边界由**内存 secret factory**承担
   （与 canonical conftest 在 verified 模式下同一手法）。
3. **父级持有并证明清理**：每个子进程的控制根由**父级**创建（0700，位于父的 validation 根内），
   child 的 `TMPDIR`、`HOME`、`XDG_*` 与全部 `NAVIA_*` 可写根都在该控制根内；canonical conftest
   的临时根因此自然落在父 control 根下。父级 finally **实际 wait** 后以不忽略失败的方式删除并
   **断言其不存在**；timeout 由父级负责（子进程被 kill，根仍删除并证明）。无前缀清理、无广杀。
   helper 自身不再创建持久根；被采纳/持有的根记录同样不忽略失败。

## 6. owner 识别（沿用并收紧）

| owner | 识别方式 | 依据 |
|---|---|---|
| **canonical conftest** | **实际已加载**的仓库 conftest（按真实路径定位），读取它**自己声明**的根 | conftest 模块命名空间中声明了该根；五个可变根必须全部落在其内 |
| **qualified guard** | guard 模块**导入时捕获**的 `_root_defaults` | 只认 guard 当时验证过的声明；仅“位于 validation 根内”的后来替换**不是** owner |
| **helper 持有/采纳** | 本 helper 实际创建、采纳或持有的根记录 | 显式调用参数；ambient env 不是可信来源 |

- 目录名前缀**不再是** owner（prefix decoy 专门拒绝）；canonical conftest 不声明
  `NAVIA_ASR_ROOT` 这一**可选资产根缺失绝不构成重绑合法 owner 的理由**；复用时不触碰资产根。
- app 已加载时：owner 必须是上述之一**且**五个声明根都在其内**且**三个 store 的 `db_path` 与
  `NAVIA_DB_PATH`、媒体缓存根与声明完全一致；否则**硬失败并给出精确消息**。

## 7. 控制清单（都在原两个测试模块内，未删任何既有断言）

| 控制 | 位置 | 驱动的东西 |
|---|---|---|
| **真实 guarded 组合**：app 先由另一模块 import → 本模块后 collection → 原 DB 绑定仍一致 | `test_v1_5_runtime_profile.py::test_a_real_collection_under_the_repository_conftest_reuses_its_owner` | **子 pytest**（经批准 carrier）在**真实仓库 conftest** 下收集 `test_agentic_turn_runner_mock.py` + 本模块：owner 是 canonical conftest，未绑第二个根，app 的库与声明一致 |
| canonical conftest 识别 + 凭据边界 | `…::test_the_canonical_repository_conftest_is_the_owner_when_it_is_loaded` | owner 是 canonical conftest（或其 verified 校验），app 的 `vision_secret_store` 实为 `MemorySecretStore` |
| prefix decoy 拒绝 | `…::test_a_prefix_decoy_directory_is_never_an_owner` | 只“像”owned 根的目录不被接受，helper 拒绝而不是采纳 |
| **canonical 可选 ASR 缺失**（guard 已安装后的**明确合成控制**） | `…::test_a_canonical_owner_without_the_optional_asr_root_is_still_reused` | 合成 owner 只声明五个可变根、不声明可选资产根：helper 仍复用它，且**不触碰** guard 正确携带的变量；父 root 资产状态与产品真实配置不被混同 |
| 合格 guard 与其 bootstrap | `…::test_every_child_runs_under_the_qualified_operator_guard` | 子进程证明 `qualified_guard_state` 与真正的 `operator_bootstrap_state` 都是 `verified` |
| 父级清理（成功/失败/timeout） | `…::test_the_parent_removes_the_owned_control_root_on_success_failure_and_timeout` | 三种结局后控制根都不存在 |
| 独立 script 模式（无 canonical conftest） | `test_web_preview_runtime.py::test_the_standalone_observer_run_binds_an_owned_root_and_never_touches_the_default_database` | 子进程经批准 carrier：owner 是 guard 自己的声明（位于父 control 根内），实际库不是默认仓库库，凭据边界是内存 secret factory |

## 8. 第三轮的命令与退出（保留）

正式入口：`实际 venv Python -B <scope json 的 carrier> '<单个 JSON envelope>'`，环境为显式最小集
（PATH/LANG、PYTHONNOUSERSITE=1、PYTHONDONTWRITEBYTECODE=1、PYTHONPATH=guard 目录+services/local-runtime+其 tests
目录、guard/校验哈希、validation root/run id/network root 与全部 `NAVIA_*` 可写根绑定在**新 DATA 根**内）。

| 命令（envelope 的 tail） | 结果 | exit |
|---|---|---|
| `tests/test_v1_5_runtime_profile.py -q` | 34 passed | 0 |
| `scripts/stage_b_b5_3/test/test_web_preview_runtime.py -q` | 48 passed | 0 |
| 两个模块**同一 collection** | 82 passed | 0 |
| **协调者的失败组合**：`tests/test_agentic_turn_runner_mock.py` + `tests/test_v1_5_runtime_profile.py -q` | **40 passed** | 0 |

最后一行就是原始缺陷的复现场景：**在真实 guard + 真实 canonical conftest 之下，先前失败的组合现在全绿**。

## 9. 清理与未触碰

- 只使用自建 owned 临时根（DATA 根与每个子进程的控制根，均 0700）；运行后 `/tmp` 无残留根；
  guard 的 launch 记录只写在本卡的 DATA 根内并随之删除。
- `services/local-runtime/.navia/` 与仓库默认库 `<repo>/.navia/navia.sqlite3` **未被写入**
  （mtime 仍为 2026-11-30 14:53:41 +0800，早于本卡）。
- **如实披露（保留）**：第一轮早期一次诊断探针在未绑定根的情况下 import 了 app，**打开过**仓库
  默认库（连接建立，**无写入证据**：mtime 未变、无 WAL/journal 旁文件）；此后所有入口与子进程
  都在 owned 根内并带合格 guard。
- **保留的 UNKNOWN**：未加合格 guard 的运行，其“原生凭据/网络零动作”**未被证明**，只能标
  UNKNOWN；本卡不再作该绝对宣称，也**不读用户 vault**补证。
- 已批准 CODE 的字节**未被修改**（fresh 根的 `259196…` / `c49fbc…` 与 scope 一致）；其精确删除归协调者。
- 旧 CODE 根（`readOnlyPreparedCode`）已被协调者精确删除，本卡**未访问、未重建**它；fresh CODE 根
  只由**外层命令**读取 scope 字段用于准备本次真实 operator 环境 ✓。
- 既有 route/observer 的真实本地 stub、模型调用计数、deferred 锁存与 privacy 用例**逐条保留**：
  本卡对两个模块只**新增**断言，未改动或删除任何既有断言。
- 产品 9 pins 逐个重测**全部相同**。

## 10. 未跑义务

完整 Runtime `tests/`、完整 StageB、完整 frontend 回归**未跑**（本卡范围只跑受影响模块与小
collection-order 组合），由协调端在稳定源码取得实际独立 READY 后串行执行。受守卫集中验收、独立
审查与合格新运行前置仍属协调端；本卡**不签独立/真实/人类 PASS**，也不把实现者结果当作整包资格。
本卡不构成新的 USER 授权或阶段；B 的 graph1 未消费。

## 11. 编辑方式披露

本 CLI 环境仍**没有 apply_patch**（`which apply_patch` 无输出）。改用可追溯方式：GNU patch 2.7.6 +
统一 diff（`diff -u --label <repo 相对路径>` 生成补丁，`patch -p0 --forward` 应用），补丁留在
`/tmp/navia-patch/*.patch`。未声称使用了不可用工具；未改动任何范围外文件。
