# GC-B6AE 章节展示截图架构

状态：D0 有界概念设计审查已闭环，D1 合同/安全冻结待办，2026-11-04。
不是实现许可、合同冻结、可见运行或 B6 PASS。
入口权威仍是 `../v3-execution-control.json`；GC-B6AD 已通过，GC-B6AE 处于
`offline_design_required`。用户批准本轮设计及多 Agent 协作，不自动批准新增公共合同。

## 1. 目标与不可替代的验收

用户阅读已生成的章节时，应能看到本章节时间窗内的真实截图，并跳转到该截图的
源时间。截图是展示材料，不自动成为 Provider 的语义引用。截图缺失不能通过修改
章节边界、塞入 evidenceId、重写质量结论或降低 B6 分母解决。

本轮是对现有 PRD 截图/跳转闭合要求的产品实现设计，不新增通用视频编辑器。
以下承诺不变：V2.1 字节与质量阈值、2..12 章、八次 comprehension 请求上限、
选帧云调用预算、六 primary source、reserve 禁用、四轴各至少 4、critical=0、
order-3 双 session sentinel、失败不发布及历史证据不可改。

完整接口、资源和发布规范见 [01-contracts.md](01-contracts.md)；执行与验收见
[02-workpacks-and-acceptance.md](02-workpacks-and-acceptance.md)；可复制提示词见
[03-claudecode-prompt.md](03-claudecode-prompt.md)。
[独立审查记录](04-independent-design-review.md)、[D1待办](05-contract-freeze-checklist.md)、
[目标架构图](diagrams/gc-b6ae-option-b.v3.html)。图纸是目标设计，不是当前代码图。

## 2. 当前链路和已证明的缺口

```mermaid
sequenceDiagram
  participant M as 产品媒体任务
  participant V as 固定采样与 OCR/视觉
  participant S as 语义合成
  participant C as B6 捕获
  M->>V: 最多八个预选时间点
  V->>M: 证据目录与 PNG，清理视觉沙箱
  M->>S: 已发布目录
  S->>M: 2..12 章，绑定目录摘要的 V2.1
  M->>C: workspace 与认证缩略图
  C-->>M: 任一章窗内无 PNG 则 SEEK_UNCLOSED
```

八个固定采样点不能保证覆盖最多十二个语义窗口。现有抽帧返回请求时间，不是
解码帧 PTS；现有 workspace 章节 ID 也不必等于 derivative 章节 ID。
GC-B6AD 只撤销了错误的“每章必须引用帧”产品规则，未声称解决展示覆盖。
历史 child-05 虽机器正向，语义评审为 NO-GO；child-06 六行失败，均不得重释。

## 3. ADR-01：选择独立展示代际，不追加语义目录

| 选项 | 结果 | 裁定 |
| --- | --- | --- |
| 只继续八点采样或再次跑六源 | 已知空窗仍存在，没有因果修复 | 拒绝 |
| 改章节、补引用、把最近窗外帧算合格 | 改语义或放宽冻结规则 | 拒绝 |
| 在语义完成后追加原 catalog 再改其 hash | Provider 消费的是旧目录，形成未声明的重新绑定 | 拒绝 |
| 合成前先密集抽帧，再重新合成 | 原料和云预算扩大，仍不保证稀疏窗口，成本高 | 本包不选 |
| 保留语义字节与目录，另发布不可变展示代际 | 新接口和版本成本明确，语义与展示失败解耦 | **选定设计路线，待合同批准** |

不建立第二套可变 semantic 文件权威。现有合成发布需要接入 task store 的不可变
semantic generation/head；旧接口可继续提供兼容投影，但不能另写一份竞争的 current
文件。展示代际只引用 exact derivative SHA、catalog SHA 和 source binding，不修改它们。

## 4. 目标顺序及模块所有权

```mermaid
sequenceDiagram
  participant UI as 产品客户端
  participant S as 语义发布所有者
  participant T as task store
  participant D as 展示操作所有者
  participant L as 源缓存租约
  participant F as 本地解码子进程
  UI->>S: 正常 synthesize
  S->>T: 原始 derivative 字节入不可变代际并提交 head
  UI->>D: POST，精确 semantic binding
  D->>T: 唯一操作槽与预算预留
  D->>L: 借用此前实际消费的同一缓存对象
  L->>F: 只读已验证句柄，零下载
  F-->>D: 同帧 PTS、像素、PNG、结构诊断
  D->>L: 关闭句柄并证明释放
  D->>T: 验证不可变文件后，撤销 fence + head CAS
  T-->>UI: 展示代际或不可用，不改变语义质量
  UI->>D: 按代际读取 manifest 和认证 PNG
```

所有 Python 路径相对 `services/local-runtime/navia_runtime/modules/media_companion/`。

