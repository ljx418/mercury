# GC-B6AE 合同与状态设计候选

未冻结；以下是唯一合并设计，不得由实现者自行替换字段/预算/生命周期。
公共合同批准前不写生产 schema，不启动实现或真实视频。

## 1. 数据约定

所有对象 exact key set；未知/缺失/null 字段拒绝，只有列明 nullable 的字段可 null。
布尔不接受 0/1/字符串。SHA 为 64 位小写十六进制。revision/epoch/order/count 为
非负安全整数；**chapter.order 从 0 开始**，逐值保留 derivative；六源 registry.order
从 1 开始，两者不能混用。新增 opaque ID 为产品生成 UUID，不允许路径或 URL。
既有 taskId/chapterId/evidenceId/sourceIdentity 保留其原合同文法，不能改成 UUID。
JSON canonical 使用现有 Python sort_keys/ensure_ascii=False/compact separators；
限定数字域为安全整数，精确时间以十进制字符串编码。拒重复 JSON key、NaN/Infinity。
现有 derivative 原始字节只作字节哈希，绝不重新序列化后冒充原字节。

`Binding` 精确字段：

| 字段 | 类型/权威 |
| --- | --- |
| taskId, taskRevision | 现有任务 ID 与已发布 revision |
| sourceIdentity | 完整 portal/adapter/media/playback-unit/part；新 display 首版不支持 local import |
| sourceBindingId, sourceMediaSha256 | 消费收据 ID 与当时消费视频的完整字节 SHA |
| dependencyGeneration | 已验证依赖 generation，不用当前值填旧 receipt |
| semanticGenerationId | 不可变 semantic object ID |
| evidenceCatalogSha256, derivativeSha256, providerReceiptSha256 | 原目录、原始 derivative、原 receipt 的各自算法 |
| authorityEpoch | task/source 的可见性撤销 fence |

`sourceBindingId` 及 raw SHA 只在认证产品/私有 bundle 内出现；公开验收包仅给绑定摘要。
decoderIdentitySha256 属于 representation manifest，不掺入历史语义的 Binding。
Binding 中每个值都与生产权威比较，不得通过 truthy/缺值跳过。

内部 `SourceConsumptionReceipt` 精确字段：schemaVersion、sourceBindingId、taskId、
sourceIdentity、route、acquisitionRecordId、cacheEntryGeneration、
sourceMediaSha256、byteLength、createdAtUtc、expiresAtUtc、
consentRevision、dependencyGeneration、probeIdentitySha256、streamIndex、timelineMapping。
写入时点是实际读取原始输入时；本版 route 只允许 portal_cache，不能接收 caller 自报。
local import 在新操作准入前拒绝，旧 v1 行为不变；不制造不存在的 receipt。
expiresAtUtc 永远沿用原缓存期限。
receipt 私有存储，不含 Cookie/Provider/key，物理路径由 owner 内部解析，不在 API 返回。

## 2. API 提案与正常产品流程

复用现有 session/Origin/任务权限的检查顺序，不增匿名接口。版本前缀选 `/v2/media`，
避免改旧 `/v1/media` shape。所有 JSON 继续使用当前 app 的 success/error 外层封装。
下列 shape 是 envelope 内的数据。响应 private/no-store，图片额外 nosniff。

| 路由 | 行为 |
| --- | --- |
| GET /v2/media/tasks/{taskId}/workspace | 一次 DB 读取快照返回 Workspace；不触发生成 |
| GET /v2/media/tasks/{taskId}/semantic-generations/{generationId}/derivative | 当前精确绑定的原始 V2.1 bytes；认证、no-store、SHA ETag，不套 JSON envelope |
| POST /v2/media/tasks/{taskId}/display-representations | 原子预留单次 operation 后 202；已终态相同请求 200 |
| GET /v2/media/tasks/{taskId}/display-operations/{operationId} | 精确 operation 及清理状态；无后台重试 |
| DELETE /v2/media/tasks/{taskId}/display-operations/{operationId} | 持久取消 fence；202 直到资源关闭，终态后 200 |
| GET /v2/media/tasks/{taskId}/display-generations/{generationId} | 仅当前未撤销绑定的不可变 manifest |
| GET /v2/media/tasks/{taskId}/display-generations/{generationId}/frames/{frameId} | 已提交代际的真实 PNG；ETag=PNG SHA |

