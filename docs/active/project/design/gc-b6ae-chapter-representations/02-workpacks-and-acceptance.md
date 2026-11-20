# GC-B6AE 工作包、分工与验收矩阵

状态：设计候选，实施入口关闭。不是让 ClaudeCode 再猜架构的开放任务。
先一次合并文档审查/合同决策，再按依赖顺序连续开发；不因每个新增测试单独停一次。

## 1. 需求覆盖与边界

| PRD/既有要求 | 本包覆盖 | 不应声称 |
| --- | --- | --- |
| 01-prd 媒体截图/节点可跳转、同 task/revision 闭合 | 精确 source/frame/target 绑定、generation 读写、产品 UI | 仅赋值 currentTime 就已证明门户呈现正确 |
| 01-prd 门户缓存默认 5 GiB/24h、用户清理、LRU | 原 expiry 不变，reader 可撤销，无重新下载 | 为补图延长源留存或豁免驱逐 |
| 01-prd 本地导入提前删除原视频、取消/重启清理 | 保持 v1；新 display 操作首版明确不支持，不复用旧帧冒充新证明 | 本地导入任意章数必有截图 |
| B5 grounded comprehension 与 V2.1 | semantic 原始 bytes/catalog/citations/receipt 保留 | 补图使 limited 变 complete |
| B6 每章真实窗内 PNG/截图与 seek 一致 | 独立 display manifest，严格新版本闭合 | 修改旧协议、放宽窗口或补语义引用 |
| B6 独立四轴、critical=0、sentinel | 规范后继字节需审阅；原分母阈值保留 | 在本轮设计生成任何评分/通过 |
| V3 出门与项目复盘 | 后续仍执行 B7/C/D/E/V3-6/V3-7/closeout | 本包代替全阶段验收或复盘 |

PRD 增量、API、开发计划、验收计划、阶段出门文件目前尚未批准变更。
设计通过也只能说明提案已审查，不代表这些现行冻结合同已经改变。

## 2. 连续开发拓扑

`D0 合并文档审查 -> D1 合同/安全裁决 -> P1 技术证明 -> P2/P3 -> P4 -> P5 -> I1 合并 checkpoint`

D1 是本轮必须停的边界：有公共合同和安全能力变化，不得靠持续授权跳过。
P1 通过后正常进入 P2/P3，不再次要求用户批准同一范围；若需要改预算、算法、留存或
协议含义，才退回 D1。P2/P3 可以并行开发，但 task_store 仅一个写入 owner；不得多个
Agent 同时改同一文件。P4/P5 在版本合同稳定后并行，最终只跑一次合并全量门。

| 包 | 所有者/文件范围（提案） | 完成证据 |
| --- | --- | --- |
| D0 | Codex + 未参与设计的隔离审查者；本目录 | 所有已知 Fatal/Major 一次列全、逐项处理，记录未批准合同 |
| D1 | Codex 主会话；01-prd、02-architecture、03-development-plan、04-acceptance-plan、06-api-contract、contracts/、stage-gates/、execution control/stage packet | 明确合同差异、版本号、schema、协议正文和 hash；批准或拒绝，不能写 none |
| P1 | ClaudeCode；新 decoder/lease 合成技术验证测试，不触碰真实视频 | 固定库与 OS 资源限制可用；同帧 PTS/像素；仿真 12 章在硬预算内；环境 identity 漂移会拒绝 |
| P2 | ClaudeCode worker A；task_store.py、comprehension/service.py、新 display_representation/contracts.py、service.py、storage.py、恢复逻辑 | 原 D/C 字节不变，immutable objects/transactional heads、CAS/取消/恢复与幂等；持久配额与退役 reader；唯一发布 owner |
| P3 | ClaudeCode worker B；media_cache.py、input_authority.py、acquisition/downloaders/yt_dlp.py、新 acquisition/timeline_provenance.py、product_materializer.py、dependencies/manager.py、新 decoder.py | 采集时完整 part/remux/time provenance、lookup-only lease、缓存删除/依赖替换联动；local 原流程不改；从不改 P2 文件 |
| P4 | ClaudeCode 集成；app.py、runtimeClient.ts、product/MediaWorkspaceShell.tsx、ComprehensionViews.tsx、实际 jumpback owner | 正常用户路径、版本读取、认证/Origin、stale UI/取消；不提前做 Stage C 全界面改版 |
| P5 | ClaudeCode 验收适配 worker；run_one_bvid、review_capture、review_bundle、blind_projection、b6_aggregate、candidate dependencies/closure、action_ledger、public_evidence 与测试 | runner 单次 POST/有界轮询/精确 derivative GET，再只读 capture；新旧版本隔离、双摘要闭合、机器非正禁止盲评、公开零泄漏 |
| I1 | Codex；独立验收只读，纠偏一次合并 | 定向+一次 Runtime/StageB 合并全量、真实 decoder 合成链路、公开负证据、清理、合同核对 |
| V1 | fresh 单次 standing-authority child，必须 I1 PASS | 六源各一次；机器正回 host review，非正停；不拼历史/不重试 |

