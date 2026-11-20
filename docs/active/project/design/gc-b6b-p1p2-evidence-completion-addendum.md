# P1/P2 同批测试支持附录

2026-11-09。仅补现有R组行为证明及一个已实际复现的旧fixture形状，
不改变产品、公共合同、政策、原冻结03/04或验收门；不重开旧75义务。

## 1. 单文件附加范围

除当前三个测试/fixture外，拟增加唯一既有测试文件：
`services/local-runtime/tests/test_v3_b6ae_c_audio_lineage.py`。

仅允许为其中ASR Projection声明实际`credentialed_media_asr` route，并在
同一真实250ms音频血缘fixture层补subtitle route不平移的对应断言。
保留原250→1250ms、原segments不变、重复materialize不二次平移及其他
既有断言。禁止改生产guard、改原预期为0、全局字符串替换或删旧用例。

该文件原不在63路径中；执行前后须将其单独加入本次输入哈希范围，
明确“63母包路径+1测试支持文件”，不声称私有操作器原63清单覆盖了64。
操作器不需改源码；附加文件的before/after由Codex独立记录核对。

## 2. 依据与组合证明

原case实际独立运行：1 failed/55 deselected，7.23秒，原退出1；
返回0–1000ms而非原250–1250ms。收据SHA
`0beb3f3f3b7c1409959ea2f3283191ac1166efb81bd72488aba7acfc2e826435`，
日志SHA`0176d44f7f08d87866a3aab976d20a145036aa5108a2b6a25aa16bc106cf5e1e`。
无signal/timeout/source/helper漂移，原始日志摘要匹配，自有组清空。

非贡献者Lovelace submission`01a1bc63-0a27-79b3-8802-e50ab4eb46c7`
只读裁定：旧fixture遗漏route，生产未知route拒绝平移是正确边界；
修正fixture不改变原非零offset oracle。它已经使用真实ffmpeg
`-itsoffset 0.25`、容器观察和消费链，可组合证明非零时钟：

- 原250ms真实血缘：非零origin、ASR一次平移、重复读取不二次平移。
- 同fixture的subtitle route：即使存在非零audio origin仍不平移。
- 当前真实获取/字幕/ASR组合：实际路由、最终完整catalog全部时间锚，
  按生产canonical字段/排序重算hash并绑定head所指semantic generation。

当前DASH fixture实际origin为0，应如实保留；其注释没有生成偏移的命令，
不能要求它必为非零，也不能让该零值正控单独证明一次平移。
不为每个DASH输入再造非零媒体流程，不把组合证明称为单一跨进程证明。

## 3. 验证与权限

原writer仍为ClaudeCode；仅上述四个测试文件及本批证据可写。
Codex记录新增小集/旧lineage相关回归、原冻结三文件定向，稳定后串行
完整门。原完整门、资源上限、历史失败、独立收口与真实候选前置均保留。
不执行Provider/Cookie/公网/用户媒体/Chrome/child/review/B7/C，不安装。
实施前须在execution-control显式记录本附录和独立有界范围复核结果；
此文档本身不授权开始修改，不伪称产品验收通过。

## 4. 有界自验证委托提案

此前禁止writer执行验证，是为了先修复不可靠的私有记录器/隔离器并保持
单一重型操作通道。该工具现已由Codex持有并独立通过OP1-OP6；原限制
不能变成每个测试接线错误都必须人工式往返的永久流程。

拟在本附录范围复核及机器激活后，仅委托原ClaudeCode执行小集自验证：

- 工具源码仍由Codex唯一持有，三文件固定摘要不变；writer不得编辑或换工具。
- 只用已验`bd_run.mjs`，专属新鲜0700尝试根，原prepared Python、before-import
  隔离、1200秒上限、原exit/log/hash/组清理/七天留存均保留。
- 允许的pytest输入仅当前subtitle_source_proof、processing_handoff及附加
  audio_lineage三个文件，可用显式`-k`选定相关case；不可自行扩大命令。
- 每次源码稳定后才启动；命令终态前不得编辑受验源码、另启验证或执行
  app-import/smoke。每次尝试独立新根，失败不得删除或改写成成功。
- 最多三次这类debug尝试，针对同批明确接线缺陷迭代；仍红则交Codex
  集中根因裁决，不盲目循环或改生产/门槛。不是三次内必须放行。
  三次是本委托累计总额，启动即计次，失败/中断/准备失败均计入；不随
  修改、会话、重新派发或观察超时重置。
- 每次启动前记录精确argv（含-k）、尝试根、当前源码及工具摘要。
  前一尝试终态及清理未核实不得开始下一次；观察超时继续跟踪原尝试。
- 禁止writer执行完整Runtime、frontend/type/build、Stage B、真实候选或探针。
  Codex的串行完整门、实际原收据核对及非贡献者最终验收保持独立。
- Codex不并发运行任何产品验证，持续核实同一原CLI及实际尝试/receipt状态；
  工具不完整、未知退出、源码漂移、组清理未知均不能报告通过。

这是使用已证明工具的小集执行委托，不转交工具源码所有权，不新增外部
行为、模型/凭据路线或child授权。原63+1支持文件的before/after由操作器
原63清单与额外文件显式哈希合并核对，不能将一方遗漏静默忽略。