POST body = `{schemaVersion:"navia-display-request/v1", idempotencyKey, expected:Binding,
expectedDisplayGenerationId:null|UUID, policyId:"chapter-display-local-v1"}`。
不得输入路径、Cookie、URL、chapter 文本、任意时间点、资源上限或授权布尔。
当前 derivative 必须是合法已发布 complete/limited；limited 可供用户查看，不能通过 B6。
不允许 rejected/no-publication 输入生成展示。

Operation = `{schemaVersion:"navia-display-operation/v1", operationId, requestSha256,
binding:Binding, policyId, state, failureCode:null|enum, displayGenerationId:null|UUID,
manifestSha256:null|SHA, cleanupState, counters:Counters}`。
requestSha256 包含整个规范 body 去掉 idempotencyKey；同 key 异 body=409。
同时 UNIQUE(taskId,semanticGenerationId,policyId) 防止换 key 绕过单次预算。
重复返回原操作，不重复解码；取消/失败的槽也不释放。换 policyId 必须新批准，不是重试开关。

Workspace = `{schemaVersion:"navia-media-workspace/v2", semanticState,
binding:Binding|null,
semanticProjection, display:{state,operationId:null|UUID,generationId:null|UUID,
manifestSha256:null|SHA}}`。semanticProjection 保留现有内容，但 chapter ID 以
derivative chapterId 为准，单独冻结其 schema，不能透传任意对象。未提交没有可见 manifest。
semanticState 枚举 before_publication|legacy_readonly|current；前两态 binding=null、
semanticProjection=null、display.state=unavailable 且其余三个引用皆 null；旧内容仍通过
v1 阅读。current 必须完整 binding/projection，不能只有半份身份。没有新 source provenance
的旧产物是 legacy_readonly，不现场生成 source receipt。display.state 为
not_requested|pending|committed|unavailable|failed|cancelled；只有 committed 有 generation/hash。
pending 必有 operationId；failed/cancelled 保留 operationId，但 generation/hash 为 null。
第一次 UI synthesize 成功后由产品客户端明确调用 POST；刷新/GET 不隐式调用。
客户端丢弃不匹配当前 Binding 的响应。已有 v1 API 保持字节/字段兼容，不映射 displayId
为 evidenceId，不用新图替换旧 citation 缩略图；Stage C 的整体 UI 重做不在本包。

**Runner 的真实接线（不是 UI 替代证明）**：`run_one_bvid.mjs` 的正常 synthesize 成功后，
用同一 companion authentication 调用 v2 workspace，要求 current 与精确 task/revision/source；
随后 GET 它指定的 semantic-generation derivative，按 ETag/Binding 重算字节 hash 并执行
V2.1 oracle。删除 B6 新模式中“遍历 grounded-comprehension 目录取第一个 JSON”的路径，
不得猜文件名或回落 latest。只 POST 一次 display request，绑定这个 immutable generation；
每 500ms GET operation，最多 125 秒（产品总 120 秒 + 5 秒传输收尾），每次检查 binding。
120 秒后无终态先 DELETE 该 operation 并等待剩余清理时间；仍未清理则 source failed，
不能宣称 clean。轮询不是重新 POST/解码；遇 runtime transport error 终止并收尾。
operation committed 且 cleanup complete 后才调用只读 capture，capture 按 generation GET
manifest/PNG 并重读验证。任何不可用、stale、失败或 timeout 均不计 sourceCompletion。
limited semantic 即使展示成功仍是 limited，不升级。supplement counters 从产品 durable
operation 收据投影，单独新增 displayOperation/decodeAttempt/pngPublished 账本类型及版本；
不记成 runtimeSynthesize/providerCall/download，不由 runner 推算次数。capture 前后重验
semantic/display binding；发布与最后 sourceCompletion 都在 capture/cleanup 已知之后。

