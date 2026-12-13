# Stage D 导出：可复用基线与缺口

定位：正式验收准备的只读源码检查。本记录不启动 Stage D、不冻结合同、不表示测试或验收通过。

## 当前实现

- Runtime 的 `MediaExportService.create` 校验任务权威、修订和可导出状态；生成 JSON bundle 或 Markdown ZIP、成员哈希和 manifest。产物由 `MediaExportService.artifact` 提供。可复用本地产物绑定、哈希及下载链路。
- 扩展 `MediaWorkspaceShell.tsx` 的 `MediaExportPanel` 已能向 Runtime 创建并下载上述导出。
- `ComprehensionViews.tsx` 仍在大纲呈现中提供视频章节、知识长文、图文笔记和深度专栏。这个视图切换本身不是独立的生成式导出。

## 从基线到 WP4

1. 按[WP4 原计划](../handoffs/v3-claudecode-implementation-2026-10-15/09-wp4-stage-d-export-acceptance.md)先核对并冻结 profile/artifact 合同、五种独立风格、失败码和取消/恢复夹具。未冻结前不沿用现有导出名冒充新合同。
2. 在现有导出所有者内设计可选覆盖范围、篇幅、来源截图和引用结构；将长文风格的生成入口迁到导出。保留默认视频大纲导出，导出失败不回写 grounded projection。
3. 将来源绑定与结果发布分开验证。复用本地成员哈希与下载；另外验证独立生成输入绑定、取消、Provider 拒绝、写入失败与重开。单任务单 Provider，不上传超出用户授权的文本或媒体。
4. 正式分母仍是前三个冻结样本各五风格（15 项），加六样本默认大纲导出（6 项）；结构异质、引用可返回、截图真实、取消/失败不污染、哈希绑定均保留。不得用四种大纲布局或一次 JSON 导出替代。

前置仍为 WP3 与合同冻结；本次未跑导出用例或真实 Provider。验收由独立复核和正式运行收据证明。