`requirements.txt` 在仓库根，不能误写不存在的 services/local-runtime/requirements.txt。
该文件当前未直接声明 av；PyAV 当前环境为 19.0.1，P1 必须补直接依赖和封存提案，
不能依赖 faster-whisper 的间接安装偶然性。
最终实现文件名由冻结 packet 固定；发现已有更合适 owner 可提议，不得另立平行权威。

## 3. P1 技术证明：不用真实视频、不用 Provider

测试输入在自有临时根内生成：已知 RGB 帧标识、独立精确 PTS manifest、音视频偏移与
容器映射。原始期待值由夹具作者给定，不得调用被测 decoder 生成 expected 值。
先验证 mux 没把 VFR/重复/负 PTS 等场景规范化掉；若 fixture 无法承载就标该测试未成立，
不能把跳过当通过。decoder 实际执行，PNG 实际解码，截图 pixel hash 与独立期待比对。

P1 仅执行新 decoder、mapping observer 与 worker 隔离的真实技术证明，不要求尚未实现的
P2..P5 API/store/publisher，避免循环前置。P1 不计为完整产品接线通过。
**I1 必须补全**实际产品 store/API/service/worker/publisher/authenticated PNG route/B6 reader
及真实 runner 的合成组合；只替代外部语义 Provider、网络、真实用户输入，不能替代
decoder、lease、事务或清理。P1 的正例不可替代 I1。
浏览器呈现测试用本地合成视频和自有 headless 上下文，需要 D1 包明确列入本地测试许可；
不触碰用户浏览器/Cookie，不算真实六源可见候选。设计期不运行它。

## 4. 固定义务矩阵

以下每行是不可删的义务，不是预先承诺的测试数量。最终 case -> 生产 owner 映射应覆盖
每行所有变异；不同失败必须检查拒绝码、状态、文件和计数，不能只 assert throws。

| ID | 场景与操作 | 可观察结果/阈值 | 失败处置/owner |
| --- | --- | --- | --- |
| T01 | 有效 2/8/12 章；原 seed 空窗 | 每章真实 PNG，原 D/C/receipt/citation 字节/值逐一相同 | no manifest；planner/service |
| T02 | 非法 body/多键/缺任意 binding 字段/假 bool/重复 JSON key | 400/409，零 source open/decoder | API/contracts |
| T03 | 跨 task/revision/part/source/raw digest/depgen/semantic head | 每个身份单独变异均拒；不回落 latest | fence/lease |
| T04 | 缓存不存在/过期/漂移/receipt 缺失 | 不可用，downloader/Cookie/Provider 入口计数均 0 | source owner |
| T05 | 成功借用与失败借用 | raw copy/hardlink=0；expiry/accessedAt 原值不变 | cache lease |
| T06 | decode 时 clear/expiry/LRU/consent revoke | 先撤销，worker/FD 关闭后才确认删除；无新 head | revocation fence |
| T07 | local import 8 帧与 >8 章空窗 | 原视频仍在 ASR 前删除；v1展示不变；新 display 操作准入即 unavailable，无 portal 借用 | local owner/API |
| T08 | 同 idempotency、换 key 同 binding、同 key 异 body、崩溃后再请求 | 单槽单预算；异 body 409；不启动第二次解码 | task store |
| T09 | semantic 同 revision 重发布、与 display commit 并发 | 完整旧快照或 stale；无混代际，无二次改写 D | generation owner |
| T10 | cancel/commit 两种先后次序、已 terminal task 上取消展示 | fence 先者胜；cancel 不被旧 terminal-task 早退吞掉 | operation owner |
| T11 | 每个 write/fsync/rename/commit/response 边界崩溃 | 无 staging 可见；已提交可重放；未提交仅恢复清理、不恢复解码 | recovery |
| T12 | decoder 子孙进程、父进程退出、FD 仍打开、删目录失败 | owned 全关闭才成功；失败 cleanup incomplete 且不可正 | OS/cleanup |
| T13 | 并发读取 PNG 时删除任务/撤销 | 不读越权新字节，删除 ACK 前 readers 关闭；无 unrelated 删除 | route/read lease |
| T14 | 30000/1001 CFR、VFR、正/负 origin、AV offset、B frame；完整 part identity/affine remux、同duration异origin | 独立 PTS/像素/采集mapping符合；无 receipt/复杂edit/音频offset不明拒；不等同 requested timestamp | decoder/timeline_provenance |
| T15 | 每个 start/end ±1 tick、末章、无 PTS 的短窗、sub-ms PTS | 严格左闭右开；end 恰好值拒；不 rounding 进窗 | rational owner |
| T16 | 重复 PTS 同/异像素、missing PTS、多视频流、section offset | 规则确定；歧义/不支持映射拒；selected stream identity 精确 | decoder/mapping |
| T17 | PNG CRC 正但像素解码坏、decompression 超限、尺寸/hash 改动 | 全部拒，不只检查 PNG header | writer/reader |
| T18 | 每个预算 exact 与 one-over；失败/丢帧/preroll/重复请求；持续替换 semantic/display、retired reader/删除失败 | 有界计量准确；持久1GiB/256MiB不越界；未删除对象仍计费，满额507保留旧head；超限无 partial manifest | worker/store/storage |
| T19 | CPU/内存/read cap/timeout 无支持或超限；容器外部引用/网络协议/额外FD | 实际 OS enforcement，外联/未授权媒体读取 0；不能靠日志宣称有界 | worker owner |
| T20 | reader 一字节 artifact/catalog/manifest/PNG/seek/binding 变异 | rehash 后仍检测语义身份错；各权威不可互代 | B6 oracle |
| T21 | 旧 v1、合法新版本、未知版本、用 displayId 假冒 evidenceId | v1 原规则保留，新版本显式路由，未知/混合拒 | API/B6 dispatch |
| T22 | limited+完整展示、complete+缺图、capture失败、cleanup失败 | 任一都不得 B6 machine-positive；不消费 review/sentinel | aggregate |
| T23 | 正常产品点击合成/展示/取消/刷新/切换 task；真实 runner 合成后 display POST/轮询/取消/捕获 | 单次 POST；125s runner边界；精确 generation GET 无目录扫描；GET无副作用；无sourceCompletion假绿 | UI/API/runner |
| T24 | 精确 target 经真实本地播放器执行 | target hash 原样；呈现帧像素与已知 fixture 相符；2 秒旧收据不冒充逐帧证明 | jumpback |
| T25 | secret/path/raw media/Provider 身份注入所有公开字段与深层结构 | 公开零命中且 exact shape；拒绝而非改写 raw artifact | publisher |
| T26 | snapshot 遗漏 schema/protocol/decoder wheel/运行库或漂移 | prepare/child 同源拒绝，未知合同不执行 | execution closure |
| T27 | 12 章长 GOP/稀疏短窗口/源不足2GiB及超过限制 | 预算内成功或明确预算失败，无隐藏重试/截断 | full synthetic composition |
| T28 | 原 seed OCR/视觉/comprehension 路径回归 | 原预算、上传、failure code、阈值、local早删不变 | existing tests |