400=精确 schema；401/403=既有认证/权限；404=无该任务/对象；409=身份/代际/幂等冲突；
410=撤销/过期对象；422=来源/时间不可用；503=解码槽忙；507=展示存储配额不足。
503/507 在 operation 被接受前返回，不预留任务槽，不排无限队列。
accepted 操作的失败通过 GET 的 state/failureCode 报告，不更改既有 semantic disposition。
生产错误枚举新增到独立 display owner，不能塞入或修改 V3510B 质量码。
候选枚举：DISPLAY_SOURCE_UNAVAILABLE、SOURCE_DRIFT、STALE_BINDING、REVOKED、
TIME_MAPPING_UNSUPPORTED、FRAME_TIME_AMBIGUOUS、WINDOW_UNCOVERED、BUDGET_EXHAUSTED、
DECODE_FAILED、CLEANUP_FAILED、RECOVERY_ABORTED、STORAGE_QUOTA_EXCEEDED（统一 DISPLAY_ 前缀）。
公共错误仅枚举和固定文案，不能记录 stderr、路径、原媒体内容或任意异常文本。

## 3. Manifest、精确时间与 seek

Manifest = `{schemaVersion:"navia-display-manifest/v1", binding:Binding,
policyId, decoderIdentitySha256, timelineMapping, chapters:[Chapter], frames:[Frame]}`。
manifestSha256 对规范 bytes；generationId 是 DB 中独立 UUID，不包含在 manifest 内，避免自哈希。
frames 按 chapter order；每章一个 frame，禁止跨章共享；chapters 按 derivative 原 order。
chapters/frames 长度均等于真实章数 2..12；不发布部分成功 manifest。

Chapter = `{chapterId,order,startMs,endMs,evidenceIds,frameId,seekTarget}`。
前五项必须逐字/逐序等于 derivative；frameId 是独立 UUID；seekTarget 为 Rational。
Frame = `{frameId,sourceEvidenceId:null|existingId,requestedTarget:Rational,
streamIndex,decodedPts,decodeOrdinal,timeBase:Rational,timelineTime:Rational,
pngSha256,pixelSha256,byteLength,widthPx,heightPx,pixelTransformId}`。
decodedPts 是有界有符号十进制 int64 字符串；decodeOrdinal 为解码输出序号；
Rational = `{numerator,denominator}`，均规范整数十进制字符串，分母正、互素、零写 0/1，
分子/分母绝对值不超过 128 bit；Python Fraction/JS BigInt 运算，禁止 float 比较。
timeBase 正；timelineTime 非负；requestedTarget=(startMs+endMs)/2000 秒。

timelineMapping = `{kind:"affine-v1",streamIndex,origin:Rational,sectionOffset:Rational,
sourceDuration:Rational,mappingReceiptSha256}`；
timelineTime = decodedPts * timeBase - origin + sectionOffset。
origin 来自该源容器到产品播放器时间线的已验证映射，不能把音视频各自首帧设零。
sectionOffset 是为形状明确保留的字段，首版固定 0/1，section 输入拒绝。无 PTS、未知 mapping、断续
时间线、非支持 edit list 拒绝，不用 fps 或请求时间推测。源时间 duration 不得改写 V2.1。

窗口成员测试：若 timelineTime=U/V 秒，则 `startMs*V <= 1000*U < endMs*V`。
seekTarget 必须与选中帧 timelineTime 完全相等，不四舍五入到 integer ms。
输出选择：从目标之前的关键帧开始，按解码顺序扫描该窗口，选择距中点最近的真实 PTS；
距离相同选较早 PTS。若无法在预算内扫描到窗结束或流结束，不能宣称“最近”，操作失败。
相同 PTS 的不同像素不能用时间唯一选择，整窗 FRAME_TIME_AMBIGUOUS；相同 PTS/像素可
按最小 ordinal 去重。丢帧/重复 PTS 不通过伪造恒定 fps 修复。末帧不能虚构持续区间。

同一个 decoder frame 对象产生 PTS 和规范 RGB24 像素，再由固定无损编码器得到 PNG。
pixelTransformId 必须封存旋转、色彩、缩放、RGB24/行顺序、PNG 编码参数；禁止内容增强。
没有 OCR/VLM/图像生成。PNG 必须 CRC/结构合规且有界完整解码，重算 RGB24 pixelSha256；
单纯 IDAT 存在不等于图片可解码。不把独立 ffprobe 记录拼到不明 PNG 上。

