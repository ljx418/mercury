# P1/P2 集中实施审查：静态阶段纠正表

2026-11-08。结论：NEEDS CORRECTION，非实施验收通过。
这是现有 SR1-SR8 的一次集中实施审查，不增加宏观门、不重开旧75义务、
不修改已冻结政策或当前63路径范围。先同批纠正，再运行可靠的完整门。

## 1. 审查输入和独立性

当前63路径输入摘要：
`791a570510b1f086b620945884e7d8eb978bff62acb75ac49f680f808dd73552`。
两位非贡献者均报告所有63路径在读取前后与输入匹配，03包和政策manifest
一致，无漂移。输入为哈希清单，不是复制工作树，不声称重建历史源码字节。

- Lovelace：Runtime，submission `01a1bbab-a36f-7282-b308-f5000e52d0c8`。
- McClintock：前端F4和harness声明，submission `01a1bbab-a646-7580-b2f6-2407de5a8d7a`。
- 均未编辑、测试、导入app、启动浏览器/公网或读取私有媒体/原始日志。
- 共4组Blocking、10组Major，是当前源码的后果性缺陷，不由缺少全量日志
  推断，也不把开发中的未完成回执重复列成额外源代码缺陷。
- Codex抽查下载顺序、release空实现、字幕平移等实际代码与报告一致。

行号为此输入版本定位，后续纠正移动行号后按symbol跟踪，不据行号机械判绿。

### 当前状态：定向通过，R组集中补证（2026-11-09）

当前委托小集attempt-01为13 passed/6 failed/85 deselected，105.33秒，
原/wrapper退出1（CLI的tail管道显示0不作为原结果）。收据SHA
`d07a4d64e0c12f62ad8b67be2b5a7de057bb7c5e77f89c1c9d7dd803ee37d883`，
日志SHA`3427c98776482174a4889e2b3988cf27942ee14b37ee9df3e2de5c061bb8136e`。
原63源与prelaunch/receipt前后相符；附加lineage文件由命令身份记录独立
核对相同；无工具漂移，日志hash匹配，wrapper/准备PID消失且子组清空。
真实250ms lineage和subtitle不平移通过。剩余集中在ObservingProvider
transcribe仍有未定义task_root及零offset相同内容的无效hash不等预期。
实际相同catalog可有相同hash，要求仍是全部锚正确且精确绑定实际generation。
R1还须补到真实commit委托前的释放观察，不能只依赖下载前/最终后状态。
仍只在已审四测试范围内纠正；委托累计1/3已消耗，不重置，不运行完整门。

最新补证已交接：仅原三测试变化，63聚合
`1bf229eb620a9036fc3f55cfbe4310acfcadeefe6196eb72a50b1d45468aca15`，
输入SHA`46a146f63fa6138bd5c7ef2d7693d0dc405813683d054e088f77da0ba602b38a`。
14条新增case的小集实际7 passed/7 failed、127.26秒、原/wrapper退出1；
收据SHA`bdabf2dae023db6a41358f6904e9448fb5079bb24fe368a6a3f3daa09a1525a7`，
日志SHA`a8afa95313bd1993867ff9b885bdb1b5555029b2b4b7096fccc5bb3266601aaf`。
无signal/timeout/source/helper漂移，日志摘要匹配，自有组及准备子组清空。
此前39/39属于补证前源码，不能改写为本轮已绿。

实际失败集中在：3.12 RLock无locked()导致观察器提前异常；transcribe
还使用未定义task_root且根应为proof stager；strict downloader factory未
绑定owned准备的yt-dlp路径；R8的DASH实际offset为0而注释声称非零。
R5 Event/join须finally，R1须真实commit前释放观察，R3/R6须真实消费/hook
阶段观察，R7须明确预算原因，R8须全部时间锚及canonical hash绑定。
这些是同批接线/证据纠正，不是已确认生产缺陷。Lovelace合并复核
`01a1bc5e-077d-7001-b899-fc3c4ba54d2b`及补充`01a1bc60-3630-7f90-b5c6-ae531fe9453f`。

