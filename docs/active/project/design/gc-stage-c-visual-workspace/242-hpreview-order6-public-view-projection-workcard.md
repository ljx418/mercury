# order 6 公开 view：有界身份投影

只有离线设计权限。[已消费运行](242-hpreview-order6-public-identity-live-result.json)证明固定 User-Agent 的一次 HTTP 查询通过传输检查，停在 `json_refused`；原始正文未保存，具体 token 级原因未知。不是排名、租约、Cookie 或媒体失败。立刻原样重跑不能增加证据。

## 实现与验证边界（待批准）

- `scripts/stage_b_b5_3/lib/strict_json.mjs`：复用现有 scanner，只加显式的公开元数据读取模式。对合法 JSON 数值 token，若是负零、不可有限表示或超安全范围，产出内部不可用标记，不做舍入、不充当 `null` 或普通数字。这让未消费字段不能绑架身份，而任何进入身份的这类值仍会拒绝。保持严格 UTF-8、完整语法、尾随字节检查、转义键同名/重复键、代理项校验；NaN/Infinity 字面量依旧拒绝。对新模式保留现有字节上限并加合理的嵌套边界。原 `parseStrictJson` 和账本模式不变，不用会丢重复键证据的 `JSON.parse` 回退。
- `scripts/stage_b_b5_3/order6_transport_diagnostic.mjs`：仅公开 view 使用新模式及显式身份字段白名单。应用状态、BVID、分页连续性与数量、选中 CID、时长沿用原始断言；不可用标记在这些字段不能通过。分类投影仅输出闭合枚举（例如编码/语法、重复键、Unicode、结构深度或关键值域）；不保留正文、异常原文、任意字段值或路径。既有固定请求和一次性效果预算不变。
- `scripts/stage_b_b5_3/order6_local_qualification.py` 只同步对应拒绝码和效果校验；现有 `scripts/stage_b_b5_3/test/order6_transport_diagnostic.node-test.mjs` 增加定向用例。正例：只在未消费分支放置超范围整数、极大指数和负零，其身份与干净夹具一致；反例：同样 token 出现在应用码、分页、CID 或时长必拒，转义别名造成的重复键、畸形 JSON/UTF-8 和超深文档必拒。原严格模式对同一输入仍执行旧规则。任何失败均不进入浏览器、Cookie 或 Runtime。必要的执行控制登记、校验器和独立复核不准入真实效果。

这是基于可观察阶段缩小故障面，不追认上次是某个无关数值导致。完成离线正反例及复核后，只凭新计划和明确单次准入才能执行一次真实 order 6，继续使用用户本次明确授权的只读一次文件绑定。旧扣账保留；零重试、不重开本地组合资格，不进入 order 5。若新拒绝发生在编码、语法或关键身份字段，不凭猜测继续放宽。
