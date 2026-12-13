# H-PREVIEW：V102 后切源取消的因果对照

V3 / Stage C / H-PREVIEW。V102 的同构建资格、候选准备及真实预检已通过，唯一双视频额度已消费。本文是离线设计，不授予代码修改、测试或真实运行权限。

## 运行证据

1. [公开终态](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T105215Z/preview-terminal.json)证明 order 5 取得来源资格，随后任务在合成前变为 `cancelled`，以 `B6_STAGE_A_MEDIA_TASK_BLOCKED` 停止。账本记录合成及 Provider 均为 0，完整请求对账未知。截图、HTML、order 6 均未产生。
2. [同次取消观察](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T105215Z/cancellation-observation.json)与终态摘要互绑。观察到 worker 的同任务 projection 取消，类别 `source-changed / different-video`；未观察到该请求的 HTTP 2xx，不等同于证明 HTTP 失败。触发者、实际 URL、切换是否持续仍未知。
3. 独立只读核验定位到生产 `chrome.tabs.onUpdated` → `PortalProcessingOwnerGuard.onTabUpdated` → `cancelOnce`。对已绑定标签页，事件的规范身份与绑定不同即发起取消；`different-video` 来自可解析路径中的视频标识与绑定标识不同。这个判断不读取最终播放身份，也不判断是否随后跳回。V90 曾观测到 `source-changed`，但它的触发类别缺失，不能用 V102 补写历史。

## 最小下一步

- 先在已存在的 owner guard / background 测试入口用合成 Chrome 事件和投影替身做一个对照：`A → A` 同视频跟踪参数变化不删；`A → B → A` 短暂错位；`A → B` 确认真实切源，同任务恰一次取消。其他标签页和分 P 绑定继续隔离。核对事件载荷身份、当前标签页身份、事件代次是否一致，只公开闭集枚举，不公开 URL 或视频内容。
- 若事件载荷和当前标签页不一致可以复现误取消，只在既有所有者内解决该竞争，证明真实切源仍会取消。若触发的是实际切源，保持 guard 不变，定位生产导航或验收入口的触发者。**不同视频不能被当成同一来源，也不能让任务跨来源继续。** 不做通用重试、不拉长候选阈值、不再重做已通过的准备层。
- V102 没有到达 V101 所修的显示后阶段，不宣称那项纠偏已获真实验证。先收敛此先行阻塞，再决定是否需要变更和新准入；不把不同运行的部分结果拼成一次人工验收。