另独立实际复现旧audio_lineage单case：1 failed/55 deselected、7.23秒、
原退出1。Lovelace`01a1bc63-0a27-79b3-8802-e50ab4eb46c7`裁定旧fixture
遗漏实际ASR route，应修输入而不放松生产guard。真实250ms lineage可与
当前实际获取catalog组合证明R8，不强求每条DASH输入非零。
精确单文件支持及有界自验证提案见
`gc-b6b-p1p2-evidence-completion-addendum.md`；机器激活前不得据提案扩大权限。
原scope、完整门、独立收口、历史失败及原75已验范围均保持。

两文件续修已交接并核对：其余61路径、生产/前端/helper字节未变；当前
63路径聚合`b7bf054f18793983508ea18e9856ade06ae29d608cd0f5fa5b27ffdfd8ca65b6`，
输入清单SHA`546adf8171c492622d8943ba75959cbfc3760e34dd3a609e5c282683c516a0aa`。
Lovelace独立语义裁定submission`01a1bc45-6856-7a91-923d-d3fe5b0d657e`
确认下述terminal断言顺序保留冻结目标，不需要修改生产resolve。
两失败case的独立debug已完成：2 passed/19 deselected，19.98秒，原退出0；
它不是三文件完整定向门或整批验收。随后完整三文件定向已完成：39 passed，
148.90秒，原退出0、wrapper退出0、无signal/timeout/source/helper漂移，
日志摘要核验一致。收据SHA
`59a046f191d96caa31ffc8e569d88d5cedbb5c3688c50ec9e933cd15cf1da48f`，
日志SHA`4b8d47ee86247aa5d2c8f091b9c464fac3329b44eb9ffcf703a90513c1b492c0`。
前端65/65因字节未变继续有效，不重跑刷新数字。该39例为定向通过，
不是完整Runtime/前端/Stage B门，也不能覆盖尚缺的R组安全行为证明。

最终静态证据映射（Lovelace submission
`01a1bc49-d0c7-77c1-9eeb-028b13384ddd`，31个Runtime输入读前后与当前清单
一致）未发现新的具体源码Blocking/Major，但指出现有R1-R9证明缺口：
真实临时凭据释放顺序；source cancel/generation与commit有序屏障；实际
downloader WAV删除及provider close失败；真实commit后expiry/revoke停止；
proof先占用的反向reservation；推理中输入漂移/取消；共享预算与lane释放；
非零ASR offset和最终catalog锚点；真实持久handoff跨Runtime epoch拒绝复活。
这些是原组的证据不足，不新建宏观门，不把未测路径报告为已发现源码bug。
合并成一次现有owner夹具补证，优先局部确定性边界，不为每种变体重跑完整
app组合；完成后再稳定一次并串行完整门。原前端取消到Runtime next-resolve
接口组合仍被认可，不额外强求单一跨进程用例。

新63文件与贡献者清单完全匹配：聚合
`85375d9a8c93f488ec8b31ec86f6a0aba54e1f5a2c5ceef236f361cbdc13257e`，
私有输入清单SHA`dbc6f36050a87a5b92ec4dd6c1421c819e4b03d67fd5db5a7b4fbc1c13089e07`。
本轮三文件39例为37 passed/2 failed、原exit1、152.25秒；typecheck原exit0，
前端四文件65/65、原exit0、12.84秒。测试期间无source/helper漂移，组关闭，
日志摘要匹配；完整门未跑。Runtime收据SHA
`93d063300af796199a85d3448fb63c94e4c662fd5c6ef6660fe9d7de7bf75d05`；
前端65例收据SHA`6d9af930e87a250de1d6436812e0cff71de4e87df14791f1b107de27eeea7c6f`。

