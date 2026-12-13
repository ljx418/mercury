# H-PREVIEW：V98 后继准入

状态：只读设计，未登记以下入口改动，未激活本地资格或真实运行。两文件布局纠偏按[独立批准范围](242-hpreview-post-v98-layout-proof-approval.json)另行执行。

当前生产选择器识别 V98 的序号 34，拒绝序号 35；Python 准入表同样止于 34。V98 已消费，禁止复用其序号对应的已消费身份、资格、额度或凭据。

## 必需且仅限准入的增量

| 文件 | 唯一用途 |
| --- | --- |
| `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs` | 读 V98 的不可变终态、归属退出与清理证据；验证已消费的旧本地/真实额度；为新资格使用不同的 lineage。 |
| `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` | 按 V98 的精确 predecessor plan 选择新序号；沿用断网资格、浏览器观察与独占扣账。 |
| `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` | 接纳新序号，复用双阶段 IPC 与控制复验；保留 strict 图谱、默认 v6/v7、合成绑定、限额和桌面发布。 |
| `scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` | 校验相同前驱、冻结计划、独立复核与两份控制投影；不扩大通用准入。 |

不改 runner、扩展、Runtime、合同、凭据处理、媒体预算、双视频排序与桌面发布器。保留用户已授权的一次资格与一次条件双视频，不追加额度；未通过全部前置时不启动。

复用已存在的后继读回和资格守卫，区分 V98 的旧 lineage 和后继的全新 lineage。冻结证据以 V98 的[收尾](242-hpreview-v98-execution-closeout.json)为依据：已发布和拖动已证，重开和完整请求数未证；以暂存构建实际删除时间作为新计划新鲜度下界。不得按 graph-wire 拒绝路径假造缺失证据。

定向证明：历史序号规则不变；伪前驱、清理未证、旧 lineage 重放、缺少同构建资格/观察收据、强路由或 Stage Packet 漂移均拒绝；不增加新的通用 harness 或测试文件。最后由非贡献者复核真实入口和计划字节，先执行一次本地资格，通过才按 order 5 完整→order 6 核心运行。失败即停，成功才交付同次中文 HTML、C0–C4、脱敏截图与清理证明。
