# V100 后：区分审查 pin 与执行 pin，再准入双视频

状态：只读设计提案，尚无新的实施或运行准入。前驱是
[已消费的 V100](242-hpreview-v100-execution-closeout.json)，不能沿用其身份、资格、暂存构建、凭据或额度。
[strict 合成资格](../../evidence/v3_media_companion/v3-completion/hpreview-post-v99-strict-synthetic-20261210T083604Z/qualification.json)
已通过；若请求生成、发送与验证的绑定字节不变，不再发合成请求。

## 修正下一份封存计划

产品、Provider、字节格式、冻结合同、验收判据和预算全部不改。保持
`services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py` 的摘要在独立的源码审查、
定向测试证据和适用的资格输入中；不把该测试放入实时执行快照的 `sourcePins`。
不扩大执行闭包，不增加目录级例外，不要求把测试文件装到真实 Runtime。
如果正式快照校验仍有其他不匹配，停止而不是继续删 pin。

实跑 V100 只有 `prepared-hook / B6_CANDIDATE_PREPARE_FAILED`，未留具体异常；
独立的生产解析反证证明单一审查 pin 误入执行冻结足以拒绝，但不追认历史异常。

**防止再耗费真实额度：**在全新候选上、扣账前，用最终编译的扩展、精确合同包和生产闭包，
驱动 `validatePreviewSnapshotPins` 校验实际候选清单。对同一份输入做正对照和混入该测试 pin
的负对照；后者必须拒绝。任何新鲜冻结或实际候选字节发生变化，就须重做这项对照。
只读核查真实入口要求的规范绝对 bridge 路径、保留的真实 PTY、私有只读挂载和降权；
不得把工具 UI 显示的 TTY 配置当作子进程实际证据。

## 一次性后继批准边界

仅在新批准后修改下列已存在的准入所有者和其两份配套测试：

- `scripts/stage_b_b5_3/lib/preview_v79_successor.mjs`：绑定 V100 已消费的控制器退出、实际本地资格、准入扣账及清理证明；无产品终态就是无产品终态。
- `scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs` 和 `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs`：接纳一个全新 V100 后继，复用既有本地资格、只读挂载、PTY、顺序执行与收尾。
- `scripts/verify_v3_execution_control.py`、`scripts/verify_v3_stage_packet.py` 及两份控制/包清单：精确投影同一前驱、冻结摘要、资格和预算。
- `scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs` 和 `scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs`：定向覆盖错前驱、已消费身份、运行 pin 缺失、审查 pin 误用；既有序号不变。

离线无浏览器、Cookie、Provider 或真实媒体。正负对照和独立复核完成后，按原上限
一次新身份本地 Chromium 资格（同构建、断网、无 Cookie/Provider）；通过后按独立复核的
新计划和有效窗口，执行一次 order 5 完整视图 → order 6 核心视图。双视频仍最多一个自有静音
浏览器、一读 Cookie、两条公开元数据、每源八次请求；图谱仅 order 5 一次且计入八次。
不重试、不换路、不替换、不使用旧产物。提前提示可见操作和截图；交付同次中文 HTML、
C0–C4、脱敏截图、实际对账和归属清理证据，不签正式 Stage C/V3 PASS。