以下保留已完成的两测试接线修正依据，不是当前续修指令。当前编辑权限
见control的currentEvidenceCompletionDispatch与完整提示词前段。
当时只允许续修`tests/binding_acquisition_fixture.py`和
`tests/test_v3_b6b_subtitle_source_proof.py`（均在services/local-runtime下），
本轮不改生产代码/前端/操作器/政策或原断言目标：

1. SR9 ASR的真实route、handoff及consumption已通过相应断言，但
   transcribeCount观测为0。fixture在app导入后替换funasr/asr_package类符号，
   app.create_sensevoice_provider仍使用先前已导入的app类引用，观察未接上。
   在实际ML factory委托处安装并恢复观察，不改真实service/输入owner；
   仍要求一次真实转写，并在该调用点观察实际handoff已存在，不能预填1/true。
2. next-resolve测试的sourceIdentity写unit=1，请求playback_unit_id却为
   41828944992，真实请求校验正确拒绝。构造同一合法身份，不改validator。
   另外该测试最后在新active task创建后要求旧proposal再resolve必须抛TERMINAL，
   超出了原SR7必需的“取消旧created后新ID可创建”。现有resolve先返回同源
   active的authoritativeTaskId，是attach而非复活旧ID。将既有terminal-ID
   拒绝断言放在取消后、创建新active之前，再证明新ID确实created；不删除
   两条核心断言，也不为这一测试另改生产resolve语义/错误顺序。

本轮指定源码delta独立静态复核无剩余具体Blocking/Major（非整批验收）：
Lovelace submission`01a1bc37-d453-7713-b8a9-93e23a2be6f1`、Planck
`01a1bc37-d47e-7c23-8867-5f27e8074349`；均只读并核对当前清单前后稳定。
两者接受frontend取消与Runtime下一次resolve的真实接口组合证明，不强加
额外单一跨进程用例。原R组证据义务仍需最终按既有回执复算，不因静态
闭合自动判绿。仅两测试文件变化时，不重复已有效的65条前端定向检查。

### 前次集中反馈：已执行，原失败记录保留（2026-11-09）

本节是当时的集中反馈，现已执行；不重新激活下列生产改动。输入为当时63文件清单摘要
`2c0ad4d93c16ad9326f631187f617c02be94e8b44eced9cb7c4c6221a72d6e49`。
Codex使用已独立通过的私有操作器串行执行：Runtime三文件36例，原exit1，
33 passed/3 failed，125.54秒；前端typecheck原exit0；前端四个定向文件
59例，原exit1，58 passed/1 failed，13.71秒。源码/操作器未漂移，组关闭，
日志摘要核验一致。完整Runtime/前端/Stage B未跑，不能把本节称完整门绿。

Runtime原收据SHA
`ad4d2d241ca7feda67029ca9998951794ab16e86c74578e09abebc4cc283eb8e`，
日志SHA`4ab445dfe9d5d092df5f387e740c277d3ff60c646e4d7fede6a76482f6c86265`。
前端失败为`never publishes the task of a prior page`：期望denied，得到acquired。
以下一次纠正，不新建发现组/宏观门，不重开旧75，不改政策或冻结门槛：

1. **R2有效交接用例**：测试创建CredentialAccessOwner时未注入epoch回调，
   默认0，与store已reserve后的epoch不同；实际app已正确注入。用同一store
   的source_authority_epoch，显式断言context epoch，不删除状态/epoch栅栏。
2. **R1/R9拒绝路径**：acquire_video在context尚未选成时，finally引用未赋值
   context_access，覆盖原expiry/revoke错误并跳过pending清理。初始化并按
   实际已取得的context释放；即使释放失败也应执行pending收尾，不重新选凭据。
3. **R7异常收尾**：正常close已在lane内，但异常分支先release lane，随后
   外层finally才close provider。异常的实际provider关闭也必须位于lane内，
   保留单一预算/取消/失败码与清理失败终态，不用新并发绕过旧资源上限。
