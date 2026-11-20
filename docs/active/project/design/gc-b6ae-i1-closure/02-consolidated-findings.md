# GC-B6AE I1 consolidated static findings

Date: 2026-11-05. Result: NO-GO for submitted P1..P5; offline corrective work is required.
Both reviewers are non-contributors to the product implementation. These are static findings,
not fresh product tests or a complete security certification. No product acceptance is granted.
The relevant source snapshot is 01-source-baseline.json; frozen D1 remains unchanged.

## Runtime: I1-R01..R08

Reviewer: 01a1a9c3-fd7e-7600-83a1-a70271c0e97e.

**I1 结论：需生产补齐，不能仅补测试。**
本次未参与被审实现；只做静态读取，未修改文件、运行媒体/Runtime/Provider/网络或安装。以下合并为 8 项 Major，集中 F1/F2 主路径；不据代码存在或交接测试数签署 PASS。

**合并 Findings**
1. **F2/P3：采集 provenance 用占位身份替代真实观察，属于实质缺功能。**
   Owner：downloader → input authority → timeline producer。[yt_dlp.py:107](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py:107) 在视频导入前调用 recorder，但 [input_authority.py:200](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/input_authority.py:200) 固定 `mar_000…`，page hash 仅含 sourceIdentity，representation/inputTrack 均冒用 cache 文件 SHA；[timeline_provenance.py:358](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py:358) 的 probe/remux 默认摘要及第 115 行序列编码也不符合 [ADJUDICATION:45](/mnt/c/workSpace/navia/docs/active/project/contracts/gc-b6ae/ADJUDICATION.md:45) 的域分离前像。
   真实 owner 对照：[coordinator.py:759](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/acquisition/coordinator.py:759) 为 ASR audio reference 生成 acquisition ID；当前 receipt 未与之绑定。下载命令允许视频/音频合并，但生产 recorder 仅事后观察输出文件，未接入 mux 前轨道/所选格式证明。app 正常传 verified depgen；`depgen_000…` 是 authority 的缺省后备，不能笼统说正常路径必为零。
   最小 oracle：正向由同一次真实 acquisition 的已授权 metadata、输入轨道、输出文件重算全部规定前像，并绑定真实 ID/depgen；负向缺观察、换 representation/track 或 depgen 不可得时，不写 eligible receipt，v1 保持原行为。**纳入 F2/P3 生产修复，不接受仅新增 fixture。**

2. **F2/T14：时间单位错误，音频映射和 remux 证明未闭合。**
   Owner：timeline observer、audio extraction、materializer。[timeline_provenance.py:205](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py:205) 将微秒单位 `container.duration`、tick 单位 `stream.start_time` 原样变为 Fraction；[worker.py:92](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/worker.py:92) 却把 origin 当秒相减。第 315 行算出的 remux offset 未用于证明归一化 movie-time，duration/order 也未完整比较。
   [yt_dlp.py:77](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py:77) 提取 WAV 未记录映射；observer 第 269 行直接令 audio output origin 等于输入 origin，WAV SHA 未实际绑定；[product_materializer.py:492](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/product_materializer.py:492) 直接沿用 transcript 时间。
   最小 oracle：正向非零正/负 origin 加已知 AV offset，独立 PTS/像素与 WAV→catalog 时间一致；负向同 duration 异 origin、未知 edit/priming、改变样本 duration 的 remux 拒绝 eligibility。现有“音频偏移可观察”测试不是生产映射证明。

3. **F1：提交缺共享撤销/source/dependency fence，校验后仍可发布失效源。**
   Owner：service/cache/task store。[service.py:603](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:603) 借用仅比较内容 SHA；[task_store.py:978](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/task_store.py:978) 提交仅检查 operation state 和 semantic generation，未重验全 binding、epoch、consent、cache generation/expiry、dependency。sandbox 在 [isolation.py:235](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/isolation.py:235) 重新按路径打开源，而非使用已验证租约 FD；cache revoke 仅关闭本实例内租约。
   最小 oracle：同一提交 barrier 下，正向身份未变提交；负向在借用后、提交前撤销/到期/替换同内容 cache generation 或 dependency，必须无新 head，已拥有的 worker/FD 收回。现有 revoked 测试只覆盖 execute **之前**删除，未覆盖此路径。

