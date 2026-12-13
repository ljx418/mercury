# H-PREVIEW：order 6 外层离线接线结果

坐标：V3 / Stage C / H-PREVIEW。按[四文件登记](242-hpreview-post-v108-order6-controller-registration.json)完成离线控制器和 Runtime 私有入口。**正式操作入口仍为 `unarmed`**，没有可执行真实许可。V108 已消费，不重放，不读取旧私有根；旧次源失败细因仍未知。

## 已实现及定向证明

- Node 控制器在效果前检查范围并要求单次扣账，核对正式 Runtime 实例 ID、一次租约与有界私有帧。工作空间调用和凭据由归属适配器负责；不接收原始 Cookie、envelope 或 bearer。没有可信终态时不发布成功；一旦尝试交接，未获正式任务清理证明就保留运行根，不依据 Runtime PID 退出推断独立下载器进程组已退出。
- Runtime 验证父身份、私有根、继承的独立命名空间监听器与隔离证明，才导入 App；只暴露原有本机凭据路由。使用同一个正式 App 实例发放、消费任务租约；实际诊断离开 HTTP 事件循环运行。父端断开后的取消和 worker 等待沿用现有收尾上限；超时不发成功收据、不声称下载器已退出。无公开诊断路由或 App/扩展产品入口修改。
- Node 最终定向 **8/8**，退出 0。Runtime 首轮旧回归 **6/6** 通过；3 个新用例初次均被库隔离检查拒绝，因为固定测试守卫给独立 App 进程提供的是内存凭据库。仅在测试载体显式选择 `UnavailableSecretStore`，未改固定守卫、生产拒绝或真实库构造。最终断网复验 **3/3**，退出 0，自有测试根闭合。覆盖同一正式 App 的 ASGI 发租约、一次私有领取、重复帧、父断开、真实下载子进程退出、挂起收尾不假绿；外部数据均为合成。
- 单独本机探针：非 root 的 Linux loopback-only 命名空间先设回环，再撤掉有效、环境和边界 capabilities 并启用 no-new-privs；经 SCM_RIGHTS 把监听套接字交到命名空间外。现有 Uvicorn 在该套接字完成 **1 次合成回环 HTTP** 并退出。实际 Node → Python 继承通道另证实 SO_PEERCRED 父 PID/UID、请求半关闭、回复和子退出。两条只证明底层能力，不等同于一次已合成的真实 Chrome/Runtime 操作。

## 最终独立审查

非贡献者 Dirac（`01a2683c-9920-74a1-ae7b-3e929b9d6baf`）复核最终字节，离线范围无剩余 P0/P1：

| 文件 | SHA-256 |
| --- | --- |
| `order6_diagnostic.py` | `95d5cbd4fd723547e01370dee903bc8165549b0c78395bbc7b33f007ea86e6de` |
| `test_v3_yt_dlp_downloader.py` | `9a97d56125fcae71fdce226145aef8e23747753687311e245616780ccc47a741` |
| `order6_transport_diagnostic.mjs` | `1fbb744300daa096ce14416cf51f45ff2e5e439ccf15439b791e0536390f66ec` |
| `order6_transport_diagnostic.node-test.mjs` | `c403d6a5b893654f122551f6538964aac865f565baf1c7358c03b49b932ee8bb` |

## 下一决策

当前批准的四文件范围不允许实际浏览器，包括本地 headless 启动。剩余缺口是**精确 Linux Chromium 构建接入上述命名空间、在其中验证浏览器和扩展 worker 不能外发、同次正式 broker 与私有入口的组合**。原 Windows CDP 路径不具备 Linux namespace 约束。不要再以更多模拟用例或额外套接字探针替代该证明。

最小后继验收是 **一次自有静音 Linux Chromium 本地资格**，使用合成凭据，不访问真实网页，不读用户 Cookie，不调用 Provider，不启动真实媒体：实际进程树无外发网络、只通过一个受限回环监听器领租约、同一 Runtime 一次私有握手、全树和根清理。通过后才冻结正式操作适配器、合法凭据输入和同一次真实准入，执行一次 order 6 零 Provider 取证。不能证明浏览器 egress 或合法凭据时不启动，不用双视频替代诊断。

本次真实浏览器、真实网站、用户 Cookie、Provider、真实媒体、发布、真实授权扣账均为 0；无 HTML 或 C0–C4 人工材料。没有宣布 B6/B7、Stage C 或 V3 PASS。
