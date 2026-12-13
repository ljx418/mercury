# 242 新闻页问答误路由与假绿纠正 — 结果报告（ClaudeCode）

Task: task_3af1a2177187 / dispatch ctx_1cb8a0a769ef
（429 后的同任务恢复尝试；旧 dispatch ctx_e269b9ab781e 已 worker-stop，旧 DATA 未读、未复用）
范围：仅 242-page-qa-deferred-causal-correction.md 授权的 5 个文件 + 2 个既有测试文件。
零可见/付费运行、零真实网络、零真实 Provider/Cookie/媒体动作。

## 1. 实际 owner 与函数（case → owner）

| # | 实际缺陷 case | owner（文件 : 函数） | 本次处置 |
|---|---|---|---|
| 1 | 本页新闻问题被当成"实时新闻"拒绝 | `services/local-runtime/navia_runtime/runtime_profile.py` : `detect_deferred_intent` / `is_grounded_page_question` / `scan_deferred_intent` | 改为按"页面主题"与"真实外部能力请求"分流 |
| 2 | Runtime 未用 session 的 active_page 与解析 intent 区分二者 | `services/local-runtime/navia_runtime/app.py` : `chat_stream`（3297-3314） | **未改**：半成品的最小接线已正确且已验证（哈希 `5a2912f8…` 未变） |
| 3 | 观察器忽略 structured deferred，把本地回答记成 model_stream_complete | `scripts/stage_b_b5_3/web_preview_runtime.py` : `PreviewBoundary.__call__` / `consume_frame` | 依据 `intent.detected` 结构化事件判定，并锁存付费通道 |
| 4 | 生产者写 observation/v2，Node 消费者仍要求 v1（且忽略 deferred） | `scripts/stage_b_b5_3/webpage_preview.mjs` : `readChatFact` / chat 循环 / 终端收据 | 端到端对齐 v2，deferred 永不等于模型成功 |
| 5 | 路由规则的证据 | `services/local-runtime/tests/test_v1_5_runtime_profile.py` | 纯函数 + 真实 route 用例（含显式 pre-import 隔离） |
| 6 | 观察器与"真实 route + 真实 observer"组合 | `scripts/stage_b_b5_3/test/test_web_preview_runtime.py` | 4 个观察器用例 + 1 个组合用例（本地 stub，无网络） |
| 7 | 消费者收据契约 | `scripts/stage_b_b5_3/test/webpage_preview.node-test.mjs` | v2 / deferredStatus / 旧收据不合格化新运行 |

## 2. 逐文件改动

### 2.1 runtime_profile.py（判定规则）
- 新增 `PAGE_TOPIC_DEFERRED_INTENTS = {realtime_news, weather_lookup}`：只有"当前页面也可能谈论的主题"
  才可能被有依据的页面问答放行。
- `EXTERNAL_CAPABILITY_MARKERS` → `LIVE_CAPABILITY_REQUEST_MARKERS`（实时/联网/上网/搜索/搜一下/搜下/
  查一下/查查/帮我查/帮我搜/帮我找/查询/获取/拉取/google/web search）：显式取实时外部数据，
  否决页面 grounding，因此**任意调用方 intentHint 都不能放行真实搜索/联网/实时天气/Agent/tool 请求**。
- `is_grounded_page_question(lowered, intent, deferred)`：
  1) deferred 必须属于页面主题类；code_task / slide_generation / web_search / deep_research 不被豁免；
     【同包更正，见 §7.2】原文写作"永远拒绝"，其事实是：该规则只约束"已经被识别为该 deferred 意图"的
     消息；当时消息若先命中主题词（新闻/天气），能力词（PPT/代码）根本没有被识别，那次拒绝是扫描顺序的
     副作用而不是规则的结果。第二包已让能力扫描优先，并把真实检测补上。
  2) 命中 live 标记 → 拒绝；
  3) 解析 intent 落在 page_context，**或**消息含页面 grounding 证据（只依据本页/根据本页/根据当前…）→ 放行。
- 保留：显式 `DEFERRED_INTENTS`（intentHint / 解析 intent）仍然拒绝；无授权上下文（无 active_page）仍然拒绝；
  工具禁用、消息、公共事件、公共 schema、公开 API、阈值/预算均未触碰。

### 2.2 app.py
未修改。`chat_stream` 已把 `session_store.get_active_page(...)` 与 `detect_chat_intent(...)` 接入
`detect_deferred_intent(..., intent=..., has_active_page=...)`，本次只做了验证。

### 2.3 web_preview_runtime.py（私有观察器）
- `ATTRIBUTION_EVENT_TYPES = {intent.detected, state.transition}`：用于归因的事件必须绑定本次
  session_id + request_id，否则 `invalidStream=True`（fail closed）。