4. **F1/T10/T11：取消、失败和重启没有完整清理 owner，存在假完成。**
   Owner：service lifecycle、store recovery、sandbox cleanup。[service.py:328](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:328) 先 committed，源释放在 finally；第 363 行忽略删除失败，`_abort` 第 388 行提前写 cleanup complete。[task_store.py:1042](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/task_store.py:1042) 取消只改状态，不停止 worker；第 1051 行 recovery 只改 DB，生产启动未发现调用接线。
   最小 oracle：正向 cleanup 完成后提交、提交后可重放；负向 cancel-first、安装后提交前崩溃、删除失败，分别证明 worker/FD/owned 文件收回、重启仅清理、不重新 decode，清理失败锁存且不报告完成。无需扩展成无边界崩溃排列。

5. **F1/T18：持久配额实际漏记，准入检查也未原子预留容量。**
   Owner：service/storage。[service.py:331](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:331) 用 **semantic generation ID** 统计 display 目录，但安装目录使用 display generation ID，正常结算可计为零；失败仅删 staging，已安装未提交目录留下却释放 reservation。生产 semantic publication 未发现接入 semantic reserve。
   [service.py:211](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:211) `can_reserve` 与 execute 第 276 行 reserve 分离，可先接受并消耗 slot 再因竞争满额失败。[storage.py:150](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/storage.py:150) settle 也未校验超额。
   最小 oracle：正向结算等于实际 semantic/display/staging/retired 字节；负向安装后失败且删除失败仍计费，两进程争最后容量仅一个获准，另一个 507 且不占 slot。

6. **F1/T13：reader lease 目前是登记记录，不是撤销/删除屏障。**
   Owner：store lease、service reads、删除 owner。[task_store.py:1090](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/task_store.py:1090) 开 lease 不验证当前 generation/epoch；第 1124 行 revoke 只置位，reader 不检查，active 查询不判 expiry。[service.py:491](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:491) 读完即返回，没有撤销重验；manifest/derivative 读也未持 lease。
   最小 oracle：正向已授权读关闭 lease；负向读取与撤销的两种 barrier 顺序，证明撤销后无越权新字节、删除 ACK 前 readers 已关闭、只删 owned 文件。现有测试只断言读取后 lease 列表为空。

7. **F2/T18/T27：预算与计量有生产缺口，不是只缺 exact/one-over 测试。**
   Owner：worker、sandbox watchdog、service admission。[worker.py:162](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/worker.py:162) 未执行每章 4096 frame 上限；30s 检查被 preroll/重复 PTS 的 continue 跳过。[service.py:364](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:364) 总 deadline 超时只 `pass`，cleanup reserve 未生效，也未形成 tool-root 单 decoder 准入。
   [service.py:875](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/service.py:875) 把 decodedFrames 写成所选图片数；elapsedMs 从 counters 取，但 worker 放在顶层；失败计数未持久保留。实际 reads 使用 sourceBytes 作限额，也未按冻结的独立 I/O 预算实现。
   最小 oracle：正向一个小型 12 章长 GOP/稀疏窗组合，独立计数包含 preroll/丢弃帧；负向每章 frame 与总时限 one-over 拒绝且计数保留，两 Runtime 同根仅一个 decoder。无需极端组合矩阵。

8. **F2/P1：冻结 pixel transform 未进入实际 worker 路径。**
   Owner：worker/pixels/capability。[worker.py:179](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/worker.py:179) 默认 reformat RGB；第 436 行直接编码原尺寸 pixels，未调用已有 `transform_rgb24`。rotation 只是记录，未应用；也未验证冻结色彩/range/HDR 和显示宽高比规则。[capability.py:88](/mnt/c/workSpace/navia/services/local-runtime/navia_runtime/modules/media_companion/display_representation/capability.py:88) 内容身份仅覆盖 av/av.libs，PIL/numpy 只记录版本。
   最小 oracle：正向带旋转、非方形像素及需缩小的已知 SDR 图案，经真实 worker 得到独立预期尺寸/像素 hash；负向未知色彩/HDR 拒绝，替换实际 scaler/encoder 内容改变封存身份。