播放器边界：JS 仅最后一跳将 Rational 转换为秒数 double，保留原 Rational 和目标摘要；
转换后若舍入跨出章节窗口则拒绝。新的 seek adapter receipt 分别记录 targetBound、
commandAccepted、observedTimeAvailable，不能把 commandAccepted 写成 framePresented。
机器捕获验证的是 exact source/frame/target binding；本地合成视频真实播放器测试还要验证
呈现像素。门户真实逐帧落点不能从该离线测试推定，保持独立实际体验检查，不加大旧容差。

### 3.1 正向时间映射的生产权威

新增 `acquisition/timeline_provenance.py` 是唯一 mapping receipt 生产者，在**正常初次
acquisition** 内观察 downloader 已选择的完整 part 和 remux；display 服务不联网补查。
本版正向模式仅 `bilibili-full-part-presentation/v1`：完整单 part、无裁剪/拼接/变速、
选定 video stream、源容器自包含、播放器与 downloader 的 media/playback-unit/part 全匹配。
该模式的产品合同是“该完整 part 的 movie presentation timeline 对应播放器秒数”；
这是必须由 D1 显式批准并由适配器测试证明的 source adapter 语义，**不是**靠 duration
相近自动推出来的事实。未知门户/未知模式不继承它，local/section 首版一律不支持。

`MappingReceipt` exact shape：schemaVersion、policyId、acquisitionRecordId、sourceIdentity、
pageIdentitySha256、selectedRepresentationSha256、inputTrackSha256、outputVideoSha256、
streamIndex、inputTimeBase、outputTimeBase、inputOrigin、outputOrigin、sectionOffset、
movieDuration、packetCount、inputPresentationSequenceSha256、outputPresentationSequenceSha256、
samplePayloadSequenceSha256、transformClass、probeIdentitySha256、remuxIdentitySha256、
audioStreamIndex、audioTimeBase、audioOrigin、audioOutputOrigin、audioOutputSha256。
Rational/数字域沿用上文；sectionOffset 固定 0/1；transformClass=identity|affine_remux。
实际 transform 必须由合法采集路径写，不接收 API caller 自报。
最后五个 audio 字段无音轨时全为 null；存在 transcript 时必须全非 null。音频 origin
来自同一次原始输入/实际 WAV 提取观察，audioOutputSha256 绑定真实 WAV。source receipt
在实际消费时开始记录，audio/video mapping 完整后随 base publication 持久化最终版本；
不能由未来 display 请求补填未曾观察的字段。

identity 模式：取得完整下载输入的 movie timeline，由容器解析器给出 track timebase/
movie origin/duration；只接受无 edit 或单一 rate=1、可表示为常量偏移的 edit。
affine_remux 模式：正常下载中原有 pre-merge 临时文件尚在时，观察输入/输出 selected
video track 的全部有界 presentation sequence 与压缩 sample payload 序列；忽略容器字节
布局，逐 sample 证明内容和顺序保留、PTS 仅存在一个常量偏移/有理数 timebase 变换。
任一 sample 插删/重编码/变速/复杂 edit/时间断续，或输入临时文件已删就拒绝 mapping；
不能仅用 remux 命令行或首尾 duration 签“证明”。不增加原视频保存期限，正常 downloader
删除 pre-merge 文件之前完成这段结构校验；observer 不创建原始视频副本。

mapping observer 另记 acquisition 内部成本：输入总量最多 2 GiB、65536 个 video sample、
读取累计 4 GiB、10 秒墙钟、结构元数据 16 MiB，超限只使 display provenance unavailable，
不得回退为伪造 origin 或因此重试下载。source receipt 只有 mapping 校验合格才可供新
display 使用。profile/protocol/schema 的封存包含 mapper 与 remux/probe identities。
actual decoded PTS 统一使用 outputTimeBase/outputOrigin 映射；input/output 序列在同一
movie timeline 的规范摘要必须相等，hash 巧合/字段缺失不能通过。

ASR/seed 与展示必须使用同一个产品 movie timeline。正常新 acquisition 的音频提取若
重置了非零起点，`product_materializer` 必须在 catalog 生成前根据同一 mapping 转换
转写时间，而不是在已发布 derivative 上修补；不能证明 audio->movie offset 的输入对
新 display 标记 mapping unsupported。这项证据时间生产语义变更也列入 D1 合同差异，
并复验既有 transcript/章节阈值，不能声称是单纯 harness 修复。

