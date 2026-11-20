# ClaudeCode GC-B6AE-C continuous offline closure

```text
在 Navia 主工作树执行一个集中离线补齐批次；不是独立审计者。
先读 AGENTS、execution-control、当前stage packet、完整V3主计划；再读
docs/active/project/design/gc-b6ae-i1-closure/00-packet.md、02-consolidated-findings.md、
03-case-file-command-manifest.json 和独立packet审查/manifest。
父合同是 contracts/gc-b6ae 的原冻结D1；不得修改任何冻结引用/字节。

启动前依次运行：
python3 scripts/verify_gc_b6ae_contracts.py
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
python3 scripts/verify_v3_delivery_plan.py
在本packet目录运行 sha256sum -c PAYLOAD_MANIFEST.sha256。
机器门必须为 GC-B6AE-C、owner ClaudeCode、implementationAllowed=true、
localSyntheticTestsAllowed=true、visibleActionAllowed=false，并绑定本packet
manifest摘要；不符立即停。03必须为approved_for_offline_implementation。

当前是P1..P5实现交回后I1 NO-GO的15组合并纠偏，不是仅补测试。
源码初始基线243项见01，验证未被并发更改，保留所有原有脏改动。
先补齐P1实际能力门和F1/F2所需生产owner；再闭F3正常UI+真实本地播放器，
最后F4完整v2生产/校验/捕获/权威/盲态/聚合/发布。可以内部委派不交叉文件，
但app.py/runtimeClient/runner等共享文件只能一个writer。重资源测试必须串行。

15组finding、28个T义务、26个product与21个acceptance语义义务均在03；
还包括ENCODING正文的大包/资源/官方派发强义务。每项记录实际生产owner、
正负case、观察事实和exit；已有有效测试可复用，但不要仅用自述或测试数证明。
F1务必修清理前提交/取消worker/持久恢复/配额零计费与reader撤销屏障。
F2务必修真实采集provenance，占位mar/page/representation/track摘要不能保留；
单位、WAV偏移、所有预算、实际pixel transform/库内容身份要走生产路径。
不准为了通过而把支持的真实门户路径全部改成unavailable；若真实能力无法实现，
给精确最小阻塞，不伪造替代路线或扩大合同。
F3务必修pending轮询/跨任务失效、展示图的实际seek操作及sent double窗口校验；
本地合成视频经真实播放器呈现像素证明T24，不新增未批准的公开收据字段。
F4务必把完整v2家族接入官方流程，按冻结DAG派生所有事实，不能复用v1整族
验证或给closure置true；失败尝试记账，完整大包/进程资源/PNG解码有界。

03列出的未来测试入口要先实现，不能缺文件/跳过后仍报完成。官方入口接线
离线测试可调用生产流程函数，仅替换OS/network/Provider边界并使用隔离合成身份；
禁止真实候选调用和真实child授权创建/消费。不得用fake decoder/事务/FD/
像素/播放器success替身证明本体。新测试须纳入相关suite或显式批末命令。
每包定向测试后继续，不逐文件停。稳定后按03命令串行一次全量门；保存真实
stdout/exit/失败/补跑事实。不要争抢主机，不自动安装依赖，不把全量失败改口径。

范围仅本地源代码、owned合成媒体、loopback Runtime、自有静音headless播放器。
禁止Cookie、历史私有源、Provider、公网、真实BVID、用户Chrome、候选、盲评、
sentinel、真实授权操作；禁止新下载/留存原媒体/副本换通过。
不改schema/protocol/质量阈值/8请求上限/分母/历史证据/机器权限。
不commit/push/reset/clean/revert。清理只针对精确owned路径与进程。

最终新证据目录见03；交付完整changed-file哈希、所有义务映射、命令exit、
隐私/cleanup及遗留项，最后manifest校验。完成报
GC-B6AE-C IMPLEMENTATION SUBMITTED / INDEPENDENT I1 REQUIRED。
任何未完成项用具体ID列出，报GC-B6AE-C INCOMPLETE，不用完成标题遮蔽缺口。
停回独立I1，不自动运行新六源或B7/C。每次停下附整个V3大纲和子阶段状态、
精确坐标、最后通过门、剩余工作、下一owner/权限/人类门及证据。
Codex会直接读此CLI，无需用户复制日志。
```
