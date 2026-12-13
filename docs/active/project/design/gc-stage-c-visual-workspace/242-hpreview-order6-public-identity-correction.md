# order 6：公开身份查询最小纠偏

当前只允许设计，不准入真实操作。[已消费运行](242-hpreview-order6-shared-egress-live-result.json)证明一次 HTTP 查询通过响应传输检查后被身份解析拒绝，没有浏览器、Cookie 读取、Runtime 或下载。原响应没有保留，具体拒因未知。

## 一次批准的范围

- `order6_transport_diagnostic.mjs`：对固定公开 view 请求沿用 `production_preflight.mjs` 已使用的固定 User-Agent。继续只允许固定 BVID 一次 GET、无 Cookie、无代理、无重定向、无重试、大小与时限有界。区分 `http_refused`、`json_refused`、`api_refused`、`source_refused`、`parts_refused`、`cid_refused`、`duration_refused` 与 `accepted`。禁止投影响应体、服务返回文案、身份值或 Cookie。保留现有身份接受规则；不能因未确认的猜测放宽严格 JSON、BVID、CID、分 P 或时长绑定。
- `order6_local_qualification.py`：只收取对应闭合拒绝码，要求身份拒绝与一次公开查询、零浏览器/Runtime/Cookie 相符。缺证照旧为未知，实际出口不放宽。
- 现有 `order6_transport_diagnostic.node-test.mjs`：使用合成响应验证上述分类和固定请求约定，覆盖无关超范围整数、非零应用码、错误来源、缺/乱分 P、CID 不符、时长不合法。验证拒绝不启动浏览器、不读取 Cookie、不进入下载。独立复核最终候选。只登记必要的两份控制、校验器与证据；不改 Runtime、下载器、旧计划或已消费扣账。

前置通过后，只能凭明确的新单次准入绑定新运行和既有只读一次的 Cookie 文件。可以把离线纠偏及其通过后的一次新真实运行合为一次决定，但未获批准不启用后半段。不原样重跑、不重开已通过的本地组合资格、不启动 order 5。若新证据证明是无关字段阻断，才针对该事实选择受限投影，不靠猜测放宽输入。
