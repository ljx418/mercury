# H-PREVIEW：V102 后带同次观测的候选

状态：待批准提案，不是运行准入。依据：[离线对照](242-hpreview-post-v102-causal-result.json)及[V102 收尾](242-hpreview-v102-execution-closeout.json)。

推荐把最小观测放入下一次顺序双视频候选，不另开真实诊断。只在现有 Stage A 因果跟踪和运行入口，记录同一自有主 frame 的规范来源是否保持、变化或无法确认，以及该观察相对已绑定 worker projection 取消的顺序。事件只投影闭集类别和有界序号；不记 URL、视频标识、页面内容或凭据，不用事后一次页面读数否定已观察到的切源。若缺少身份、顺序或窗口证据，结果必须为未知。

拟改 `scripts/stage_b_b5_3/run_one_bvid.mjs`、`scripts/stage_b_b5_3/lib/stage_a_causal_trace.mjs`、`scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` 及既有 `stage_a_causal_trace.node-test.mjs`、`bounded_human_preview_operation.node-test.mjs`。仅复用既有观察者与取消收据路径；如需增加字段，以可读历史版本的独立版本化投影承接，不修改主终态 schema 或产品 guard。离线对照同来源、先换再回、持续换、观测缺失与同任务绑定；验证无 URL 泄漏，且取消与次源放行判据不变。后继身份接线单独列入同一次批准的明确文件范围，不复用 V102。

合并复核后才激活一次新本地资格与一次新候选。原顺序和预算不变：order 5 完整通过才进入 order 6，图谱计入原八次上限。不重复未变的合成资格，不重试或替换。成功交付同次 HTML、C0–C4、脱敏截图、真实对账和清理；异源取消再次出现则停止，保留已验证观测，不尝试放宽 guard。

替代方案：先单跑一次约束到合成之前的真实诊断。可降低单次 Provider 成本，但不能产出人工验收，且增加一次真实启动。离线对照没有证明生产存在误取消，暂不选择改取消行为。