| 所有者 | 当前入口 | 目标职责与禁止事项 |
| --- | --- | --- |
| 源来源 | acquisition/downloaders/yt_dlp.py、product_materializer.py、input_authority.py | 在真实消费时写 source receipt；不能事后按 BVID 推断 |
| 缓存租约 | media_cache.py | lookup-only、原到期时间、撤销/关闭/清理；不能调用 get_or_create |
| generation/操作事务 | task_store.py | semantic/display heads、唯一槽、撤销 epoch、预算、恢复；唯一发布权威 |
| 语义发布 | comprehension/service.py | 保持 Provider 原始产物；验证后提交 semantic head |
| 展示服务 | 新 display_representation/ | 规划、解码、封存、状态、清理；不含 Provider/OCR/VLM 客户端 |
| 时间与像素 | 新 display_representation/decoder.py | 同一帧的真实 PTS 与 PNG，独立于旧请求时间标签 |
| API | navia_runtime/app.py | 认证、Origin、当前任务授权、精确 body；不接受路径/URL |
| 产品 UI | runtimeClient.ts、product/MediaWorkspaceShell.tsx、ComprehensionViews.tsx | 绑定代际展示和状态，真实产品调用，而非 harness 专用路径 |
| B6 适配 | review_capture/review_bundle/blind_projection/b6_aggregate | 新版本并行读取、严格闭合、独立评审；不解码原始视频 |

## 5. 来源边界

门户：仅借用本次任务下载/消费记录对应的现存缓存文件；不复制原视频，不新增
hardlink，不延长 expiry，不更新 accessedAt，不因 reader 阻止 LRU/用户删除。
缓存缺失、过期、替换、来源 receipt 缺失都终止该操作，不能重新下载或搜索。
首版仅支持完整源视频与经证明的 identity/affine remux；section、未知 edit list/断续映射拒绝。

本地导入：保持“准备帧/音频持久化后、ASR 前删除原视频”的原契约及既有 v1 帧展示。
**首版新 display operation 不支持 local import**，在读取源或预留解码槽之前返回
DISPLAY_SOURCE_UNAVAILABLE。旧 prepared PNG 的请求时间不是实际 PTS，且删除原视频
后不能证明全窗口最近帧或消除重复 PTS 歧义；不把它们升级为新版本证明，不从门户缓存
借同 BVID 文件。今后支持新 display operation 必须另审“准备帧 provenance + 单独选帧规则”，
不是顺便延长输入留存。本包不承诺本地导入任意十二章全覆盖。

自动生成展示图片、原视频上传、补充 OCR/VLM/语义调用、历史候选复用均不允许。

## 6. 合同差异与审批点

**contractChange 不能写 none。** 待批准的变更为：

1. 新增 versioned representation API、workspace generation envelope、操作/错误合同。
2. task store 内部 generation、source receipt、revocation fence、持久预算和恢复协议。
3. 新增只读缓存借用能力，覆盖用户清理、过期、驱逐、取消、重启，不扩大原始视频留存。
4. 新增精确有理数时间、display frame ID；不冒充 semantic evidenceId。
5. 新 B6 bundle/seek/capture/binding 版本，更新盲态投影与冻结协议的后继版本，明确展示
   相关性不等于引用支持。旧版本及旧 rubric/prompt 字节不动；评分阈值、critical 与 sentinel 不变。
6. 新的本地展示资源限额和纯本地解码依赖封存，不计为云预算扩容。
7. 完整 part 的容器/播放器时间映射、采集时 remux 观察、必要的 catalog 生成前音频
   offset 转换，以及持久 generation 配额/退役回收，是新增产品政策，不是当前代码事实。

Codex 独立文档审查通过后，主会话必须给出有边界的合同/安全批准记录，并同步 PRD
增量、API、验收计划、冻结 schema/protocol 和 stage packet，才能允许 ClaudeCode 写产品代码。
用户未要求延长 raw retention 或新云用途；这两项仍禁止，不由本设计推定许可。

## 7. 不确定性和停止条件

- 提案限额不是性能实测；D1 决定是否冻结这些上限，P1 再证明上限内可工作的范围。
  P1 失败则回 D1，不得静默放宽，也不能把未测性能写成已保证。
- 单幅窗内帧只能证明位置和来源，不能证明画面与章节内容相关；四轴盲评仍独立。
- 本地解码精确时间不等于门户播放器实际落帧精确。机器门验证同一精确 seek target；
  真实播放器可执行性/体验仍需独立 review/B7，不能用原 2 秒容差收据宣称逐帧精确。
- 正常源替换/撤销在产品所有者内检测；对同用户恶意任意内存/DB/文件改写不声称防御。
- 缓存失效可使合格语义产物没有截图；这是不可用状态，不是 limited 自动升级 complete。
- 本设计仍不能保证未来六源语义评分或 sentinel 通过。Stage B、Stage C、V3 均未完成。

## 8. 设计来源与证明范围

三名参与设计的隔离 Agent 分别调查生命周期、安全、发布一致性、PTS/验收；均只读。
最终独立审查必须另起没有参与上述设计的 Agent。文件级源码索引以 02 的工作包为准。
本机环境只读查询显示 PyAV 19.0.1；这仅证明当前可导入发行版存在，不证明产品直接依赖
已声明或解码方案可行。实现前必须显式声明/锁定及在 sealed dependency identity 纳入。
当前/目标图和本文件是设计证据，不能计入运行通过数。
