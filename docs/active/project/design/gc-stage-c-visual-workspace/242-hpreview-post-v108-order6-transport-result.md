# V108 后继 order 6 传输诊断：离线实现与剩余门

坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。范围见 [已批准登记](242-hpreview-post-v108-order6-transport-registration.json) 与 [五文件工作卡](242-hpreview-post-v108-order6-transport-workcard.md)。本文不授予实际运行，不修改旧证据。V108 的底层原因仍未知。

## 本次实现

- 普通下载入口和产品默认重试策略不变。新增私有诊断子入口，复用冻结 yt-dlp、归因选流和传输观察。只接受窄模式的固定参数和原生 HTTPS 下载；明确分开取得元数据与发送媒体。已选表示验证前不能发媒体；重定向、回退和首败后的重复发送不能越过 HTTP 写入前的门。
- 父子使用同一绝对单调时限；父侧把任务的撤销通知转发给子侧，子侧在 TCP/TLS 连接后、HTTP 字节发送前再检查。只能证明门已观测到取消后不开新发送，不能撤回已开始或尚未收到通知的发送；父侧观察到取消则不报成功。
- 两轨完成但 remux 失败与传输失败分开，父进程收到并确认退出后仍可判断同次绑定的回执；直取复用生产的完整封套预算、v2 音视频形状和物理观察。退出、描述符、凭据 FD、凭据文件、自有根、凭据引用和取消通道分别核验。凭据释放不等于正式任务关闭。

## 不能启动真实取证的原因

现有 `ProcessingHandoffOwner` 没有提供正式的“同次 order 6 来源 + 选中表示 + task lease + 已接线撤销”绑定，也不能靠可按需创建的 stop event 证明授权。普通 local-processing guard 要求已经消费的 handoff，试图借用它会改变本次尽早止步的边界。五文件范围内默认装配明确拒绝，不创建任何替代凭据权威、对外路由或后台任务；离线正控使用显式测试替身，不算生产准入。

下一步先在已有任务／租约所有者补齐**真实正式绑定和明确收尾**。独立复核定位到两个超出本包的生产所有者：`processing_handoff.py` 证明来源、顺序选流、租约、撤销绑定；`acquisition/coordinator.py` 持有 in-flight 任务直到实际退出和取消收尾。准确撤回租约回调留在现有 `credential_transport.py`；无需改 `task_store.py`，不加公开路由。下一包用真实所有者断网对照，不接受注入测试回调为准入依据。只有能可靠归因、能改变后续修复决策且有实际准入，才能考虑一次 order 6 窄取证。否则保留 UNKNOWN，不花完整双视频成本碰运气。

## 验证与复核

- 两个受影响的 Runtime 测试文件合并 **73/73**（exit 0）。最后的 API charset 限定是唯一后续生产差异，最终字节下相关四个 API 对照 **4/4**（exit 0，新增一例，三个直接受影响旧例重验）。不声称在最终字节上重跑全部 74 例。原有 Node 来源归因回归 **12/12**（exit 0）。未跑全项目套件。
- Runtime 测试使用既有经批准源重建的原守卫和原 carrier，验证其精确摘要、实际 bootstrap 为 `verified`，全新自有根在进程退出后删除。断网命名空间；HTTP 对照替换 socket 发送，保留固定选流、HTTP 代码和解析。未改守卫。启动阶段的 Python 3.13 备选因 ABI 无法收集；调试态用例曾失败，未计入最终通过。
- 独立子侧复核 `01a2683c-9920-74a1-ae7b-3e929b9d6baf`：最终摘要无剩余子侧阻塞；父侧复核 `01a26834-785a-77d1-8642-d487c6b8bc83`：直接观察、凭据 FD 与期限发现已闭合，正式生产绑定仍缺。取消传播不是瞬时，实际所有者须保留正式通知到发送的边界。

| 最终文件 | SHA-256 |
| --- | --- |
| `acquisition/selected_download.py` | `5b0bff3107b41d68c764a9ace67339315e89ec19a23e960f65168d023c9a6615` |
| `acquisition/downloaders/yt_dlp.py` | `57c5aff81d19bb6d50edcffc1345dea8ad5cb2d93e9c7db7ed1806fdacba7cda` |
| `credential_transport.py` | `1361b935c0a3e7c17b4e6fb517cfd41f3a7b63fd0efdee433b593013c6d6e5de` |
| `tests/test_v3_b6ae_c_selected_download.py` | `9a525fce9c38491f028458e3c0d7be081ecb30039a22f57bbae988e5e5de4432` |
| `tests/test_v3_yt_dlp_downloader.py` | `f5048436ae9233dbe7e9d45231c4546271b8b8be48eab451ddb44d0d4c5122bd` |

无历史根复用、Cookie、真实网络请求、用户媒体、浏览器、Provider、图谱或实际额度扣账。未形成同次中文 HTML、C0–C4 或脱敏截图；H-PREVIEW、正式 B6/B7、Stage C 和 V3 均不标 PASS。