P1 用已知容器/已知 remux 的正例与 identity、edit、AV offset、duration 相同但原点不同的
负例验证 owner；I1 再跑真实 acquisition composition（网络只给合成媒体边界）。真实门户
逐帧呈现仍不是该 receipt 已证明的事实，fresh/B7 保留原体验检查。

## 4. 来源租约、安全与确定资源限额（待测提案）

portal lease 的内部 API 是 borrow_exact(receipt, operation)、validate、release、revoke，
没有 URL/producer callback。由只读 fd 解码同一 regular file；拒 symlink/reparse、wrong
generation/digest/size。先/后均校验相同 fd 与元数据/摘要。新缓存写入是新 generation 原子
替换，不原地改旧文件。正常同用户工具替换受 fence 检测；不声称抵御恶意同用户任意写入。

lease 不 copy/hardlink、不更新 TTL/accessedAt、不从配额/LRU 删除中豁免。生命周期：
requested -> validating -> borrowed -> releasing -> released，撤销走 closing -> closed；
清理不完整独立持久记录。使用 deadline watchdog，expiry 到期立即阻止新发布并停 decoder。
lease 到期取 min(原 expiry, operationDeadline)；剩余不足清理预留则不借用。

| 资源 | chapter-display-local-v1 提案硬上限 | 计量所有者 |
| --- | --- | --- |
| 并发 | 同一产品 tool root 跨 Runtime 最多 1 个 decoder；每 semantic generation/policy 1 次操作 | 跨进程 worker owner + task store |
| 章/输出 | 最多 12，每章 1 PNG；本代际不用旧请求时间标签补证 | planner |
| 原视频/额外副本 | 读取源最多 2 GiB；新增原始字节副本 0 | lease（2 GiB 是新展示限制，不是门户原限制） |
| 总时间 | 120 秒含 probe/验证/解码/清理；最后 5 秒仅清理 | monotonic watchdog |
| 单项时间 | probe 最多 10 秒；每章 decode 最多 30 秒且受总 deadline 约束 | worker |
| 解码工作 | 每章 4096 帧、累计 32768 帧，含 preroll/丢弃/失败；累计读取 8 GiB | worker 输入/输出边界 |
| 内存 | worker 1 GiB；最大输入 7680x4320；不支持受控隔离则拒绝启动 | OS worker owner |
| 输出 | 最长边 1280；单 PNG 8 MiB；staging 总 96 MiB；元数据/诊断 16 MiB | writer |
| 新云/输入动作 | Provider/OCR/VLM/download/credential/upload 全为 0 | 无此依赖的展示服务 + 负例探针 |

提案与现有 seed 8、VLM 8、comprehension 8 分别计数；不能称“仍只有 8 帧”。
seed PNG 可留 8，加展示最多 12，本阶段总展示相关图可能 20。新增持久配额由下节明确的
generation storage owner 负责，满额失败而非驱逐正在读取的 artifact。时间/帧数/读取次数在发送/解码前预留，
取消/崩溃/重复请求不退额度；重启只清理不继续。cleanup-only 重试不解码、不重开 source。
Counters 精确字段：sourceBorrowAttempts、decodeAttempts、decodedFrames、inputBytesRead、
pngCount、pngBytes、elapsedMs、providerCalls、ocrCalls、vlmCalls、downloads、uploads。
preflight 环境/库检查不访问视频；不把“无 Provider”写成“无本地进程”。

Linux/WSL Runtime 为首个支持平台。P1 必须证明 worker 内存/CPU/FD/进程组/父进程死亡
隔离、真实有界读取和实时取消。仅轮询 RSS 或进程名查杀不合格；无可用强制限制时
DISPLAY_DECODE_FAILED，不以 best effort 通过。PyAV 作为候选现有生态解码库，须显式
锁定 wheel/依赖和本地 FFmpeg 库身份；技术证明失败回合同门，不现场换算法。
读取入口是 lease 提供的有界 seekable file object，不是任意路径/URL；累计 read/seek
必须可审计，hash 的读取也计入总 I/O。首版仅支持经 probe 确认的 MP4/MOV 与
Matroska/WebM 完整自包含视频；含外部 track/data reference、playlist、网络协议或其他
容器一律拒绝。worker 不继承 Cookie/Provider/env secrets，关闭无关 FD；禁止网络以及
源句柄以外的媒体打开，须在 P1 用恶意外部引用 fixture 和进程/网络探针证明，不能只
声称“代码没调用下载函数”。缺乏可执行的隔离能力就是技术阻塞，不放宽零外联约束。

