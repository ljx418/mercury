# H-PREVIEW：V84 后继接续

V84 order 5 在证据回跳返回 `B6_PREVIEW_SEEK_BLOCKED`，终态没有区分实际拒绝条件。它在正常非零退出后关闭自有根，未进入 order 6。公开历史见 [V84 收尾](242-hpreview-v84-execution-closeout.json)，不读取已清理私有数据。

本次只开放两项离线修改：保留回跳收据的白名单故障类别；让现有本地资格及双视频入口绑定 V84 已消费的正常退出、公开终态、manifest、历史扣账与 lineage。旧 V82 站立授权锚点和截止不变，新的双视频身份必须严格晚于本地清理上限。使用 [精确范围](242-hpreview-after-v84-admission-scope-proposal.json) 和 [可复制的 Goal](../v3-hpreview-next-copyable-goal.md)。

回跳分类不公开 URL、目标时间或原始异常，不增加跳转命令，不修改精度或接受规则。没有精确分类时仍保留通用拒绝码。V79/V84 的历史子因均保持未知。

定向验证：Node 三组 263/263；复核修正三个大文件有界读取后，资格套件 17/17。Python 定向 27/27。实际生产只读挂载守卫与 V84 历史扣账校验通过。独立复核对 [同一构建及源码](242-hpreview-v85-build-review.json) 给出 OFFLINE_BUILD_READY。以上均不是产品真实验收。