4. **SR9观察完整性**：两条反例缺reuseWithoutHandoff/expiryBeforeCommit。
   当前fixture仅推进lease时钟，之后channel仍用真实时钟创建另一个envelope，
   是确定的提前refusal机制，但未保留原child结果，不能断言本轮根因已观测。
   channel/lease使用同一受控且不倒退的时钟并恢复；保持独立合法身份，不续旧
   lease。父层核对child原退出，私下留安全结构化观察/必要日志，取字段前先
   断言对应阶段已完成。禁止用默认键/预填成功掩盖提前退出。
5. **R1/R9证明范围**：本轮SR9正控确实通过，但启用字幕且先做visual辅助
   proof后才expiry，只证明完整字幕辅助证明后的新实例cache复用。仍需原定
   primary-ASR获取/真实消费、inference前handoff、expiry后首次visual的新实例
   零凭据/下载/额外ASR证明。保留已有效字幕正控，不能改注释冒充ASR路线。
6. **F3/F4陈旧页面**：settle先清attempt，result随后tabEpoch=null；UI允许null
   通过，仍可回填旧task/lease。跨settle保留原epoch并在真实StageA→UI路径
   抑制陈旧发布，同时不撤销已经注册/消费的原task权威。不能只改旧测试期望。
7. **F4调用方失败**：guard已记录cancellationFailures，但生产Background
   不读取，revoke helper仍fire-and-forget cancelAll。必须有等待/消费失败的
   真实调用路径并证明取消失败可观察、binding保留，不能只测试accessor。
8. **F2/F5既定证明**：release false已静态纠正；补创建注册失败后的真实
   下一次resolve。F5不能用transcript terminal标签冒充全部processing/cleanup；
   核对现有cleanupStatus/当前authority等事实，证明不足时保留binding并拒绝
   complete，不发明公共字段/端点或只注入verifyTerminalEvidence=true。

Runtime非贡献者Lovelace submissions
`01a1bc17-88c4-73e2-b746-5493d4cf3969`、
`01a1bc19-b8f1-7432-9deb-c30a7ee4cb4b`：16输入匹配当前manifest，聚合
`532e997f9cbcec0e8a308990e2e73760a4e16d545a5db5f59ebf77f04a2c7799`。
前端非贡献者Planck submissions`01a1bc17-88f1-7991-813b-648b5df5980a`及
`01a1bc1b-fa8b-7e23-8be4-724a9512e9e1`：63文件前后hash/size均匹配。
两者只读无测试/修改/网络；报告与真实验证相互补充，不推导未执行项PASS。

操作分工保持：原ClaudeCode仅修63允许产品/测试源码并提交稳定交接，Codex
保有仓库外私有helper及验证操作。writer期间不并发验证；不编辑已冻结03/04/
政策，不消费新child或触及任何真实Cookie/视频/Provider/浏览器。修正后先
按原预算定向验证，再决定稳定完整门；保留本节全部失败，不删除或回填历史。

### 纠正后前端有界复核（2026-11-09，本地时间）

Planck submission `01a1bbed-e0e0-7100-b4fc-b6566646b2e1`，只读，无测试/
编辑/app导入/网络。35项输入前后一致，聚合摘要
`9dc483b797d652be686f5fca0c6964dcfe9ab08c8f94761547286e2bf1ee6233`。
这是有界读取稳定，不是全局原子seal。F1数据声明已静态纠正，F2-F5未闭合。

- F3/F4：StageA在无关tab activation后保留created任务权威是正确改进，
  但仍将旧acquisition返回给无epoch检查的`applyStageAResult`，新页面会
  回填旧任务/lease。需要同时保留处理与抑制陈旧UI发布，不能只证明client。