## 5. 原子发布、撤销与故障恢复

### 5.1 持久容量与回收（新政策，待 D1 批准）

新增 `display_representation/storage.py` 是 generation 存储会计 owner，task_store 持久
reservations/引用；不能复用只统计临时 sandbox 的 TaskArtifactSandbox 配额冒充持久配额。
同产品 tool root 的各 Runtime 共用跨进程容量账本：新 generation 存储总量 1 GiB、
单 task 256 MiB；包含 semantic D/C 副本、display PNG/manifest、staging、orphan 和尚未
完成删除的 retired object，不因失去 head 引用就减账。source cache 仍用原独立配额；
B6 私有 bundle 的导出副本仍由既有 retention ledger 独立限额/期限管理，不假装没复制。

每个新 semantic generation 预留 D/C/元数据合计最多 16 MiB；每次 display 预留 PNG
96 MiB + manifest/诊断 16 MiB。占用按实际物理文件计，重复引用不重复减账；不做跨 source
去重。预留加实占不得越任何一级上限，失败在新操作接受/替换 head 前返回 507，原 head
仍有效。旧 v1 已有文件迁入新 authority 时须同样计量，不把旧目录排除到不可见账外。

仅保留当前 semantic head 与其 display head。旧 head 被替换时立即 retired，不提供 live
API 历史读取；已打开的认证 reader lease 最长 30 秒（到期停止发送并关闭），关闭后清理
旧对象并验证 absence。不能为了“immutable”无限保存旧代际；immutable 指不修改，不指
永不删除。每次 admission 及 Runtime 启动先回收无 reader 的 retired/orphan 文件；回收
失败保留容量占用、审计失败，不承认容量已释放。删除任务同样先撤 visibility/停止读者。
合法私有历史 review bundle 独立于 live head，不回填产品 generation；其保留按原台账。

### 5.2 提交与撤销

task store 新表的逻辑约束：semantic_objects 与 display_objects 不可变；task_heads
存 semantic/display 引用和 authorityEpoch；display_operations 存 binding、request hash、
唯一槽、state、预算、failure、cleanup；media_read_leases 存 owner epoch/期限/撤销状态。
实际表 migration 可选字段布局，但以上唯一性/CAS/持久性不能由内存替代。

semantic publication：验证 D 和 C -> 写同一文件系统临时对象 -> fsync -> 安装不可变
对象 -> `BEGIN IMMEDIATE` 重验当前 task/revision/catalog/source/epoch -> 提交 semantic head
及事件/idempotency 响应。当前可变文件 writer 必须退为兼容 reader，不能双写双权威。
原 V2.1 文件 bytes、原 quality/receipt/citations 不改；兼容 API 读 head 所指对象。
更新 semantic head 的同一个事务将 display head 置空；旧 display 对象只是历史不可变
对象，不能在新 semantic workspace 内引用。首次 display 请求的 expectedDisplayGenerationId
为 null；以后对同 semantic/policy 的请求重放唯一操作槽，而非新建更新循环。

display operation：reserved -> decoding -> staged -> cleaning -> committed。
其他路径 aborting -> failed|cancelled|stale；cleanupState=pending|complete|incomplete。
只有 cleanup complete 可 committed。曾发生 cleanup failure 永远保留 failure事实，不因后续
清理成功转正。之前已提交 semantic/display 不被失败操作覆盖。

安装 PNG/manifest 并 fsync 之后，先关闭 decoder/source fd，再进入一个 publication fence：
重验 task/revision/semantic head、source receipt、原 expiry、dependency generation、
consent/authority epoch、cancel flag、expected display head；一个 DB 事务同时提交
display head、operation result、event。manifest/frame 的引用永不指向 staging。
source lease 释放后保留不可变 revocation ticket 至 CAS，ticket 不保留 FD 或阻止删除。
cache mutation/revocation 与 dependency replacement 必须参加同一 fence 协议，不能先检查
一次再无锁 commit。锁顺序固定：task/source publication fence -> cache metadata -> DB；
磁盘解码/大文件 hash 不持锁；revoke 先短事务置位再等待子进程退出，避免反向死锁。
这些 DB 指操作所属 Runtime 的同一个 task-store SQLite 事务域；工具根可能被多个 Runtime
共用，cache/dependency 写入还必须由对应 owner 提供跨进程锁及 generation journal。
不得用单进程 asyncio.Lock 声称约束其他 Runtime。decoder 运行期间依赖替换可以撤销它，
不能为其长时间阻塞安装；只有最后短 CAS 持 publication fence，跨进程替换先记撤销。
所有合法写入 owner 都须纳入，绕过 owner 的恶意磁盘改写属于明确排除的威胁模型。