**义务分类与补齐建议**
T10/T11/T13/T14/T18/T27 均同时有生产缺口和测试缺口，不能归为“只补证据”。T16 的多流精确选择尚缺真实 fixture，重复 PTS 测试使用 fake frame，只证明局部算法。T07 暂未发现拒绝分支缺失，但 [现有用例:361](/mnt/c/workSpace/navia/services/local-runtime/tests/test_v3_b6ae_p2_display_operation.py:361) 创建的是 portal task 且无 receipt，实际证明的是“无 receipt 拒绝”，不是 local-import 分支。

建议主协调将以上归入一个 F1/F2 corrective packet；ClaudeCode 修生产 owner 并补上述最小 oracle，之后独立复核。T07 补真实 local-import 身份、零 borrow/decode，并绑定既有 ASR 前原件删除证据；不重写 v1。T22/T24 仍由协调方其他范围承接。本次没有产品 PASS。

**坐标与交接**
当前：`V3 / V3-5.10 / Stage B / B-6 / GC-B6AE-I1`，只读集中核对。已完成本范围静态核对；最后合同门 D1，最后产品 checkpoint GC-B6AD。下一 owner 为主协调冻结 packet，再由 ClaudeCode 实施；当前不实施、不签发 child，child-06 已消耗，standing B/C 不构成本次执行许可。

已运行只读 `python3 -B scripts/verify_v3_delivery_plan.py --report`，exit 0；仅证明计划校验。完整 V3 状态压缩如下：
- V3-0X、V3-1、V3-2–4：已有基线，最终整合未证明；WP0/WP-A/WP-B、B5：限定范围已通过；Stage A：LIMITED。
- B6AE D0/D1：设计/合同门已过；P1–P5 已交回，I1 未闭；fresh B6、独立盲评/sentinel、B7 均阻塞。
- Stage C：C0–C4 阻塞；H-preview 已计划未执行，不是正式签署。
- V3-1.4 Manual Runtime：R0–R2 待整合；V3-4.1/5 Chat/Know：K0–K3 完整证据未确认。
- Stage D：D0–D4 未验收；Stage E：E0–E4 阻塞，正式人工仍为 E3，须含 Chat/Know 与 Manual Runtime。
- V3-6 完整真实矩阵、V3-7 独立出门阻塞；V3-CLOSEOUT-R 复盘必做未执行；WP-C 明确延期。
下一人工节点 H-preview 的前置仍为补齐→I1→B6/B7→C；正式 E3 还需 R/K、D 与 E0–E2 闭合。

## UI and harness: I1-H01..H07

Reviewer: 01a1a9c3-fe8e-7a12-8959-ffcaa6c7b437.

**合并 I1 Findings**
以下为 **7 组 Major 未闭合项**，仅限本次 P4–P5 静态核对，不代表其他实现通过。未运行产品测试、外部动作或写盘；交接、自述测试及贡献材料不作为独立证明。

1. **P5：官方 v2 生产派发尚未闭合。**
   生产缺陷：[runner:2608](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/run_one_bvid.mjs:2608) 将 64 位 SHA-256 套入只匹配 32 位的 UUID 替换式，最终 key 不满足冻结请求格式；[capture:198](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_capture.mjs:198) 又依赖 runner 未提供的 `sourceId`，六源共用 `display-source` 目标目录。prepare/sequencer 未形成候选级 v2 家族派发，runner 的环境开关仍接在旧 v1 capture 后；[authority:14](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/b6_authority.mjs:14)、aggregate、review_bundle 仍为 v1。
   缺测试／oracle：授权后的离线正式入口组合，正控六行统一 v2、有效 UUID、独立目标目录；负控未知模式、混合协议、第二源目录冲突必须拒绝。T22 的 limited／缺图／capture失败／cleanup失败均不得机器正向或启动 review/sentinel。
   建议所有权：**P5 runner/prepare/sequencer 单一 owner**；不是另开阶段，也不能把 ENCODING 的“later”解释为本次交付豁免。

