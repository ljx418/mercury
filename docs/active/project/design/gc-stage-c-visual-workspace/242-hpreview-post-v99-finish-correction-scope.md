# H-PREVIEW V99 后：结束原因观测修复范围

状态：离线设计提案，未开源码写入或真实准入。绑定
[V99 收尾](242-hpreview-v99-execution-closeout.json)及[归因记录](242-hpreview-post-v99-finish-diagnosis.md)。
V99 已消费。历史 `finish_incomplete` 不是 `output_limit` 的证据；
不读取已清理根、不补写历史、不得重跑 V99。

## A. 诊断修复

| 路径 | 唯一职责 |
| --- | --- |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py` | 在已有非完成拒绝处分派封闭类别；保持原异常码、消息、状态、校验顺序，不存原值 |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/diagnostics.py` | 定义枚举及已知值映射，校验仅允许赋给原 `finish_incomplete` 诊断 |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py` | 沿用首错、精确任务/操作绑定和独占写；仅在有效新字段时写新版私有诊断 |
| `scripts/stage_b_b5_3/lib/human_preview.mjs` | 校验读取 Runtime 私有诊断，在组合记录里保留可信的版本和有限类别 |
| `scripts/stage_b_b5_3/lib/preview_closeout.mjs` | 相同归属、运行、任务和操作护栏下投影字段，不影响任何通过判据 |
| `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | 为新增类别选择公开 graph-refusal v3；扩展同一写入/重读校验器，不改变历史 v1/v2 |

映射：`length → output_limit`、`content_filter → filtered`、
`insufficient_system_resource → provider_capacity`、`aborted → aborted`，
其他非空未识别字符串 → `unknown`。空、缺失或非字符串仍是既有
`finish_absent`，不添加字段。`stop` 和 `tool_calls` 仍须通过原工具及参数校验。

新字段建议 `finishCategory`，只在同时满足
`validationStage=response_unpack`、`failureClass=finish_incomplete` 时出现。
私有诊断 v2 要求精确键集、合法类别、绑定同一任务和操作、节点及边计数为 null、
违规列表为空。初次读取通过校验的 v2 后，观察状态与组合记录新增外层
`graphFailureDiagnosticSchemaVersion: "navia-private-concept-failure/v2"`；
仅此新版使用标记，旧记录形状不变。`projectCombinationRecord` 和
`projectPreviewGraphRefusal` 按该标记重建原诊断版本。标记缺失且诊断未携带
`finishCategory` 才可走旧版；显式非法标记、标记缺失却有新字段、畸形 v2
一律拒绝诊断，不降级。
v1 不补值，不能从其读出新类别。`run_one_bvid.mjs` 的私有文件读取不感知版本，无需改动。
公开 v3 只接受版本定义的精确键，不准混入 wire violations，沿用原摘要绑定和收尾顺序；
不改变 `preview-terminal.json` 及已签收尾的读取器。
无诊断或诊断非法不改变失败终态。不得持久化原始结束字符串、响应、推理、请求、
真实证据正文或凭据。

测试写范围：`services/local-runtime/tests/test_v3_concept_graph.py` 及
`scripts/stage_b_b5_3/test/{human_preview,bounded_human_preview_operation}.node-test.mjs`。
覆盖生产解包到 Runtime 文件、组合记录、公开持久收尾三个边界：
完成值仍校验工具；上述五类即使附合法参数也拒绝；缺失仍为旧类别；
未知恶意字符串不可在文件中读回；同操作新版在真实投影和重读中保留；
错身份、错阶段、未知类别、旧版注入及新版缺字段均拒绝；旧 v1/v2 仍可读。
不改 `preview_closeout.node-test.mjs`，复跑已有归属/清理覆盖。
使用已批准的隔离测试入口；不能启动该入口时如实登记未验证，不绕过守卫。
源文件实施前核对以下基线；发生漂移则复核受影响差异，不覆盖现有工作。
列序为上表六个行为文件、上述三个测试文件（Python、`human_preview`、`bounded_human_preview_operation`）：

```text
5c523cf83082bcf1aee39b88892378b2470311626003ec605629c6ee3ae5a5dc
3f340b5efed07ffb0c8ce6a5970560142e04eec4785f2c8dd324d83d4c688c10
f087e7c54618ebe565bad030894dca5eb1d97ec286a3809d80d510792a340e6a
5eaa89561c0f3bbe6f6d4ac5bbb3ef14daa21e0767c64c6df9aadb441b8c1054
e1912cb08f833f021e4814c903a7bc46f656c8818a691719f1a1e296e7b8d608
cba463aef9e7cbd80c148b56fe39907029a6bce714af51be5c0129bdfc90d1e5
d2330ac87d3b56ea06c4104ea6374f2ef6e09c29cd07c507181c6dcc7140b798
216b4297a3b649205f694e3806d4f0ab99eca387c37228bc8669db2ddefa55c7
15e919ec05f013ab41d64182fc4cfef066cb40516578adefbe5db8764d2ac03b
```

激活 A 时，使用新范围而非套用 V98。只登记本范围、独立审查摘要、V99 已消费收尾
和零外部预算，并同步 `docs/active/project/design/v3-execution-control.json`、
`docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/` 下
`stage-control.json` 与 `PAYLOAD_MANIFEST.sha256`。
如现有枚举不接受新范围，仅对 `scripts/verify_v3_execution_control.py` 和
`scripts/verify_v3_stage_packet.py` 作必要精确接线及一致性验证。不得借此改写旧准入、
预算和消费记录。A 不覆盖 B 的产品发送变更或任何外部动作。

## B. 请求兼容性与运行准入

诊断包不改请求。候选仅在已锁定 strict 图谱序列化分支增加
`thinking: {type: "disabled"}`；以生产序列化差分证明去掉该字段后字节一致，
保持接收方、模型、端点、工具锁、12000 上限与非 strict 路径不动。
当前 `confirmationInputSha256` 不覆盖顶层选项，不能把仅加字段的改动视作已绑定。
若批准这一候选，在 strict 私有确认原像中加入 `requestSha256`：GET 绑定预期请求，
POST 绑定并保留实发字节，worker 在发送前再次比对。公共确认字段和接收方摘要不变。
在实际 scoped strict 路由上用隔离 MockTransport 验证：旧确认、换字节和重放零发送，
新确认在共享第八次只发送一次，实际 body 与发送意图及收据字节摘要一致；
附完整工具参数的非完成响应仍不发布。
该候选不是对 V99 历史模式的认定。若选择启用，另列具体差异、冻结范围和同一接收方
代表性纯合成资格，未准入不发送。资格单次、无 Cookie/真实证据/视频，验证合法完整工具结果、
本地结构校验和精确请求对账。失败不重试、不进入真实验收。

一次全新同构建本地资格与双视频准入须另有有效权限。真实 order 5 先闭合来源、
合成发布、显示、回跳、图谱证据与同节点保存重开；图谱最多一次、计入每源共享八次，
保留原合成接收方。只有完整通过才开始 order 6 核心视图，图谱零次。不替换、不重试。
交付中文 HTML、同次截图、C0–C4 与清理证明；未进入项标未验证，不签 Stage C/V3 PASS。
