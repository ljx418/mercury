# order 6 真实单次取证：完成实际入口

用户已批准共享出站边界，并为本次指定一份可只读一次的 Cookie 文件。文件路径只作为操作员私有输入，不进入公共文档、日志或验收投影。登记后的初始效果上限仍为零；最终实际字节和独立复核全部通过后，才允许按下列边界单次准入，禁止重试或替换。

- 实现仅涉及 `scripts/stage_b_b5_3/order6_local_qualification.py`、`scripts/stage_b_b5_3/order6_transport_diagnostic.mjs` 与既有 `scripts/stage_b_b5_3/test/order6_transport_diagnostic.node-test.mjs`；只接现有正式 Runtime 私有入口、生产下载器和浏览器 broker。保持旧合成资格、产品源码、公开接口和既有历史不变。不造额外浏览器或 Runtime 方案。
- 治理只涉及两份控制、Stage Packet manifest、`scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py`、对应现有定向校验测试及新登记、计划、复核、扣账、收尾。计划绑定新身份、工具、文件闭包、浏览器回环、共享出站应用级策略、Cookie 路径摘要和文件元数据（不读内容）、预算及截止。已消费计划不能授权后继。
- 真实操作顺序：证明计划与自有只读副本，准备浏览器回环命名空间；记录一次性扣账；固定 BVID 一次无 Cookie 的公开身份 GET（不跟重定向）；证明真实浏览器树隔离；启动同一私有 Runtime、接受绑定 ready；由已拥有的新浏览器引入精确 Cookie 一次（文件漂移即拒绝），由正式组件签发一份租约；调用已绑定 Runtime 的真实私有诊断。真实 Runtime 和固定下载器共享出站，不能宣称内核级独占或全机请求对账。
- 效果上限：一次 order 6 诊断、一次静音无头浏览器、一次 Runtime、一次公开身份查询、一次 Cookie 文件读取、一次正式租约、一次私有 claim、一次固定下载子进程；最多 32 条受守卫元数据发送尝试、最多 2 个所选媒体轨各一次。无普通获取、真实网页导航、重定向、重试、替换、Provider、图谱、ASR、上传或发布。不涉及 order 5 或双视频准入。
- 先做离线正反对照和独立复核：旧扣账、错策略/身份、浏览器隔离缺证、Cookie 文件漂移、缺失或冲突的实际发送事实、子进程未闭合各拒绝。使用合成输入，不读用户 Cookie。仅保留闭式效果、原因和可验证清理信息；缺证记 unknown，不以退出码或许可推断已发送或零请求。没有可靠的终态或清理证明就不启动真实执行。
