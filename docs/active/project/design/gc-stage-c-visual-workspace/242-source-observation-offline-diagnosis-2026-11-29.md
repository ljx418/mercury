# C4 B 来源观察拒绝：离线因果定位

坐标：V3 / V3-5.10 / Stage C / H-PREVIEW-CORE / 路线 A。
范围：现有源码、未销毁的脱敏终态、全新合成离线反例。无真实媒体、模型推理、
Cookie 读取、浏览器、Runtime 服务、Provider 请求或授权消费。
历史 C4 数据已销毁；本报告不读取、不复原它，也不修改历史终态。

## 结论

已确定实际拒绝链路和一处诊断信息丢失；未确定 C4 原始底层异常。

1. C4 B 的 `pending_proof_observation_absent` 是先发生的来源观察拒绝。
2. 该链路未建立可用 transport，不能返回完整 lineage，不能建立 pending proof。
3. 后续 `_record_consumption()` 查不到本次精确绑定下可用的 acquisition
   provenance，记录 `callback_no_cache_provenance`，不调用 recorder。
   查找返回空不等于数据库中从未存过任何 provenance 记录。
4. 来源准入据此拒绝 B，B 未进入合成。这不是 comprehension Provider 故障。
5. `secondaryQualification()` 仅保留绑定布尔及五个 stage；它删除输入中已经
   净化的 `observation`，连同阶段、异常类别、transport 和 wrapper capsule。
   后续 `projectSecondaryQualification()` 再次执行同一投影。这是确定的信息损失，
   不是 C4 来源失败的已证实起因。

## 源码所有者与证据边界

| 所有者 | 实际行为 |
| --- | --- |
| acquisition/downloaders/yt_dlp.py::_download_video_file | 观察异常被捕获；transport 置空；先记录观察拒绝，失败时不返回 lineage |
| 同文件::_cached_video | 仅在 context、实际下载 lineage、cache entry 都成立时建立 pending proof |
| 同文件::_finalize_mapping | 没有 pending proof 就不建立 mapping/provenance；第一拒绝不被后来的缺失码覆盖 |
| 同文件::_record_consumption | 必须查到当前 task/acquisition/generation/consent/bytes 绑定的 provenance 才调用 recorder |
| source_producer_diagnostics.py::ProducerTrace | 已记录真实观察阶段、异常类别、cause、transport；stage 的首个拒绝锁存 |
| run_one_bvid.mjs::sanitizeSourceProducerDiagnostic | 已有严格的 observation/transport/capsule 白名单及独立 catalog 校验 |
| lib/secondary_qualification.mjs::secondaryQualification | 只投影 schema/binding/stages，丢弃前述 observation |

上述 Runtime 与 secondary projector 的字节摘要仍等于 C4 使用的版本。
公开终态与 attribution sidecar 均不含 B 的 observation；不能从 A 的记录、
同日其他任务或合成反例补填 B 的历史事实。

## 生产所有者反例矩阵

新增 `source_observation_causal.node-test.mjs` 及其 Python 测试夹具。
8 项测试驱动 13 个独立合成场景，实际运行 downloader/cache/trace/provenance 查询，
仅替换下载及物理观察边界。占位文件不是有效媒体，也从不解码。
`Popen`、socket 与 consumption recorder 均有未调用断言。

| 注入边界 / 对照 | pending_proof | callback_dispatch | 说明 |
| --- | --- | --- | --- |
| 直接观察抛 OS / Value / Attribute / Runtime / Timeline 异常（5 场景） | observation_absent | no_cache_provenance | 相同 stage 签名，原始异常类别不同 |
| wrapper 携带 catalog 合法 t107 拒绝（1 场景） | observation_absent | no_cache_provenance | 实际最后阶段 transport_read；不是直接 video_observation |
| 直接观察的真实 budget owner 拒绝 time / size / invalid（3 场景） | budget_exhausted / invalid | no_cache_provenance | 该直接分支可区分；测试局部限额不修改产品限额 |
| 已有缓存但没有本次 provenance，下载回调不执行（1 场景） | lineage_absent | no_cache_provenance | 纯缓存命中不能单独解释 C4 的起始观察码 |
| wrapper 内层携带 time / size / invalid 原因（3 场景） | observation_absent | no_cache_provenance | 外层统一 ValueError，内层原因只在 capsule 中；不能据顶层码排除预算原因 |

前六个不同原因的真实 owner 输出，经现有 secondary projector 后完全相同。
这是不可逆投影的可执行证明，不是 C4 媒体字节的复现，也不是实际 t107/预算耗尽证明。

## 可以排除与不能排除

- 可排除“只有 cache hit、根本没有观察失败”作为该执行链的完整解释：对照产生
  `pending_proof_lineage_absent`，不是 C4 的首个观察码。不能泛化为缓存系统无其他问题。
- 当前首个拒绝不是已记录的 context/observer-identity/source-mismatch/postprocessor/
  transform-unproved 分类；不能因此宣称相应底层系统全面正常。
- acquisition cache entry 存在与 provenance 存在是两件事。C4 callback 的精确分支
  是后者缺失，不是 cache entry 缺失，也不是 recorder 自身抛异常。
- 不可排除直接观察异常、读取/解析失败、wrapper 内部拒绝或预算耗尽。
- 不可断言 B 命中 t107、音频误差、特定 OS 错误、文件不存在或任何 Provider/429 原因。

## 最小后续修正设计

下一实现包只修诊断留存，不猜测或放宽产品谓词（本设计尚不是实现 READY）：

1. 复用 runner 已有的严格 observation/transport/capsule 校验所有者；需要共享时
   机械抽取并证明原行为一致，不复制第二套词表，不直接透传输入对象。
2. 在 secondary 的私有回执与终态投影保留同一 task/source/acquisition 绑定的
   观察阶段、异常类别、cause、计数、transport 与 catalog 绑定 capsule。
3. 明确内部记录的新版本及旧 v1 只读兼容。历史 v1 保持“无该事实”，不伪造缺省事实。
4. observation 缺失/非法与资格判定分开呈现；不得利用诊断修正制造 qualification PASS。
   拒绝时仍须先持久化脱敏归因，再清理；写入失败不准进入后续 synthesis。
5. 将本矩阵用于版本化回归：新投影应能区分不同观察原因，并严格拒绝未知字段/
   外来绑定/非法 capsule；历史 C4 投影及文件字节不变。
6. 完成受影响 L0/L1 和一次集中独立审查。无需为此重跑全 Runtime/Stage B，
   无模型、预算、阈值、public schema、Provider 配置或源集合变更。

本轮仅离线定位及测试，没有实施上述生产诊断修正，没有启动后续真实操作。
C4 已消费且数据已销毁，原异常在现有保留证据下无法唯一恢复。
当前没有双视频人工预览；队列/并发、完整图谱/布局、正式 B6/B7、Stage C 出门、
Stage D/E、V3-6/7 与最终复盘仍按原计划开放。