- F2/F4：`releaseUnusedLease`实际返回false时`#cleanupCreatedTask`未处理，
  只catch异常；释放失败被静默视为成功。创建失败后的实际下一次resolve
  仍需证明，不能只用取消callback计数。
- F4：guard的cancelOnce保留binding但catch不传出失败；cancelAll立即返回
  id列表，不代表撤销已完成。按既有可观察失败要求纠正，不新增公共DTO。
- F3实际Background handlers的组合证明、F5现有transcript终态是否足以
  证明processing/cleanup完成，仍缺决定性实证；测试注入true不是该证明。

Codex已抽查StageA、sidepanel、client和guard，确认前三条源码路径存在。
以上为原F组的残余闭环，不新增发现组、不重开旧75。贡献者草稿中的PASS
只是自验证声明，30条Runtime聚焦绿及24条前端聚焦绿不替代本独立结论。

## 2. Runtime：R1-R9

### 纠正后Runtime有界复核（2026-11-09，本地时间）

Lovelace submission `01a1bbed-b9fb-7571-8bc8-39be50340ed2`，只读，无测试/
app导入/编辑/网络。18项中17项产品/测试/case输入前后稳定；本审查文档
因Codex追加前端结论改变，审查人重读细化后稳定，不能称全部输入无漂移。
前聚合`12dedaf5baab1c05f1564456ec2e374e95dad1f2b431e887e7394442bf16e12c`，
后聚合`3b16ddad7e22c558ebcd561f5b67ede1afe5e6562597530ee0f47f707d0f07af`。

四个现有组中的具体阻塞，集中处理，不新建发现组：

1. R6/R9 Blocking：app将request_stop注册为cancel hook，但coordinator
   正常complete同样调用这些hooks，成功清理会误锁存stop；visual cancel
   却在通知native stop之前等任务锁。区分正常清理与取消/撤销的语义，同时
   在需要等待的取消路径先发真正停止信号。不能通过不注册取消来绕过。
2. R1/R2 Blocking：下载选择context_access，释放/commit仍传lazy callable，
   commit会再次选择。persistent generation A到B期间可能以B提交A输入。
   下载、释放、有效性guard和handoff必须固定同一实际context，不重新选择。
3. R2 Blocking：store事务只核task及consent revision，仍缺当前source状态/
   authority epoch比较。首个handoff行创建前已取消时，没有stopped旧行
   并不能证明允许新commit；同事务真实生命周期栅栏仍需成立。
4. R7 Major：remaining在校验/provider创建/load前计算，随后原值用于推理；
   load耗时未扣，close后无deadline拒绝，下载还将不足1秒向上取整。
   一条单调预算覆盖全部操作，耗尽就拒绝，不能延长执行窗口。

已有静态改进保留：primary inference前handoff、双向reservation、WAV删除
错误传播、取消/输入校验、字幕时间路由、实际cache导入均不要求重写。
但R3的FailingStager缺真实校验方法导致推理前即失败，尚未证明消费后删除
失败；R4手工mark_consumed不证明真实commit/expiry/revoke；R5缺反向并发
顺序；R6预置Event不证明推理中/close时取消；R8首章时间不证明最终catalog。

R1/R9既定决定性正控仍未完成：当前测试用任意cache字节、直接owner.commit
后查load/cache，没有真实primary获取/消费，也未进visual downloader。
须用原允许的真实合成full-video/WAV与实际primary路径，提前handoff后推进
受控时钟跨expiry，新visual实例经cache复用；resolve/download/额外ASR
一旦调用即失败，cache身份/期限不变，配缺handoff和commit前expiry拒绝例。
这不是增加外部运行或等待真实分钟。30条聚焦绿不能代替该链路。

Codex已抽查app注册、coordinator.complete、downloader选context/commit和
store事务，确认前三条当前路径；R1-R9仍未独立关闭，完整门保持待执行。