T01 正控和 T20 负控必须来自生产真实发布链，不是只用人工拼出的 bundle。
T06/T09/T10/T11 使用有序 barrier 控制竞争，不能靠 sleep 碰运气。
Linux 的删除文件名成功不等于原始视频生命周期结束；T12 必须检查所有 owned handle/worker。
不得测试自身重写一遍规则作为 oracle；时间/像素夹具与 schema owner 有独立来源。

## 5. 验证成本和一次合并门

实现内循环只跑被改 owner 的定向测试、类型检查和相邻组合，失败就在当前批修复。
P1 是能力验证，不写 Stage PASS；无证据的预计成功不得进入六源实验。
全部工作包完成后按以下顺序一次合并：

1. schema/协议 hash/公开合同差异与 execution-control/stage-packet 验证。
2. T01..T28 映射、真实合成管线、进程故障和零新增云行为证明。
3. Python 生产变更则 Runtime `pytest tests/ -q` 一次，记录进程真实 exit，不用 tail 隐藏退出码。
4. Stage B `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` 一次，沿用资源隔离，准确分开 isolated/main 数。
5. Extension typecheck/build/受影响功能测试；relay scope hash 不变不重复整套，变了按 scope 规则复验。
6. 隐私/清理/manifest/readback，Codex 一次合并 checkpoint；独立公共合同/安全审查不得由实现者代签。

不要现在跑上述全量：本轮只有设计文档，GC-B6AD 全量已跑，不重复消耗半小时。
公开包 SHA-256 清单是完整性校验，不是数字签名或真实性背书。

## 6. 交接与进度坐标

实现者最终状态固定为 `GC-B6AE OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT`，
字段必须有 coordinate、completedInThisBatch、lastPassedGate、currentBlockingGate、
roadmapPosition、remainingWork、nextOwner、nextAuthorization、evidence。
实现未完成或存在阻塞时不能用该状态冒充完成，要列出未完成的 P/T 项。

本轮设计交接：仍是 V3/V3-5.10/Stage B/B-6；lastPassedGate=GC-B6AD；
下一门 D0/D1，不是新六源。Standing Stage B/C 授权继续有效，不新建/消费 child。
长期路线：I1 -> fresh B6 -> 独立 host review -> B7 -> Stage C -> D -> E ->
人类 H01..H10 -> V3-6 -> V3-7 -> V3-CLOSEOUT-R 项目流程复盘，全部保持原门禁。

## 7. 粗略工程量（不是交付承诺）

这是一个产品跨层变更，不应称“一行补帧”。D0/D1 为文档门；P1 为有界技术证明；
P2/P3 为主要实现；P4/P5 为集成和验收；I1 为一次合并验证与纠偏。
P1 前不报虚假的完成小时数。P1 后用真实合成运行耗时和失败清单更新工时与可支持源范围。
是否六源全部语义合格依赖独立真实证据，不能以计划工时保证。