| 事件 | 规定结果 |
| --- | --- |
| 同 revision 新 derivative | 新 semantic head；旧 display 变 stale，不从“latest”拼图 |
| cancel 与 commit 竞争 | DB fence 先者胜；commit 先则返回 committed，不伪称回滚；取消先则无新 head |
| task/revision/source/consent 替换或撤销 | 递增 authority epoch，撤 visibility、取消活跃 worker；禁止旧 lease 发布 |
| cache clear/expiry/LRU | 在删 raw bytes 前 revoke 所有借用者，kill/reap/close 后删除；不因 reader 延期 |
| raw cache 已正常失效但展示早已提交 | 不自动延长 raw；保留合法派生图依既有产物保留策略，清源不等于删所有派生产物 |
| 用户明确删除任务/该任务产物 | 先 tombstone visibility，再停 reader/worker，删 owned artifacts，验证 absence 才应答完成 |
| Runtime crash | 下次 admission 前恢复撤销并清理旧 owner worker/staging；未提交操作 RECOVERY_ABORTED；不自动重新解码 |
| object 安装后 DB commit 前崩溃 | 无 head 可见，恢复回收 orphan；不能扫描 orphan 推断成功 |
| DB commit 后响应丢失 | 相同请求读取 durable result；被撤销则 410，不复活 |
| kill/close/delete 失败 | cleanup incomplete，稳定错误、审计保留、当前操作非正；重启继续 cleanup-only |

现有 terminal task cancel 可能直接返回；本操作有独立取消 owner，不能复用那个早退当作
取消成功。现有 V4 durableForget 尚未实现，不新增或声称 V4 Forget；这里只覆盖当前任务
删除/缓存删除/授权撤销与新操作自己的生命周期。关机时不能承诺实时删除，重启先恢复清理。

读取：workspace 在一个 DB snapshot 捕获精确引用；PNG GET 先校验 generation ownership
和当前 epoch，再持只读读者 lease。允许完整旧 snapshot 或明确 stale，不允许混代际；
删除先撤销 visibility 并等待读者关闭才确认。历史私有 review bundle 另按保留台账读取，
不能通过 live API 回落读旧 candidate。

## 6. B6 后继版本与迁移

新增 review-bundle/vNext、seek-map/vNext、capture-receipt/vNext、review-binding/vNext，
实现前必须写出实际唯一版本号、exact JSON Schema 和规范 encoder，由 Codex 冻结。
semantic catalog 全量 hash 仍等于 derivative 原 binding；display manifest 独立 hash，
每章 frame 与 PNG 在 display authority 下闭合，不混进 catalog。
captured seek row 的 chapter/evidenceIds 保持 derivative 原值，只把截图引用放新 frameId。
captured PNG 字节须来自认证 generation route，禁止 harness 按私有 raw 路径解码。

reviewBinding = domain-separated canonical hash of exact task/source/revision、derivative SHA、
receipt SHA、catalog SHA、display manifest SHA、capture manifest SHA、协议版本/hash。
新 scheme 独立 domain，不覆盖现行 binding 函数。公开收据不带全文/PNG/路径/source raw
hash，仅精确 counts/closure/digests；公开 publisher 重新推导所有值，负候选仍可诚实发布。
不得在旧 v1 validator 上添加容错来接收新形状，必须显式版本派发且未知版本 fail closed。

历史任务允许只读显示旧 artifact；可注册已严格验证的 D/C 原始字节，但没有消费 receipt
就不能补造 source binding 或补图。B6 fresh candidate 不使用迁移后的历史产物。
规范 rubric/prompt 后继文本必须标明“展示截图不是新增引用”；内容不相关/错源仍为原
严重错误，四轴阈值和 sentinel 完全不变。此次文档不宣布新协议已冻结。