- `intent.detected` 且 `data.status == "deferred"`：`provider == "runtime_profile"` → `deferredStatus="deferred"`；
  否则 → `"unknown_attribution"`（未知归因 fail closed）。
- `state.transition` 到 `capability_boundary` 作为结构化佐证（不覆盖已定的 unknown_attribution）。
- **不做正文关键字扫描**：模型 stub 输出与 DEFERRED_MESSAGE 相同的文本不会被误判为本地响应。
- 付费通道锁存条件加入 `deferredStatus is None`：第一 deferred/fallback/error/unknown 之后停止后续 admission。
- 收据字段未新增（沿用既有 v2 的 `deferredStatus`），值域为封闭枚举。

### 2.4 webpage_preview.mjs（Node 消费者）
- 观察收据要求 `navia-web-chat-observation/v2` 且 `deferredStatus ∈ {null, deferred, unknown_attribution}`；
  旧 v1 收据与缺字段旧值**不再资格化新运行**（直接判 `web_chat_observation_invalid`）。
- 状态阶梯：`deferred → local_deferred`、`unknown_attribution → failed`，两者都**永远不是**
  `model_stream_complete`；deferred 同时关闭付费通道。
- 错误枚举新增 `chat_turn_deferred_locally`（与 `chat_turn_failed_or_unknown` 区分归因）。
- 终端收据 `navia-webpage-core-terminal/v2 → v3`（`chatObservations` 增加 `deferredStatus` 布尔/枚举字段、
  `errors` 增加一个枚举值）。公开 schema 与 Runtime SSE **未改**。

## 3. 组合验证（真实原 route + 真实 observer）
`scripts/stage_b_b5_3/test/test_web_preview_runtime.py::test_real_route_and_real_observer_...`：
真实 `navia_runtime.app` 被真实 `PreviewBoundary` 包裹，llm_direct 边界注入本地 `httpx.MockTransport` stub，
并断言调用计数：
1. 本页新闻问题 + 有效绑定 → **进入模型 stub**（调用 1 次，请求体含 `PAGE_CONTEXT:`），
   观察收据 `deferredStatus=null / done=true / deltaCharacters>0 / paidStopped=false`；
2. 模型 stub 输出与 DEFERRED_MESSAGE 相同文本 → **不因文字误判来源**（`deferredStatus=null`）；
3. 真实实时能力请求（"根据当前页面，请实时查询北京天气"）→ **不调用 stub**，
   `deferredStatus="deferred"`、`paidStopped=true`；
4. 该 deferred 轮之后的下一次请求 → 403 + `chat_stopped` 拒绝收据。

## 4. 命令与退出码

