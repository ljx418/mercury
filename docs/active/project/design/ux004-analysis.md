# UX004｜视频分析架构与创作复用

仅审计当前公开源码。未运行测试，未读取真实内容、调用模型或引用历史验收。**本次不评分**，下文风险不是已观察到的内容错误。路径基准：后端 `services/local-runtime/navia_runtime/modules/media_companion/`，前端 `apps/chrome-extension/src/modules/media_companion/product/`。

**优先保住能回看的细节，不先提高顶层章数。** 产品抽帧、转写聚合和语义投影分别决定看到了什么、能引用多细、用户最终读到了什么。增加章数不能补回未采到的画面，也不能让重复的章结论变成新论据。

## 代码审计

| 环节 | 代码事实 | 高收益缺口与建议 |
|---|---|---|
| 采集与 ASR | `acquisition/bilibili/acquirer.py` 的 `resolve_identity`、`acquire_subtitle`、`acquire_audio` 区分分集身份、平台字幕与音频；`acquisition/transcript_service.py:run` 调用 `provider.transcribe`。产品 `product_materializer.py:_translated_segments` 按音轨来源转换时间，`_compact_segments` 追加后满 12 段或跨度达到 45 秒即合桶，末桶保留。 | 桶不是逐句引文，45 秒也不是严格时长上限。保留桶到原段的索引、来源和片内时间；数字、否定、引语回到原段核对，不将桶首当原话起点。 |
| 视觉与 OCR | `product_materializer.py:_materialize_visual` 要求已完成转写；本地导入沿用回执帧，否则 `_distributed_frame_timestamps` 按时长分钟数向上取整，最多 8 个内部均布点。逐帧 `observe`、`dispatch`，OCR 拼成文本，空结果也写入提示语。独立 `vision/sampling.py:sample` 的候选 24、选中 12、云端最多 8 不是上述均布实现。 | 短暂图表、结尾反转可能漏采；空 OCR 不是事实。分开记录缺失状态、识别置信度和框；同一帧的 OCR 与描述不可冒充两个独立来源。保持云端上限，优先试首中尾保底加场景变化去重。 |
| 证据输入 | `comprehension/service.py:synthesize` 排序后将全目录的 ID、类型、起止时间和文本送入适配器；`comprehension/synthesis.py:synthesize`、`synthesize_v2` 在分块前拒绝空集或超过 240 项。 | 不是自动抽取前 240 条。按每帧 3 项计算，8 帧占 24 项，217 个转写桶再加这些帧即超限。先预检并显示缺口；若要分层选证，保留全目录摘要、选中 ID、遗漏时段及映射，不能静默截尾。 |

### 章数不是单一配置

- 本地预览：`comprehension/service.py:_chapters` 以单元数平方根取整，最多 12，至少 3 个单元时下限 3；按词集差异、停顿和转折词选边界。单单元可出 1 章，不是语义发布。
- 旧合并：`comprehension/synthesis.py:synthesize` 的合并提示要求 2 至 10 章，但 `validate_synthesis` 接受 2 至 12 章；仅超过 12 才触发 `_compress_chapters`，目标 10。不能据此说第 11、12 章必被裁掉。
- 语义生成：`chapter_budget_policy` 按**证据跨度**算软上限 `max(2,min(12,不同起点数,3+向上取整(跨度/4分钟)))`，目标为每 3 分钟一章向上取整，夹在 2 与软上限之间。`comprehension/quality.py:_prepare_candidate` 硬验 2 至 12、起点递增及章内证据相交；`assess_chapter_balance` 另查集中度和跨度。时间均衡不证明主题完整。
- 显示：`display_representation/service.py:_derivative_chapters` 和前端 `MediaWorkspaceShell.tsx:currentSemanticProjection` 同样硬验 2 至 12；前端还要求单层、章序一致、`keyPoints === [thesis]`（按内容比较）。只改提示词或后端上限会造成消费端拒绝。长片先用章下证据索引，不改章树。

