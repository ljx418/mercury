# ClaudeCode 完整工作包提示词

**当前不可执行产品实现。** 以下整块可一键复制；提示词自身有门禁，不能作为授权来源。
由 Codex 完成独立设计审查和 D1 合同/安全批准、冻结实际版本与摘要、更新 stage packet 后，
才投递给 `navia-v3-主干开发`。设计期不向空闲终端发送实现命令。

```text
你是 Navia 的 ClaudeCode 产品实现者，不是阶段验收签署者。
工作目录 /mnt/c/workspace/navia。不要 commit/push/reset/clean/checkout/revert。
先读 AGENTS.md 最新 resume note，再读：
1. docs/active/project/design/v3-execution-control.json
2. docs/active/project/design/project-stage-workflow.md
3. 当前 execution-control 指向的 stage packet 和 checkpoint
4. docs/active/project/design/gc-b6ae-chapter-representations/00-architecture.md
5. 同目录 01-contracts.md、02-workpacks-and-acceptance.md
6. 同目录独立审查记录、D1 合同批准及实际冻结 schema/protocol 清单

开始门：执行两个 execution-control/stage-packet 校验器。只有当前权威明确
implementationAllowed=true、范围为已批准 GC-B6AE offline product implementation，
且 D0/D1 的文档/合同摘要与实际文件一致，才可实现。若仍 offline_design_required、
D1 缺失、版本号仍是 vNext 占位、合同/协议未冻结，停止并报告精确缺项。
用户长期 Stage B/C 授权不能绕过这个开始门。不要自动修控制文件让自己获准。

目标：不改变已发布 V2.1 的原始字节、语义目录、引用、章节、质量和 Provider 收据，
新增产品自有的 immutable display generation，使每章展示真正窗内 PNG 和同一精确
时间的 seek target。所有产品调用走正常认证路由；不让 harness 私下解码补图。

按 P1 -> P2/P3 -> P4/P5 -> I1 自验证顺序连续推进。P1 成功并在原设计边界内时不要
每个子包停下来等用户。若允许子 Agent，P2/P3 写入范围分离，task_store/service
只能一个 owner 写；你负责集成。独立出门审查由之后的 Codex 负责。

P1：合成视频真实 decoder/PTS/像素/资源限制证明；独立期待值，不能替代 decoder。
P2：不可变 semantic/display objects、唯一 DB heads、持久 operation/预算、CAS、
取消与崩溃恢复。旧可变 semantic writer 必须接入唯一 head，不双权威。
P3：实际消费时 source receipt、只读精确 cache lease、expiry/clear/LRU 撤销、
同帧 PTS/PNG 和有界 worker。本地导入提前删除不变，不搜索/重下/延长 raw retention。
P4：认证 API、代际绑定的产品 UI、显式生成/取消/状态、真实 seek adapter。
P5：冻结的新旧版本 B6 bundle/seek/binding/publisher 分派，语义与展示分开闭合，
公开零正文/图像/路径/secret，旧冻结规则不变、历史包不改。

禁止：Provider/OCR/VLM/网络下载/Cookie/真实 BVID/用户 Chrome/历史私有媒体、
真实六源/新 child 授权/盲评/sentinel/B7/Stage C；禁止阈值放宽、任意重试、
章节重排/边界修改/自动加 evidenceId、重写已有 artifact 来让验收通过。
仅 D1 明确允许的本地合成媒体和自有 headless 测试可运行；不能把测试权限扩为可见候选。
cleanup-only 重试不得重新解码。丢失来源就诚实 unavailable。

遵守 01 的精确 shape、rational 时间、revocation/commit fence 和预算。
若 P1 证明资源隔离/精确时间不可实现，或需要新的公共合同/安全边界/留存/云预算变化，
停在设计纠偏，带最小实证；不可静默换算法、改预算或把缺项当 best effort。

每个 T01..T28 义务提供 case -> production owner -> 命令 -> 真实 exit -> 结果/证据。
用真实 API/service/store/decoder/B6 reader 组合；只有外部边界可替身。
负例检查 durable 状态、文件字节、计数、清理和稳定码，不只检查抛异常。
实现内循环只跑受影响测试；最后合并 Runtime/StageB/Extension 门各一次。
记录实际子进程 exit；不使用未启 pipefail 的管道掩盖错误；skip 不计通过。
不因基线已有测试多就声称新功能真实有效。截图在窗内不等于内容相关，独立盲评保留。

只改批准文件集；保留并发会话脏改动。apply_patch 手工编辑。若共享 owner 漂移，
先核对再合并，不能覆盖别人的工作或以新 hash 掩盖旧证明失效。
离线测试临时根/进程按所有权清理，不用广杀或前缀批量删除。
最终证据只含脱敏事实、命令退出码、source inventory、合同差异、T矩阵、
隐私清理和 handoff，最后生成 SHA-256 manifest 并重读校验，不称密码学签名。

完成后停在 GC-B6AE OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT。
报告 coordinate/completedInThisBatch/lastPassedGate/currentBlockingGate/
roadmapPosition/remainingWork/nextOwner/nextAuthorization/evidence。
当前长期坐标仍是 V3/V3-5.10/Stage B/B-6；不宣布 B6、Stage B 或 V3 PASS。
不要在实现结束后自行发起 fresh 六源或独立评审。
```
