# H-PREVIEW：Runtime 纠偏后的单次本地组合资格

本文件只列出待批准范围，不激活执行。坐标：V3 / Stage C / H-PREVIEW / order 6 本地组合资格。沿用原目标：同次真实双视频与中文人工审阅材料；本地资格不代替它。

## 已有证据与需要补齐的证明

- [浏览器负向收尾](242-hpreview-order6-readonly-fixture-result.json)证明浏览器实际启动、扩展 worker/进程树隔离和清理，未证明 Runtime `ready` 或租约；原成因保持未知。
- [Runtime 离线正反对照](242-hpreview-order6-runtime-startup-result.json)证明纠偏后真实 Node→Python App 的绑定 `ready`，及错误 listener 在 App 初始化前被拒。对照在 `ready` 即停止，不签发租约；合成浏览器谓词不代替真实隔离。两份历史均不重跑，不使用已清理目录，也不拼成资格通过。
- 只读比对上一个封存计划的 358 个路径：缺失 0；内容变化限 `order6_local_qualification.py`、`order6_transport_diagnostic.mjs`、Runtime 私有 `acquisition/order6_diagnostic.py` 与两份执行校验脚本。新候选用同一 358 路径集合及新摘要，不新加测试树，不复跑原全量。

## 一次批准的范围

1. **最小准入接线。** 只允许 `scripts/stage_b_b5_3/order6_local_qualification.py`、`scripts/stage_b_b5_3/order6_transport_diagnostic.mjs` 改精确后继计划/控制/debit 引用；`scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` 只补后继绑定及反重放校验。必要定向回归只写 `scripts/test_verify_v3_execution_control.py`。两份控制、现有 Packet manifest 与后继登记、计划、独立复核、扣账、终态可写。本次不再改 Runtime 产品源码、租约权限、合成数据、阈值或预算。保留两份已消费本地资格的精确 plan/review/debit/result 以及 V108；新计划不能指向旧 debit、运行身份或目录。源码冻结与独立审查完成前，实际预算为零。
2. **前置全绿后一次实际本地资格。** 新身份、全新自有根、同一已验证 Linux Chromium/Playwright 工具链，启动前复核当前双控制、只读封存的同一个扩展副本及 CDP 管道。最多一次自有静音 headless Chromium、只走受限回环和合成凭据；用户 Cookie、真实网页、真实媒体、Provider、图谱、上传和发布全部零。前置不通过不启动；已扣账不重试或替换。
3. **同次准出。** 只有真实 Chromium 及 worker 出站隔离有效、Node 接受该 Runtime 发出的绑定 `ready`、由正式组件签发合成租约、同一 Runtime 私有入口实际消费并释放、有效期与效果计量符合要求、实际退出和自有根清理全部获证才通过。缺事实保留 `unknown`，不继续真实次源。通过后，仍须单独有效准入才能做零 Provider 的真实 order 6 取证和 order 5 → order 6 双视频验收。