### 从语义到图谱和显示

1. `comprehension/service.py:get` 的工作区可呈现本地、旧合成或 grounded 结果；`_synthesized_chapters` 按任务、修订、序号和起点重算章 ID。工作区 v2 不等于 V2.1 语义代。`semantic_projection` 要求当前语义头、授权、complete 或 limited、证据及源一致；核对后换回不可变派生章 ID，重算目录摘要、时间线和思维导图，清空风格字段。**同一 outlineId 不保证章 ID 相同。**
2. `comprehension/concept_graph.py:_projection` 读取语义投影，`_served_snapshot` 按指定代读取；概念图不是 `_mindmap` 的章节树。前端 `ComprehensionViews.tsx:conceptNodeSeekMs` 要求跳点落在节点引用的证据区间；`MediaWorkspaceShell.tsx:manifestMatchesWorkspace` 逐章比对 ID、序号、时间和证据及整体绑定。提供明确的缺代、过期、缺证据状态，不能按相似标题跨代拼接。
3. grounded 章的要点只有章论点；`ComprehensionViews.tsx:OutlinePresentationContent` 笔记模式同时展示论点和要点，存在重复。`service.py:_timeline` 的要点时间按章内位置计算，不等于原句时间。优先从已有 claims 关联直接证据，展示“结论、依据、限制”，另标导航点和可核验引文。

## 三视角十问

未来对同一获准样本，先独立标注原片事实、时码与反例，再逐题记录输出、证据 ID 和判断理由。每题 0 分为缺失或错误，1 分为部分正确但缺关键条件或定位，2 分为准确、完整且可回查。满分 20，分视角报告 6/8/6 的上限；材料不足标未评，不折算总分。虚构引语、错源或跨代引用单列阻断，不用总分抵消。

| 视角 | 核对问题 |
|---|---|
| 初看者 | 1. 一句话能否说清核心问题与结论？ 2. 章节是否覆盖开端、关键转折和结尾而不重复？ 3. 点进章节能否看到对应例子而非泛泛摘要？ |
| 核查者 | 4. 人名、数字、单位和否定是否与原句一致？ 5. 关键图表能否定位到支持它的画面？ 6. 字幕与画面冲突或缺证时是否明示？ 7. 图谱关系方向及因果强度是否有直接依据，能否跳回原处？ |
| 创作者 | 8. 能否提取带背景和限定条件的素材卡？ 9. 能否区分原话、转述和作者推断？ 10. 重排成脚本后能否逐条回源并发现失效引用？ |

## 创作复用与成本

建议新增本地草稿引用层，不写回分析产物。以任务、修订、源身份、语义代和证据摘要绑定素材卡；卡片引用语义章 ID、claim、证据 ID 与时间区间，图谱节点另绑定图谱代。创作顺序独立于原片顺序；文章、笔记、脚本共享卡片，作者文字另存。默认只读已有授权派生数据，不复制原媒体、不自动重跑；换代或删除后停止引用，显式复核再关联。limited 随卡传递，未核对原段不得标原话。

| 优先级 | 方案 | 粗估工程成本与运行代价 |
|---|---|---|
| P0 | 去重、补证据入口、区分导航与引文、输入容量预检 | 1 至 2 人日；已有投影本地计算，无新增模型调用 |
| P1 | 章下证据索引、素材卡与失效检查 | 3 至 5 人日；增加本地索引、草稿存储及版本校验 |
| P1 | 场景候选、OCR 去重、分层选证与覆盖报告 | 4 至 7 人日；额外本地解码和 OCR，云端不扩额；需审查选证与引用合同 |
| P2 | 超过 12 章或多层语义树 | 预计 8 人日起；联改生成、校验、图谱、显示、前端及兼容方案，可能增加上下文和解码成本 |

以上为单人开发量级估算，不含真实样本评测、外部费用或授权等待，不构成验收结论。
