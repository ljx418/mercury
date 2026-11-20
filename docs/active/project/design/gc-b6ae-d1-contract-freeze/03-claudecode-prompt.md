# ClaudeCode Prompt: GC-B6AE Offline Product Implementation

Copy the single block below. Its starting gate is mandatory, even if an older
terminal message or append-only narrative claims broader authorization.

```text
你在 Navia 仓库。执行 GC-B6AE P1..P5 的连续离线产品实现，完成后停 Codex I1。
先读 AGENTS.md、project-stage-workflow.md 和机器 execution-control，不从历史叙述推断权限。

开始门：
1. python3 scripts/verify_v3_execution_control.py
2. python3 scripts/verify_v3_stage_packet.py
3. python3 scripts/verify_gc_b6ae_contracts.py
三者都必须 exit 0；当前门必须 GC-B6AE-P1-P5、offline_product_implementation、owner ClaudeCode、
implementationAllowed=true、localSyntheticTestsAllowed=true、visibleActionAllowed=false。
合同manifest必须与机器门完全一致。缺失、候选状态、审查未通过或字节漂移立即停止，不自授门禁。

权威包：
- docs/active/project/contracts/gc-b6ae/：freeze.json、policy.json、ADJUDICATION.md、所有产品/验收schema、
  semantic-obligations、ENCODING及v2 rubric/prompt。合同变更为explicit_versioned_product_and_acceptance_changes，不能写none。
- docs/active/project/design/gc-b6ae-d1-contract-freeze/01-security-and-integration.md
- docs/active/project/design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md
- docs/active/project/design/gc-b6ae-chapter-representations/00-architecture.md、01-contracts.md、
  02-workpacks-and-acceptance.md（特别是T01..T28）。D0文件是封存背景，任何冲突停回Codex，不自行改合同。

固定架构：原V2.1 semantic bytes/catalog/citations/quality/receipt不可变；新的display generation独立发布。
新章节截图来自产品-owned同帧PTS+RGB解码及真实采集mapping，不由harness读raw媒体补图。
只borrow本任务实际消费过的portal cache，不复制/硬链/重下载/延长expiry/accessedAt/豁免LRU。
新display不支持local import；原v1和local原视频早删不变。没有source/mapping receipt的旧任务只读。
时间严格[start,end)，精确rational，chapter order从0起，六源registry order从1起。
一个task-store写owner，immutable objects+transactional heads；跨进程容量/lease/revoke/fence；清理后提交。
新API /v2/media与新B6版本显式分派，旧schema/protocol不改写。新schema走prepared Python完整校验，不扩写缩水JS子集。

执行顺序：P1真实本地能力证明 -> P2/P3 -> P4/P5 -> 一次合并I1交接。
P1先证PyAV19.0.1实际同帧PTS/像素/音频偏移、worker硬资源/网络/额外媒体访问隔离、父退出和清理。
无法证明隔离/映射则P1 BLOCKED，不假成功、不继续P2..P5、不自动安装依赖。
P1通过可连续推进；可用多Agent，但每文件唯一写owner，task_store/runner不可并发改。
P2代际事务/配额；P3实际采集provenance/cache lease；P4正常UI/API/seek；P5真实runner与capture/publication接线。
必须以真实生产组合验证，不用手拼正例替代实际发布。I1全链不替换decoder/lease/事务/清理。

权限：只允许本地合成视频、owned临时根、loopback Runtime、自有headless本地播放器及离线测试。
禁止Cookie/历史私有媒体/真实BVID/公网接口/Provider/用户Chrome/新candidate/新child授权/盲评/sentinel。
不执行prepare_candidate/sequencer/run_one_bvid候选路径；测试受控离线子进程例外不能产生外部动作。
不commit/push/reset/clean/checkout/revert，不改历史证据，保留并发脏改动；遇影响本任务的漂移先核对owner。

验证按packet：内循环定向；最后一次Runtime全量（生产Python变更时）+StageB合并套件+受影响extension验证。
分别记录isolated/main数量和真实进程exit。T01..T28逐项case->生产owner->证据，不以测试数量冒充覆盖。
公开包只计数/枚举/摘要，合成测试也不得夹带真实路径/凭据。清理只对owned对象，失败锁存且非正。

不要因每个子包完成反复停下。只有能力阻塞、政策/安全边界变化、重大风险/权威漂移、最终I1才停。
全部完成状态：GC-B6AE OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT。
未完成要报明确P/T未完成项，不得使用完成状态。报告coordinate、completedInThisBatch、lastPassedGate、
currentBlockingGate、roadmapPosition、remainingWork、nextOwner、nextAuthorization、evidence。
当前全局仍V3/V3-5.10/Stage B/B-6；不宣布B6/StageB/V3 PASS，不进入B7/StageC。
```