2. **P5／T20、T22：capture 不是冻结 v2 bundle，且存在假闭合。**
   生产缺陷：[capture:202](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_capture.mjs:202) 写 `frames/`，缺少规定的七个固定 payload、完整 binding/receipt/outer inventory；[capture:247](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_capture.mjs:247) 对 capture manifest 使用普通 SHA，[binding:101](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_v2.mjs:101) 使用自创 domain 对象，均非冻结 DAG。另在 [capture:300](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_capture.mjs:300) 硬置 identity/generation/cleanup 为真，仅凭 Buffer 判 semanticBytesClosed；返回 `ok:true` 时 receipt 仍可为 failed，runner 随后标记 captured。
   缺测试／oracle：正控必须来自真实产品发布及认证 generation GET，完整重读闭合；负控逐一变异 artifact/catalog/manifest/PNG/seek/binding，**包括重算哈希后的错身份、重复 frame 映射、过期 generation、cleanup失败**，均不能 captured。现有手拼 bundle 正控不满足 T20。
   建议所有权：**P5 capture/reader/hash owner**。公开端也须一并收口：[projection:472](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_v2.mjs:472) 当前自创字段、强转 order、复制 caller summary；[publisher:666](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/public_evidence.mjs:666) 直接附加 caller 文档，不是冻结六行重派生。

3. **P5：display 账本漏掉失败尝试，并自行制造 journal sequence。**
   生产缺陷：[runner:2661](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/run_one_bvid.mjs:2661) 仅在 display 和 capture 成功后写账，accepted 后失败、decode失败、capture失败均漏记；[projection:326](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_v2.mjs:326) 从 counters 生成 sequence，而非投影持久 journal 事实。
   缺测试／oracle：正控重读/replay 不重复计数；负控 accepted→failed、decode启动失败、capture失败仍保留实际次数，冲突重复或 sequence gap 使 integrity 非正向；历史 v1/v2 不推断 display=0。
   建议所有权：**P5 ledger/runner owner**，与产品 operation journal owner 对接既有事实，不新增合同字段。

4. **P5：资源、cleanup、大包与 bounded PNG 解码义务未满足。**
   生产缺陷：已核实 [Node:113](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/schema_validator.mjs:113) stdin.error 无 owner、stderr 数组无界、timeout kill 后不等 close；[Python:114](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/python/schema_validate.py:114) RLIMIT_AS 设置失败仍继续。Node 先 JSON.stringify 再计量；[PNG:126](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/png_reader.mjs:126) 无解压输出上限，尺寸比较发生在 inflate 后；结构检查还未拒绝重复 IHDR、非空 IEND。HTTP fetch 亦未由 [poll deadline:218](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_v2.mjs:218) 实际中止。
   缺测试／oracle：大合法 PNG bundle 必须完整通过 prepared Python；逐件/累计 metadata、artifact、PNG、transport 的 exact/one-over 分别验证。注入 stderr超限、EPIPE、限额设置失败、超时及压缩炸弹，要求有界拒绝、等待 child close、无遗留；合法边界不能截断或省图。
   建议所有权：**P5 transport/PNG/cleanup 一个合并补齐项**，不为上述子项另开门。

5. **P5／A01：原始 JSON token 与 canonical base64 校验不足。**
   生产缺陷：[Python:123](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/python/schema_validate.py:123) 仅用 duplicates hook 和 parse_constant，未覆盖负零、unsafe integer、溢出指数、lone surrogate；只有 schema，不能保证 base64 pad bits。Node [canonicalJson:78](/mnt/c/workSpace/navia/scripts/stage_b_b5_3/lib/display_v2.mjs:78) 还会先归一化部分非法值，解析前证据可能丢失。重复键与非法 UTF-8 已有拒绝路径，不能统称完全未做。
   缺测试／oracle：正控合法原始 UTF-8/token/padding；负控嵌套重复键、`-0`、unsafe integer、溢出指数、孤立 surrogate、非零 pad bits，必须在相应 reader 边界拒绝，不靠对象重序列化掩盖。
   建议所有权：**P5 strict reader/canonical owner**，按 ENCODING/A01 补齐，不修改 schema 合同。

