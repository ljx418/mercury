# H-PREVIEW：order 6 单次 Chromium 本地合成资格

用户决定：批准方案 A。效果上限是一次全新、自有、静音 Linux Chromium 本地合成资格；不是 V108 重放、真实媒体或双视频准入。前序[外层离线结果](242-hpreview-post-v108-order6-controller-offline-result.md)不作本次证据。先完成离线接线和独立复核，在控制与 Stage Packet 一致并绑定最终字节前不启动。

## 精确候选范围

- `scripts/stage_b_b5_3/order6_transport_diagnostic.mjs` 和 `scripts/stage_b_b5_3/test/order6_transport_diagnostic.node-test.mjs`：复用现有控制器，使本地合成模式能通过可信扩展文档调用真实 broker。正常真实次源入口继续不启用。
- `services/local-runtime/navia_runtime/modules/media_companion/acquisition/order6_diagnostic.py` 和 `services/local-runtime/tests/test_v3_yt_dlp_downloader.py`：保持 Runtime 正式 App、同进程租约所有者、继承 socket 和私有入口，隔离测试外部媒体边界；不改公开路由、公共合同、许可策略与有效期。
- `scripts/stage_b_b5_3/order6_local_qualification.py`（拟新增，如需）：本次唯一 Linux 隔离与继承描述符入口，复用系统工具及现有所有者，不引入代理、全机配置或通用测试平台。
- 既有两份控制、核对脚本、Stage Packet manifest、一次范围登记及最终执行、审查和收尾收据。实现文件一人一写，Codex 集成和唯一实际操作者，独立非贡献者复核最终候选。

## 启动前及同次验证

1. 使用本机已安装的 Playwright 1.60.0 和历史同字节 Chromium 1228（278568152 字节／SHA-256 `2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801`），绑定实际扩展树、Runtime 与适配器。不要用默认不同 revision、不安装、不下载。仅有可运行候选才扣用一次。默认 headless；任何可见或前台动作先告知，不切 Windows。
2. 本次整个操作封闭于无出站的本地系统隔离；浏览器在只有回环的独立网络命名空间，以非 root、无有效／可获网络管理能力、no-new-privs 运行。浏览器及扩展 worker 和其后代处在实际边界中。只开放一个精确的 Runtime 监听器；已证明监听 FD 可跨命名空间移交，不引入 TCP/HTTP 代理。不能证明进程树归属、出站阻断或无凭据的 App 环境时，不消耗 Chromium 预算。
3. 唯一业务动作是从可信扩展工作区走正式许可条件和凭据组件，借助只为本次准备的合成 profile/合成凭据签发一份正式任务租约，然后由同一 Runtime 的私有入口消费一次。有界对照不允许用户 Cookie、真实 B 站页面、真实媒体、Provider、图谱、普通获取、ASR、发布和上传。可复用正式的合成权限 fixture，但不能伪造正常产品同意、真实会话、租约或成功收据；对离线替身范围如实注明。合成媒体对照不通过真实来源资格。有效期不延长，无重签、无重试。
4. 一次真实本地启动，须同时留存：精确候选和单次扣账、实际浏览器及 worker 归属和出站阻断、正式 broker 到同一 Runtime、私有诊断到达、实际进程退出、效果对账和自有根清理。缺少任一项就是未通过；不以历史资格或多个不相连的探针拼成通过。

本次不占用 order 6 的真实取证、不自动开启后继。失败后只收尾和归因，不复用额度。资格通过后，根据取证可区分性申请一次真实次源，仍零 Provider/图谱；完成后才进入同构建双视频和中文 H-PREVIEW 异步人工验收。