| 项/严重度 | 当前源码事实与后果 | 现有义务与纠正目标 |
| --- | --- | --- |
| R1 Blocking | yt_dlp.acquire_video约247行在resolve后先_prove_source/消费再_commit_handoff，credentials只在finally清；CredentialAccessOwner.release约248行是空操作；下载没有到期取消hook | SR3：凭据依赖获取结束、cookiefile/临时copy释放、已验证full-video在有效授权下交接，必须先于本地推理。下载中到期要停，不能先识别完再拒绝交接 |
| R2 Blocking | ProcessingHandoffOwner.commit约319行只guard短lease，persistent直接写；MediaTaskStore.record_processing_handoff约1001行不比较当前source/consent/acquisition/epoch，upsert可覆盖stopped | SR3/SR5：按原锁顺序串行比较实际持久generation及当前来源权威，commit与撤销/替换只有一个赢家，停止状态不可复活 |
| R3 Blocking | yt_dlp._delete_owned_audio约401行吞删除错误；prove_consumption约365行把provider/staging清理失败返回refusal字典，调用者忽略后继续 | SR4：清理失败必须上升为任务终态失败，不只是少一个binding；输入WAV、staging和provider的实际清理都在发布消费前成立 |
| R4 Major | CredentialLeaseStore.revoke约682行active分支不调用handoff stop，只有expired分支；callback注册在commit_guard退出后；persistent更改未发stop | SR5：active/expired原token撤销都影响实际消费的任务；commit/注册和revoke无空窗；持久disable/delete/replace通知已绑定任务，不广播unused lease |
| R5 Major | prove_consumption约291行查primary再reserve，但create约104行不查proof reservation；辅助stage失败后仍无条件cleanup，可能删primary输入 | SR4：两个入口互斥地先拿同一task所有权再stage，只有本次真正拥有的目录才可清理；primary-before-proof和proof-before-primary两序都证明 |
| R6 Major | 辅助路径约319行未像主路径一样在推理前后复验注入stager实际字节；约382行发布前不再查取消；Runtime源取消/替换未接此Event | SR4/SR5：前后实际输入校验和最后取消屏障；推理中改字节、close时取消、实际materializer/源撤销都不得发布消费资格 |
| R7 Major | lane等待用整个remaining一次阻塞，不及时看取消；remaining在load前算后给推理；max(1.0)允许过期后开工；close前释放lane；mapping finalization拖到推理之后 | SR4：等待/load/推理/关闭共享一个单调预算，等待可取消，不归零重开；实际物理观察按既定时机固定，lane所有权覆盖完整操作 |
| R8 Major | ProductMaterializer._translated_segments约525行仍无route区分，有非零audio origin就平移 | SR2：字幕已有movie time不得再加WAV偏移；主ASR的WAV-local时间只加实际origin一次，并在不可变catalog发布前证明 |
| R9 Major | acquire_video在cache/proof检查前读凭据；_prove_source见无provenance就提取/ASR，不要求fresh pending observations；already_proved只查mapping | SR6：同acquisition完整proof+真实consumption+handoff复用不再读凭据/下载/ASR；partial或foreign warm cache不可重新观察/改挂/补历史/续寿命 |

### R1/R9 的主ASR到期与实例复用细化（仍为原组）

Lovelace只读当前app/coordinator/downloader/materializer四个文件确认：
coordinator约613行仍解析裸credentials交给acquire_audio；downloader约82行
获取full video、提取、finalize/记录，但无早期handoff；app约1769行直接从
audio_reference启动primary ASR，无中间handoff。materializer约302行仍在
调用downloader之前选凭据，因此过期的显式短lease会先失败，缓存复用分支
根本到不了；该分支还依赖visual downloader实例的_local_inputs和handoff，
初始primary acquisition不提供它们。

同一修正目标必须覆盖主ASR，不只即时完成的字幕样例：

1. 初始full-video获取在授权仍有效时先完成真实凭据释放和verified-input
   handoff，再做后续local inference；不在ASR结束后补造授权。
