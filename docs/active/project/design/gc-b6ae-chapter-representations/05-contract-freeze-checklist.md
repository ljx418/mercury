# GC-B6AE D1 合同冻结待办

当前所有项目均 **pending**。该表不授予产品实现或真实运行许可。
下一执行者为 Codex 主会话；不是让用户重复提供 Cookie/六源运行授权。
只有明确的新留存/云用途/其他高风险扩大才再交用户决定，本提案不允许这些扩大。

| ID | 必须落盘的决定/产物 | 可检查的完成条件 |
| --- | --- | --- |
| C01 | PRD/架构增量与范围：门户新display、local新操作不支持、v1保留 | 与00/01一致；不得改已完成WP-B原分母或声称local新功能已完成 |
| C02 | API routes、request/operation/workspace/semantic bytes/manifest/frame/timing/source mapping schema | 实际schema文件、精确key/value/null/状态约束、无vNext占位；positive/negative JSON fixture可校验 |
| C03 | task/source/semantic/display/lease/取消/删除/恢复/配额协议 | 单一owner、跨进程fence、先后次序、schema migration和兼容读政策明确 |
| C04 | decoder与mapper政策、容器/remux/audio时间映射、OS隔离、资源上限 | 明确批准/拒绝每项；环境预检要求、失败码和P1所需本地测试权限齐备 |
| C05 | 新B6 bundle/seek/capture/review binding/public projection、账本事件版本 | 新旧版本显式分派、原semantic目录摘要不变；sourceCompletion/清理规则不弱化 |
| C06 | 后继rubric/prompt正文、兼容与冻结摘要 | 仍四轴各≥4、critical0、order3双session；展示相关性不冒充引用支持，旧文件不变 |
| C07 | 产品UI与runner调用合同 | 当前/legacy/before-publication状态、明确POST、125秒终态、无目录扫描、generation认证读取、无隐式重试 |
| C08 | 冻结工作包、验收矩阵、源码范围、门禁机器文件 | P1..P5/I1完整，T01..T28不减；implementationAllowed只有批准后可true；candidate仍false |

合同 schema 与规范字节本身不是代码行为证明。D1 的批准记录必须写
`contractChange: explicit_versioned_product_and_acceptance_changes`，列出每个变更，
不得写 none；GC-B6AD 的 contract-none 历史结论保持原样。

完成 D1 后，独立审查只核对该增量是否忠实落实已审架构和合同风险，不重做一轮无边界
全文挑错。若发现设计里的未解决实质问题，集中纠偏。批准后 ClaudeCode 可在同一批连续
完成 P1..P5，最后 I1 一次合并审查；只有政策变化/重大风险/权威漂移才中途停。

下一实现提示词已在 [03-claudecode-prompt.md](03-claudecode-prompt.md)，包含开始门。
未完成本表就发送实现命令，只会触发提示词中的停机条件，不节省开发时间。