6. **P4：正常 UI 请求后不追踪完成，也未处理所属操作取消。**
   生产缺陷：[shell:174](/mnt/c/workSpace/navia/apps/chrome-extension/src/modules/media_companion/product/MediaWorkspaceShell.tsx:174) 对 ready/degraded task 停止读取；[shell:188](/mnt/c/workSpace/navia/apps/chrome-extension/src/modules/media_companion/product/MediaWorkspaceShell.tsx:188) POST 后只写 pending，无 operation poll 或 committed generation 刷新。切任务只清 timer，不取消所属未提交 display；异步请求也没有 task/scope fence。runtimeClient 虽提供 GET/DELETE，但 shell 未接。
   缺测试／oracle：正控 ready task 经 POST→pending→committed 自动展示；负控请求延迟期间切任务、取消、失败，不能污染新任务，所属 operation 必须正确取消，刷新不得再 POST。
   建议所有权：**P4 shell/runtimeClient owner**。

7. **P4／T24：精确 seek 未接正常展示，且 helper 本身仍有错误事实。**
   生产缺陷：[display frame:148](/mnt/c/workSpace/navia/apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx:148) 仅展示图片，无精确 target 操作；`seekToDisplayTarget` 无生产调用方。[controller:115](/mnt/c/workSpace/navia/apps/chrome-extension/src/modules/media_companion/product/MediaJumpbackController.ts:115) 连 seek 消息本身失败也返回 commandAccepted=true；[conversion:119](/mnt/c/workSpace/navia/apps/chrome-extension/src/modules/media_companion/product/mediaDisplayTarget.ts:119) 检查精确值截断后的毫秒，不是实际发送 double，可能漏掉舍入出窗。
   缺测试／oracle：正控真实本地播放器执行同一 target hash，并观察已知 fixture 呈现像素；负控错 task/part、命令拒绝、舍入越界必须拒绝。例如 `[0,1000)` 内 `(2^60−1)/2^60` 秒会转成 1 秒，不能发送。现有 2 秒 seek 收据不是逐帧证明。
   建议所有权：**P4 jumpback/UI owner**；保持 targetBound、commandAccepted、observed availability 分离，不要求新增 framePresented 收据字段。

**结论与交接**
本范围 **T20、T22、T24 及上述 ENCODING 强义务未通过**。主协调可将七组纳入一个补齐 packet；本次没有为未检查项目签 PASS，也未重写历史扩展全量 exit 1 为成功。

当前坐标：**V3 / V3-5.10 / Stage B / B-6 / GC-B6AE-I1，只读集中核对**。本批完成上述静态核对；最后合同门 D1，最后产品 checkpoint **GC-B6AD**。下一 owner：主协调冻结单批 packet，再由获授权实现 owner 补齐、非贡献者独立复核。当前仍禁止实现/产品测试/候选/外部动作；standing B/C 保留，child-06 已耗尽，不签新 child。

**完整 V3 状态**
已执行只读 `verify_v3_delivery_plan.py --report`，exit 0；仅为计划检查。
- V3-0X、V3-1：已有基线，分别 3 子项未完全核实；V3-2–4：3 子项未完全核实。
- WP0、WP-A、WP-B、B5：各 1/1 已接受；D1：2/2 合同子项已接受。
- Stage A：LIMITED，2 子项未完全核实；B6AE P1–P5/I1：当前，6 子项未完全核实。
- B6 candidate 0/3、独立 review/sentinel 0/2、B7 0/1：均阻塞。
- Stage C 0/5：阻塞；H-preview 0/1：计划未执行，非正式签署。
- V3-1.4 Manual Runtime、V3-4.1/5 Chat/Know：各 4 子项完整验收未确认。
- Stage D 0/5、E 0/5、V3-6 0/3、V3-7 0/1：均阻塞。
- V3-CLOSEOUT-R：必做，0/3 未执行；WP-C：明确延期，0/1。
下一人工节点 H-preview，前置为补齐→I1→B6/B7→Stage C；正式签署仍为 **E3，必须包含 Chat/Know 与 Manual Runtime**。