2. 真实完整proof/consumption/handoff/cache的判定先于任何凭据select/resolve；
   通过实际cache owner和task/source绑定复用，不依赖某个visual实例以前见过
   同一artifact。新factory实例/合法复用不等于新的获取或推理。
3. 没有早期handoff或commit前已到期必须拒绝，不事后回填、续lease、再下载
   或额外跑ASR。持久会话可能不触发短lease症状，不能据此推断历史候选原因。

决定性用例：真实primary获取和消费，消费后visual前推进可控时钟跨过lease
自然到期；证明early handoff已经存在，visual不resolve凭据/不出站/不额外
ASR，且原cache身份/寿命不变。与缺早期handoff、commit前到期拒绝成对。
这不是等待真实一分钟或新增大媒体压力用例，也不改公共DTO/八次上限。

确认submission `01a1bbd0-4612-7773-9c92-d1041c1d13fc`。四文件前后摘要
`fccba6c1865031d2b214801e9978fc1453c7ee2b728dd1a7557e46acd162eed2`一致；
app/downloader/materializer已因本批合法纠正而不同于旧63输入，coordinator
当时仍相同。因此只声明该四文件的检查稳定，不冒称旧63当前仍全局一致。

## 3. 前端和快照：F1-F5

| 项/严重度 | 当前源码事实与后果 | 现有义务与纠正目标 |
| --- | --- | --- |
| F1 Blocking | execution_closure约133行只声明9个policy payload，没有loader必需的PAYLOAD_MANIFEST本身；测试也只核对清单所列文件 | SR8：补manifest的数据声明并测完整loader输入集；保持算法不变。审查人移除新增声明块即可重现冻结前摘要，未发现算法弱化 |
| F2 Major | sidepanel.main约177行在context/resolve后再次选择tab；Guard约45行丢playback-unit身份，约106行重注册覆盖 | SR7：携带原始tab与实际完整page context，在创建前后验证同一绑定；相同绑定幂等，冲突注册拒绝；不要添加公共DTO字段 |
| F3 Major | background约606行remove不推进epoch，close可穿过异步Runtime校验后注册；Guard约140行任意loading即cancel，误杀同源reload | SR7：close/update异步窗口有epoch屏障；只取消语义source/part改变，不以loading标签替代来源比较 |
| F4 Major | background约330行调用acquisition DELETE而非task-projection取消；permission/policy仅revokeAll lease，configured任务未取消；Guard约149行先删binding再cancel并吞失败 | SR7：实际生产Background接指定取消owner，撤销影响注册的准确任务；取消成功前保留可观察的pending/failure，不吞失败或误伤attached/unrelated |
| F5 Major | background约332行把acquisition succeeded/terminal当processing及cleanup完成 | SR7：调用方complete标签和acquisition结束都不够。只有现有权威能证明处理/清理终态才注销；无法证明时保持绑定并诚实拒绝，不能伪造字段/新公共端点绕过 |

前端20例目前主要替换依赖，未覆盖实际Background handlers的这些接线。
revision2采用与新确认匹配已出现，未发现自动升级旧grant；这部分保留，不重写。

### F2/F4 的创建失败收尾细化（同组，不新增门或发现组）

McClintock复核同一输入中的三个实际owner后确认：client在resolve(created)
后注册失败/抛错没有取消新任务；StageAOrchestrator约522行只发布失败并
清attempt，既不取消该Runtime任务也不释放unused lease；coordinator.resolve
约193行仍把created记录视为active，下一fresh task会attached到从未execute的任务。
这会留下来源占位，lease自然到期不能证明它会消失。

纠正只作用于**本次确实created**的任务：注册失败走既有projection取消owner，
释放本次unused lease，清理失败可见；attached/published分支保持不取消旧任务。
验证失败后的真实下一次resolve，不仅断言execute未调用。确认submission：
`01a1bbbb-a25f-7f72-8b09-d87fdcdb47b6`，只读无测试，三文件与63输入前后一致。

