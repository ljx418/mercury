# V99 后 B 段及有条件双视频准入提案

提案，不是批准、批准记录、运行计划或准入。A 段见[离线收尾](242-hpreview-post-v99-finish-correction-result.md)。
V99 具体结束原因仍未知；不复用其批准、数据、身份或目录。

## 建议：固定 strict 请求模式，先用无用户数据的资格验证

只对任务绑定的 DeepSeek beta strict 图谱请求增加顶层
`"thinking":{"type":"disabled"}`，不改变模型、端点、接收方、工具、
提示词、max_tokens=12000、图谱质量及次数。非 strict 图谱和原合成发送不变。
当前生产序列化的内存对照使用 96 条虚构行，7225 → 7256 字节；
去掉新成员后原字节完全还原，两个 legacy 对照完全一致。
该对照不说明线上支持，也不解释 V99。

| 离线实现写入所有者 | 当前 SHA-256 |
| --- | --- |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py` | `f5eaa3ea9777de44f3376c964cf056be498c0945d0453dc38c5cf12037a32750` |
| `services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py` | `11f178340cdb30ee7c70a225fe9d361f4a30696058eed7e4a53fd5ce84daf5ac` |

GET 对同一已验证快照的预期字节计算 strict 确认，超限不展示可用确认；不读取凭据、
不创建操作、不发送。新 POST 先验证按原规则识别的幂等重放，再对新操作的 strict
请求序列化一次，把 Provider 请求摘要加入内部确认原像，保留同一字节缓冲。
拒绝原摘要应早于凭据捕获、新 claim 和发送；不混用 Provider body 摘要与用户幂等请求摘要。
Worker 从实际缓冲重算摘要，和 prepared 摘要、持久确认同时核验，再登记发送意图；
不重建请求。公共确认/接收方形状不变。

定向离线验证：扩展已有 strict MockTransport 测试，以覆盖同一发送缓冲、共享第八次、
超限、旧确认零发送、缓冲和摘要同时替换仍零发送、服务层幂等共享同一次发送、
原拒绝与 non-strict 不变。命令入口使用 A 收尾已验证的原守卫和 Runtime 虚拟环境，
新建自有根。密封预览的一次性 release 不等于服务幂等：单独验证旧确认 403 且
release 已消费但零发送，新确认成功与旧 release 不可复用不混为同一用例。

## 双视频的精确后继接线

当前启动器只接受到序号 35；两文件产品修复不会自动开通后继。若批准本提案中的
条件双视频，同时允许下列**仅限准入**的改动和现有控制/包清单登记，不扩建 harness：

| 路径 | 新增职责 |
| --- | --- |
| `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs` | 仅接入绑定已消费 V99 的下一个序号；读取公开终态、图谱拒绝、退出、资格与清理证明。V99 v1 只证明 `response_unpack / finish_incomplete`，绝不填新类别或未知总数。 |
| `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` | 选中上述前驱和全新资格身份，复用原观察和独占扣账。 |
| `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | 接入同一后继，保留现有双进程握手、strict/合成接收方隔离和顺序执行。 |
| `scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` | 约束相同前驱、合成资格、冻结的发送与构建摘要、独立复核和两份控制投影。 |
| `scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs`、`scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs` | 定向验收新后继，拒绝伪前驱、已消费身份、资格缺失或构建漂移；既有序号规则不变。 |

锁定新候选后才登记具体运行身份和截止。禁止套用序号 35、复用 V99 资格，或把 V99
拒绝写成已经定位的 Provider 原因。合成资格成功也不能替代本地浏览器资格、
图谱布局证明或 order 6。

## 一次决定，分条件准入

1. 先仅登记上述两文件离线实施和必要精确治理接线，验证及独立复核；
   在此之前所有外部动作仍为零。禁止另立通用 harness 或放宽任何冻结通过条件。
2. 仅在当前独立复核并锁定的新请求与有效批准完全匹配后，允许同一官方 beta strict
   端点一次合成 POST：接近真实规模的虚构证据，Cookie、视频、用户证据与浏览器全零。
   完整工具调用、生产本地校验和发送对账全通过才继续；失败不重试、不换路。
3. 条件满足后，可用单独的新身份、一份复核过的密封计划及有效窗口，
   执行一次新构建本地 Chromium 资格（1 自有实例，无 Cookie/Provider），
   再执行一次双视频验收（1 自有静音 Chrome、1 次 Cookie 读取、最多 2 次公开元数据）。
   order 5 完整视图最多 8 次请求，其中图谱最多 1 次；只有来源、发布、回跳、图谱证据及
   同节点保存重开全部通过，才启动 order 6 核心视图，最多 8 次请求、图谱 0。
   此处的 16 是真实双视频上限，不含第 2 步的无用户数据资格请求。
   不重试、不替换、不使用历史产物；未进入项标未验证。
   提前告知可见操作与截图，交付同次中文 HTML、C0–C4、脱敏截图与清理证明。

备选是保留原请求，只在另有有效准入时运行带新诊断的候选。
它省下协议改动和一次合成请求，但原请求可能再次止于图谱，仍不能用失败补做 order 6，
也不能把诊断上线本身当作原样重跑理由。
