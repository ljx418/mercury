# V81 H-PREVIEW 实际运行收尾

坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。新授予的 12 小时内，冻结了一次本地资格和最多一次条件式双视频。两项均已消费并关闭；无重试。

| 阶段 | 结果 | 可信证据 |
| --- | --- | --- |
| 断网组合 | 10/10；真实发送、接收和清理，正控双守卫 29.8 ms | [工作卡](242-hpreview-after-v80-admission.md)；隔离测试账本，不是 V81 实时守卫性能 |
| 本地资格 | 退出 0、单次静音 Chromium、确切 worker 与本地页、根和浏览器已清理 | [资格收据](../../evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T001929Z/qualification.json)，manifest 通过 |
| 真实预检 | 准备通过；范围握手通过；事实接收超时和发送失败 | [预检失败](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T002729Z/preflight-failure.json)，manifest 通过 |
| 实际退出 | 退出 1；未产生产品终态；自有根已移除 | [控制器收尾](../../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T002729Z/controller-exit.json) |
| order 5 / order 6 | 均未执行。Provider 调用记录为 0，完整请求总数未知 | 预检在 runner 派发前停止 |
| C0–C4 / 中文 HTML / 截图 | 未验证、未生成 | 无同次双视频，不能复用本地资格或历史截图 |

计划 `0000ee10e90f27187bbb267865bde3f8822b3e8df30df90fd3efc59ce00831dc`，run `gc-b6b-20261209T002729Z`。实际持久账本回读证实两项扣账；两次根均不存在、主机无本次挂载、既有扩展底座字节不变、暂存构建按身份移除。两份控制已恢复离线，旧 ID/根/额度均不得复用。

## 准确归因和下一动作

新诊断把本次失败定位为 `preflight.factsReceiverTimeout` 与 `preflight.factsSenderSendFailed`：资格事实没有在原 5 秒时限内交付。无 Provider HTTP 429。它不能反推 V80 历史异常，也不能分配实际耗时给某个守卫子检查。

不要再用隔离写账本的耗时或单次权威读取的耗时代替真实路径。先在断网环境中保留生产父子，接入当前执行控制、Stage Packet、只读扩展挂载、真实持久扣账的等价布局与**全部**同步守卫，分段计时定位。优先去掉重复的读取、解析和完整验证，把稳定、摘要绑定的准备工作移出 5 秒窗口；窗口内仍验证当前撤权、有效期、附着与确切扣账，两次守卫及权限边界均不放宽。完整正负对照和清理证明达标前，不再消耗真实槽位。