### F3/F4 的 UI epoch 与处理生命周期细化（同组）

McClintock确认当前sidepanel每次tab activation都会推进UI epoch；StageA
在await acquisition之后若epoch变化就无条件revoke lease；已修正的R4会
对真实已消费handoff执行stop。因此切到无关tab也能绕过Background原始tab
guard而停止合法处理；未交接时还会阻止后续获取。不能用“guard不听activation”
这一局部测试宣称整条生产接线不会误取消。

保持注册前stale attempt拒绝与unused lease释放；成功绑定并开始执行后，
UI不得显示旧页面结果，但UI的stale suppression不能自动撤销原task的已用
权威。实际原source导航/关闭/明确撤销仍由实际所有者停止；attached/published
仍只释放本次unused lease。用实际StageA+client/guard流程模拟await execute
期间切无关tab，核对不revoke已绑定task，同时保留真正source变化的反例。
不要求本组额外实现C4全部后台编排。

确认submission `01a1bbd7-56c3-7811-a302-6427b12ebdd2`。只读未测试，读前后
稳定；当时源码SHA前缀为sidepanel593dacda47a8、StageAbd26ef7dc0fe、
guardee0008685784、credential531f1e2f0f16、handoff9194f72d6f9a。
这是当前有界确认，不是旧63全局稳定声明，也不是实施通过。

## 4. 最小生产证明与一次集中纠正

不是为每项增加一套runner。复用已批准case组与真实fixture，先为上述具体
反例补断言，再改owner；按可观察事实证明，不用自己填写的收据替代行为。

- R1/R2/R4：实际获取中到期/撤销、commit前后有序屏障、持久generation A
  被禁用/替换、当前source被替换；证明临时copy先释放及实际stop，而非只
  对构造的handoff行设置布尔。锁内不等待清理或反向取锁。
- R3/R5/R6/R7：真实WAV/stager、两个reservation顺序、实际删除失败、
  推理中输入变化、close时取消、busy-lane取消和load消耗预算；保留既有
  持久产物，失败后不发布消费/eligible binding，不删除另一owner输入。
- R8：非零origin的字幕和主ASR各一个真实来源/提取正控，断言不可变catalog
  最终时间而不是只断言helper返回值。
- R9：真实cache组合，完整同acquisition复用时resolver/download/ASR若被
  调用则失败；partial/foreign条目不可额外推理、改挂或延寿。
- F1：实际closure收集器包含全部loader字节（9payload+manifest），不只是
  复制测试自己的文件名数组。仍只改声明，不改closure解析/比对算法。
- F2-F5：真实生产client与Background注册/撤销handlers；原tab切换、
  close跨异步校验、同源reload、configured任务撤销、取消失败和伪complete。
  OS边界可按原包替身，不能把被测guard/handler整个替换为自写正确行为。

既有测试缺口包括：手工mark_handoff_consumed冒充真实发布后撤销；仅预设
cancel而无推理后取消；只有primary-before-proof；restart只查询不存在的行。
要改成相应实际生产顺序，不删旧拒绝意图、不降低阈值或增加超额请求。

## 5. 执行与出门

原ClaudeCode在同一包连续纠正操作器与R1-R9/F1-F5，保持完整原始尝试。
没有新公共schema/授权/模型/资源预算变更获准；若确需越出63路径或公开
合同，先报告准确必要性，不暗改政策或为了测试通过扩范围。

先给当前修正后的定向反例和稳定源码；审查人核对对应修正，不再全量重审
已有效的历史义务。可靠启动器复核后，Codex可按操作附录运行原冻结完整
命令，串行、同预算、真实原exit。最后将这些真实回执并入本次集中审查，
才能判断实施是否通过。当前不进入fresh B6、盲评、B7或C。