| 命令（cwd） | 结果 | exit |
|---|---|---|
| `services/local-runtime/.venv/bin/python -m pytest tests/test_v1_5_runtime_profile.py -q --noconftest`（services/local-runtime） | 20 passed | 0 |
| `services/local-runtime/.venv/bin/python -m pytest scripts/stage_b_b5_3/test/test_web_preview_runtime.py -q --noconftest`（repo） | 44 passed | 0 |
| `node --test scripts/stage_b_b5_3/test/webpage_preview.node-test.mjs`（repo） | 20 pass / 0 fail | 0 |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=development`（repo） | DEVELOPMENT L0/L1 PASSED (NOT FULL ACCEPTANCE) | 0 |
| `node --test scripts/tests/v3_test_policy.node-test.mjs`（repo） | 8 pass（无 inventory drift） | 0 |
| `pytest tests/test_v1_0_0_runtime_skeleton.py tests/test_v1_4_chat_first_context_auto_resolve.py tests/test_v1_5_runtime_profile.py --noconftest` + 显式隔离根 | 41 passed | 0 |
| `pytest tests/test_agentic_turn_runner_mock.py tests/test_v1_0_e_reading_tools_e2e.py tests/test_v1_0_llm_provider_settings.py tests/test_v1_3_chat_provider_selection.py --noconftest` + 显式隔离根 | 28 passed | 0 |

隔离：两个 Python 测试模块都在 **import navia_runtime.app 之前**无条件绑定全新的 owned 临时
`NAVIA_DB_PATH` 等 7 个根，并注册 atexit 清理；本机未生成 `services/local-runtime/.navia/`（默认库零触碰）。
全部 stub/httpx 仅本地，无真实网络、Provider、Cookie、媒体动作。

## 5. 残留风险与未跑义务

1. **完整 Runtime 回归未跑（按任务要求集中在 PREVIEW-FULL）**：本机 `services/local-runtime/tests/conftest.py`
   因系统 `/usr/lib/python3.12/sitecustomize.py` 使 operator guard authority 判定为 PARTIAL，收集阶段即 exit=4；
   该失败与本次改动无关（conftest / binding_acquisition_fixture 为既有脏工作，未触碰）。集中回归需在具备
   合格 operator 环境处执行，或以 `--noconftest` + 显式隔离根执行。
2. **【同包已处理，见 §7】前端自由输入路径仍会误路由（第一包时前端未改、不在写入范围）**：
   `apps/chrome-extension/entrypoints/sidepanel/main.tsx:3625 detectChatIntent` 仍关键词优先，
   含"新闻/天气"的自由输入会得到 `realtime_news`/`weather_lookup` 的 intentHint → Runtime 按"显式
   DEFERRED_INTENTS 仍然拒绝"处理。本次修复覆盖的是 e2e/产品实际走的 `question` 动作（固定
   `intentHint="page_qa"`）。前端修正需要单独授权与 build。
   —— 更正：第一包原文"本次修复覆盖的是产品实际走的 question 动作"**过度断言**：实际只有 e2e 桥
   （固定 page_qa）被覆盖，用户的普通自由输入链仍然误路由。第二包已把分类器提取为共享 helper，
   普通输入链、快捷动作与 e2e 桥同源，页面 grounding 生效。
3. 显式 `intentHint ∈ DEFERRED_INTENTS` 仍一律拒绝（按任务要求保留）；因此任何客户端把页面问题标成
   realtime_news/weather_lookup 时仍会被拒。
4. 关键词标记是保守启发式：页面问题若含"实时/查询/获取/搜索"等取数动词仍会被拒（fail closed 方向，
   不产生假绿）。
5. 私有收据版本：观察收据沿用 v2（字段已在），终端收据 v2→v3；历史 v1 观察收据与历史证据文件未改，
   但不再资格化新运行。
6. 原 W7 的 `readyEver` 未被改签为语义通过；本次不产生任何可见/付费运行许可。

## 6. 编辑方式披露
本 CLI 环境**没有 apply_patch**（`which apply_patch` 无输出，`apply_patch --help` 不可用）。
改用可追溯方式：GNU patch 2.7.6 + 统一 diff（先用 `diff -u --label <repo 相对路径>` 生成补丁文件，
再 `patch -p0 --forward` 应用），补丁文件留在 `/tmp/navia-patch/*.patch`。未声称使用了不可用工具。


## 7. 同包补齐：普通输入路由与能力拒绝闭环（第二包）

Task: task_8b53eefaf8dc / dispatch ctx_5351163409f7（与第一包同一修复包，非新用户门限）。
写入范围：原卡 Runtime/app/测试与 private observer/Node consumer 范围保持，额外只允许
`apps/chrome-extension/entrypoints/sidepanel/main.tsx`、`apps/chrome-extension/src/chatIntent.ts`、
`apps/chrome-extension/src/chatIntent.test.ts`；本节只更新本结果报告。
零真实浏览器/网络/Provider/Cookie/媒体/graph/授权消费；未读任何 disposed DATA。

### 7.1 实际 owner 与函数（case → owner）

| # | case | owner（文件 : 函数） | 处置 |
|---|---|---|---|
| 1 | 普通输入链把本页新闻/天气问题发成显式 deferred | `apps/chrome-extension/src/chatIntent.ts` : `detectChatIntent`（新建，唯一分类器） | 能力请求优先；页面 grounding 优先于主题词 |
| 2 | question 桥固定 page_qa 掩盖该缺口 | `apps/chrome-extension/entrypoints/sidepanel/main.tsx` : `sendChat`、e2e command handlers、quick actions | 删除固定 hint 与 `intentHint` 形参，全部走同一 helper |
| 3 | 页面 capture/context 决策必须与分类同源 | `apps/chrome-extension/src/chatIntent.ts` : `intentRequiresPageContext`、`isPageGrounded` | 与分类同一模块、同源被测 |
| 4 | scan 首个主题命中掩盖真正能力 | `services/local-runtime/navia_runtime/runtime_profile.py` : `scan_deferred_intent` + `CAPABILITY_INTENT_TOKENS` / `TOPIC_INTENT_TOKENS` | 能力类先于主题类扫描；`PAGE_TOPIC_DEFERRED_INTENTS` 由主题表派生 |
| 5 | 主题 grounding 不得豁免能力请求 | 同上 : `is_grounded_page_question` | 能力意图不在可豁免集合；伪造 hint 也不豁免 |

前端与 Runtime 的 token 表逐项同源（web_search/deep_research/slide_generation/code_task 的能力类，
weather_lookup/realtime_news 的主题类，live 标记表一致）；Runtime 仍是能力边界的权威。

### 7.2 事实更正（保留历史，不抹除）

1. **"code/PPT 永远拒绝"** —— 第一包原文的规则表述过强。事实：当时的规则只约束"已被识别为该
   deferred 意图"的消息；`根据当前新闻，帮我生成PPT` 先命中主题词 新闻，能力词 PPT 从未被识别，
   那次拒绝是扫描顺序的副作用。现状：能力类扫描优先，能力请求被显式识别且不被页面 grounding 豁免。
2. **"本次修复覆盖的是产品实际走的 question 动作"** —— 过度断言。事实：第一包只有 e2e 桥（固定
   `intentHint="page_qa"`）被覆盖，用户的普通自由输入链仍按关键词把新闻/天气判成 deferred。
   现状：分类器已提取为共享 helper，普通输入链、快捷动作、e2e 桥同源。

### 7.3 验证（命令与退出码）

| 命令（cwd） | 结果 | exit |
|---|---|---|
| `./.venv/bin/python -m pytest tests/test_v1_5_runtime_profile.py -q --noconftest`（services/local-runtime） | 27 passed | 0 |
| `services/local-runtime/.venv/bin/python -m pytest scripts/stage_b_b5_3/test/test_web_preview_runtime.py -q --noconftest`（repo） | 46 passed | 0 |
| `npx vitest run src/chatIntent.test.ts`（apps/chrome-extension） | 7 passed | 0 |
| `npx vitest run src/chatIntent.test.ts src/chatProviderSelection.test.ts entrypoints/sidepanel/sourceReturnWiring.test.ts src/chatInputShortcuts.test.ts src/modules/chat_renderer/tests/chatViewReducer.test.ts` | 5 files / 44 tests passed | 0 |
| `npm run typecheck`（apps/chrome-extension） | 无输出 | 0 |
| `npm run build:e2e`（apps/chrome-extension） | Finished in 5.585 s | 0 |
| `node --test scripts/stage_b_b5_3/test/webpage_preview.node-test.mjs`（repo） | 20 pass | 0 |

组合证据（真实 route + 真实 observer，本地 stub）：页面新闻问题进入模型 stub（调用计数=1，请求体含
`PAGE_CONTEXT:`）；模型输出与 DEFERRED_MESSAGE 同文本不被误判；真实实时能力请求不调用 stub；
`根据当前新闻，帮我生成PPT` 与 `只依据本页新闻，帮我改代码` 经真实 route 均为本地 deferred、stub
调用计数=0、随后请求 403 `chat_stopped`。

### 7.4 残留风险与未跑义务

1. **完整 Runtime 回归与全 StageB 套件未跑**（按本卡要求不跑全量）：完整 Runtime 回归仍留给集中
   PREVIEW-FULL；本机 `services/local-runtime/tests/conftest.py` 因系统 `sitecustomize.py` 使 operator
   guard authority 为 PARTIAL，收集阶段 exit=4，需 `--noconftest` + 显式隔离根。本卡的 `--noconftest`
   结果只是**局部诊断**，不是受守卫的完整资格。
2. **preview 计划的提问必须落在页面语义内**：e2e 桥不再固定 `page_qa`，问题文本由共享 helper 分类；
   不含任何页面语义的问题会被分类为 `general_chat`，与私有 permit 的 `intentHint` 不匹配时按
   403 fail closed（不静默通过）。W7 的 NASA 提问含"只依据本页"，分类为 `page_qa`，与 permit 一致。
3. **主题词与能力词同句时的意图归属改变**：`帮我查一下北京天气` 由 `weather_lookup` 变为 `web_search`
   （能力类扫描优先），用户可见结果不变（同一能力边界与同一拒绝文案）；`总结本页的PPT内容` 仍为
   `slide_generation` 拒绝（与第一包一致）。
4. 关键词表仍是保守启发式：页面问题若含"实时/查询/获取/搜索"等取数动词仍会被拒（fail closed）。
5. 未产生任何可见/付费运行许可；原 W7 的 `readyEver` 未被改签为语义通过。

### 7.5 编辑方式披露（同第一包）

本 CLI 环境仍**没有 apply_patch**（`which apply_patch` 无输出）。改用可追溯方式：GNU patch 2.7.6 +
统一 diff（`diff -u --label <repo 相对路径>` 生成补丁，`patch -p0 --forward` 应用），补丁文件留在
`/tmp/navia-patch/*.patch`。未声称使用了不可用工具。
