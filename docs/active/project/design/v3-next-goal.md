# Goal：连续推进到 Stage C 完整人工预览验收

你是 Navia V3 的 Codex 交付负责人、生产集成人和唯一真实运行操作者。持续完成本目标内的计划对齐、必要离线修复、聚焦验证、集中独立审查、合规运行准备及实际人工预览交付。不要因普通测试、审查、文档或阶段内工作包向用户反复询问“是否继续”。

本目标的终点是：向用户交付一个新鲜、真实、可访问且有明确期限的 H-PREVIEW，完成 Stage C 约定的人工体验反馈收集，并给出逐项验收状态。**H-PREVIEW/用户反馈不是 Stage B、B6/B7、Stage C 正式出门或 V3 PASS。** 不得以测试数、源代码完成、单次预览或自动化分数替代相应签署。

## 当前续接（2026-12-13）

- **当前：[补充第 3 槽实际终态](gc-stage-c-visual-workspace/242-hpreview-order6-supplement-03-live-result.json)。** 已用 3/15。真实运行通过工作区、Runtime broker 和凭据输入；固定下载器观察到 1 次元数据发送、0 媒体发送，终态 pre_permit_transport_refused / http_failed。子进程退出、凭据释放、任务清理、命名空间清空、卸载和自有根删除已证；Provider、图谱、重试均为 0。退出 0 表示诊断与清理闭合，不是下载通过。http_failed 同时覆盖传输异常与非成功 HTTP；没有状态码，不推断 429，不原样重跑。两份控制恢复离线。双视频的准备见[关键路径](v3-dual-preview-delivery-critical-path.md)。
- **ClaudeCode 额度停机。** 双视频准入准备只读任务 `task_18383db2a2a0` 遇到 CLI 429，原 dispatch 已停止且终端退出。没有自动重试、切换账户或接管该任务；Codex 独立收尾第 3 槽。CLI 429 不代表项目 Provider 状态。

- **历史：补充第 3 槽离线纠偏。** [三文件登记](gc-stage-c-visual-workspace/242-hpreview-order6-supplement-03-offline-registration.json)与[工作卡](gc-stage-c-visual-workspace/242-hpreview-order6-supplement-03-browser-tree-workcard.md)已执行；实现 task_7f397508de4a 定向 44 通过、物理 1 跳过；独立 task_ee16cb38e844 对最终构建和计划 READY。具体运行结论见上方终态。

- **[补充第 2 槽实际终态](gc-stage-c-visual-workspace/242-hpreview-order6-supplement-02-live-result.json)。** 补充额度已扣 2/15，退出 1。公开身份 accepted、初次 Chromium 隔离与 Runtime ready 已证；工作区返回 isolation_unproved。该码同时覆盖工作区入口的浏览器树复核和 Cookie reader 抛错，不能从本次收据区分，也不能认定隔离失效。Cookie 读取尝试、broker、private claim、Provider、图谱、重试均零；媒体发送未观测。进程退出、命名空间清空、卸载和自有根删除已证。两份控制恢复零效果。不原样重跑，先离线对照这两个拒绝分支和 proc 检查边界。

- **历史：补充第 2 槽离线实现与准入。** 第 1 槽在整体截止前停于 workspace，原收据不足以区分各个读取前检查。第 2 槽不改导航、凭据读取或安全门，只增加封闭的 workspaceOutcome；ClaudeCode task_d33866866bdc 定向验证 39 通过、物理用例 1 跳过，独立复核 task_549a4dbe6d54 通过。实跑结论见上方终态；身份和扣账均不可重放。

- **[新增第 1 槽实际终态](gc-stage-c-visual-workspace/242-hpreview-order6-supplement-01-live-result.json)。** 补充额度已扣 1/15，退出 1。身份 accepted，Chromium 隔离与 Runtime ready 已证；停在 workspace，broker、Cookie 读取、private claim、Provider、图谱和重试均零，媒体发送次数未知。退出、隔离命名空间清空、卸载和自有根删除已证。两份控制恢复零效果；仅离线区分 workspace 谓词，未得因果证据前不动第 2 槽。

- **补充第 1 槽源码和计划已审，储存空间阻塞启动。** author task_8e9654e51879：定向 Node 33 通过、1 个物理 opt-in 跳过，独立 msg_7fab378fc7eb 对最终字节和计划 3a6e05c2 READY。WSL /tmp 约 8.61 GiB 可用，低于依赖复制前 9 GiB 的硬门；真实门保持离线，未扣账、未读取 Cookie。计划若在补足空间前超过 07:40:26 UTC，仅重签新计划绑定，不重跑仍匹配的定向内容和源码复核。

- **order 6 补充授权：[首批 5 次](v3-order6-five-additional-diagnostics-2026-12-13.json) + [再追加 10 次](v3-order6-ten-further-diagnostics-2026-12-13.json)。** 累计上限 15，历史扣账不复位；实际消耗以已持久化扣账与终态记录为准。保留零 Provider、零图谱、零原样重试；取证和清理闭合后不再消耗额度。

- **[Runtime claim 环境隔离纠偏](gc-stage-c-visual-workspace/242-hpreview-order6-runtime-claim-workcard.md)。** 已登记两文件离线范围。启动后环境清理是应保留的凭据隔离措施；late claim 改用启动时验证过的计划绑定，同时重验当前控制、计划和 v2 扣账。单次真实额度已消费，此包不启用重试。

- **[Runtime claim 定向结果](gc-stage-c-visual-workspace/242-hpreview-order6-runtime-claim-offline-result.json)。** node 定向 31 通过、1 个物理 opt-in 跳过，Python 与 Node 语法检查通过。组合 claim 在 launcher keys 被清空后仍接受正确绑定；计划或扣账漂移、撤销、过期、浏览器未绑定、错误身份及二次 claim 继续拒绝。非贡献者 task_e7fee9f138ea 对最终两文件摘要 0ad8144e、7ce0bc2f 宣告 READY。离线实现权限已关闭。真实证据仍缺：order 6 独立诊断 1/1 已消费，双视频前置未成立；保留根没有可靠的创建身份收据，不读取、不复用或盲删。

- **[公开投影真实后继终态](gc-stage-c-visual-workspace/242-hpreview-order6-public-view-projection-live-result.json)。** 单次授权已扣账，退出 1。公开身份 accepted；浏览器隔离、Runtime ready 及 broker 绑定通过，一次 Cookie 读取尝试、一次 private claim；Runtime 为 admission_refused，诊断为 null、发送计数未知，未证明到达媒体传输。浏览器侧 ownedProcessesClosed=false，监督器 ownedRootRemoved=false；不读、不复用或盲删保留根。Provider、图谱、重试均零。门已关闭，双视频未开始。下一步只做离线准入归因、清理归属证明及独立复核，不重跑这一槽。

- **[V3 一次性验收授权](v3-standing-acceptance-authorization-2026-12-13.json)。** 总范围已登记，现有实时执行门和扣账未变。ClaudeCode 优先接离线实现和正式验收盘点；Codex 负责实际准入、复核、实跑与交付。H-PREVIEW 先异步交付，继续推进正式验收材料；不会将自动化结果当人工签认。

- **[B6 正式候选工作卡](v3-formal-b6-candidate-next-workcard.md)。** 冻结六源和 rubric/prompt 摘要仍相符；历史机器与语义结果不替当前候选背书。历史候选 68 项绑定里 23 项与当前树不同，需按现行闭包所有者生成并复核新候选。历史 225 矩阵只作选例索引，不复用旧根或强制原样重跑；当前候选按实际影响选定向验证及必要资格。未消耗正式 B6 额度；机器正向后才可独立盲评和 sentinel，B7 独立复算后方可提交 Stage C 正式出门。

- **[公开 view 有界身份投影](gc-stage-c-visual-workspace/242-hpreview-order6-public-view-projection-workcard.md)。** 使用现有 scanner 增加独立公共输入模式，不改原账本模式；仅使合法但超出表示范围的无关数值不再中断读取。关键身份不允许使用不可用值，编码、语法、重复键保留守卫。四文件离线门已登记；本轮未发新请求。

- **有界投影定向验收完成，真实门尚未开启。** ClaudeCode `task_25fbabeca653`：冻结四文件的 order-6 定向 Node 套件 30 通过、1 个物理 opt-in 跳过；Python 语法检查通过。另跑的 transport 21、preview 130、资源 5 均通过；账本有一项未在此包归因，额外 S5 语义组合有三项非绿、原因未取证，不作为全量通过。非贡献者 `task_91d5b9b6d621` 确认解析、资格派发、单次扣账与终态五个生产/验证文件及一份测试字节 READY。全新计划 358 路径闭包已核验；真实运行还需计划独立准入审查。

- **[公开身份后继真实终态](gc-stage-c-visual-workspace/242-hpreview-order6-public-identity-live-result.json)。** `hpreview-o6-public-identity-live-20261213T045734Z` 已消费，退出 1。恢复既有固定 User-Agent 后，唯一公开查询仍在身份阶段拒绝，但新收据已缩小到 `json_refused`：HTTP 传输校验过关，未进入 API 状态、BVID 或分 P 校验。未保留正文，不能判断是语法/UTF-8、重复键、数字范围还是其他严格规则。Cookie、浏览器、Runtime、下载、Provider、重试全零；自有目录删除已证，不重跑。
- **两次同位置失败后的路线调整。** 停止在整包账本级 JSON 规则上反复花真实槽位。建议只对这个公开接口做有界投影：完整验证编码、JSON 语法和重复键，只让 BVID、分 P/计数、CID、时长及应用状态的数值语义影响身份。无关字段仅消费其合法 JSON token，不做不必要的安全整数或负零转换；关键字段仍按不变合同严格验证。保留现有 `parseStrictJson` 的其他调用者原样，只加窄入口；拒绝收据再细分编码/语法、重复键、关键值域等闭集状态，不保留任何正文、字段内容或路径。先用合成正反例证明这一差量，再决定是否值得新的真实准入；不原样重跑或重开已通过的本地资格。

- **[公开身份最小纠偏范围](gc-stage-c-visual-workspace/242-hpreview-order6-public-identity-correction.md)。** 归并三文件离线修复、正反例，以及条件成立后的全新单次准入；不修改已消费运行，不猜测放宽关键来源校验。

- **[单次真实 order 6 已消费](gc-stage-c-visual-workspace/242-hpreview-order6-shared-egress-live-result.json)。** `hpreview-o6-shared-egress-live-20261213T043444Z` 退出 1：固定公开 view 查询 1 次，HTTP 响应通过传输层要求后身份解析拒绝。Chrome、Runtime、Cookie 读取、租约、claim、真实媒体、Provider、图谱和重试均为零；实际传输发送数未观测，不填零。自有进程退出和目录删除已证明。未保留响应体，具体拒绝原因未知。此运行和授权不再使用。
- **真实取证下一缺口仅为身份获取。** 静态核对：既有 public view 调用带固定 User-Agent，新入口未沿用；新入口还将应用状态、整包 JSON 校验、BVID、分 P、CID、时长合并成 `identity_refused`。合成对照证明正常响应可过，不相关字段超安全整数、缺 `videos`、非零应用码均可落同一拒绝；都不能追认成这次真实失败原因。下一轮在限定源码内复用既有请求约定，分开投影闭合拒绝类，不保存正文或 Cookie，不放宽关键来源绑定。修正后才凭有效新准入执行一次，不原样重跑、不回到浏览器资格。

- **[共享出站离线收尾](gc-stage-c-visual-workspace/242-hpreview-order6-shared-egress-offline-result.json)。** 定向 21 通过、物理合成用例 1 跳过、独立复核通过。收据只从已绑定的传输事实分别报告元数据和媒体的受守卫 HTTPS 发送尝试，缺证为未知，独立于公开身份查询；不声称服务器已收到，也不覆盖所有 Runtime 出站。真实入口未启用。后继绑定实际启动与获准读取一次的 Cookie 文件，先单次 order 6 取证，才进入双视频和中文人工验收材料；不重跑已通过的本地组合资格。

- **[共享出站工作包](gc-stage-c-visual-workspace/242-hpreview-order6-shared-egress-workcard.md)。** 后续用户明确将本次 order 6 取证改为浏览器仅回环、Runtime 与固定下载器共享受控出站，采用应用级限制和实际请求对账。下方独占出站记录保留为历史论证，不再是本次准入的硬门。其他预算和限制不变，真实运行仍须绑定本次获准读取一次的 Cookie 文件。该决定不改变正式交付要求，不重开本地资格。

- **[真实 order 6 离线接线收尾](gc-stage-c-visual-workspace/242-hpreview-order6-real-transport-offline-result.json)。** 恢复 Goal 后验证了独占出站缺证时不扣账，以及浏览器隔离证明→Runtime `ready`→工作区→broker 的顺序；定向 18 通过、物理用例 1 跳过、独立复核通过。真实入口仍 `unarmed`，本轮无真实动作。已通过的本地组合资格不重跑。
- **[真实次源准入缺口](gc-stage-c-visual-workspace/242-hpreview-order6-real-egress-decision.md)。** 现有下载器继承 Runtime 网络命名空间，不具备独占出站；应用 HTTPS 守卫不能代替系统策略。等待可验证的专用出站机制和用户针对本次的 Cookie 输入授权，二者缺一不可。不采取宿主网络回退，不执行真实次源或双视频。

- **[本地组合资格实际 PASS](gc-stage-c-visual-workspace/242-hpreview-order6-runtime-ready-qualification-result.json)。** `hpreview-o6-runtime-ready-20261212T151307Z` 已消费，退出 0。一次 Chromium、一次 Runtime、正式 broker 一次与私有 claim 一次均在同一运行；实际 `ready` 收发、合成租约绑定/消费与释放、浏览器隔离和自有根删除全部已证明。未读用户 Cookie、未访问真实视频、未调用 Provider 或图谱；不重试、不重放。

- **[真实次源的下一份准入方案](gc-stage-c-visual-workspace/242-hpreview-order6-real-transport-next-admission.md)。** 真实入口仍 `unarmed`；已列明能改变修复去向的收据矩阵、最小接线、正式 broker 与凭据输入条件、一次 order 6 的外部效果上限。不默认沿用旧 Cookie 或授权，不先用 order 5 代替诊断。尚无真实运行及人工验收材料。

- **[Runtime 纠偏后的单次本地资格范围](gc-stage-c-visual-workspace/242-hpreview-order6-runtime-ready-qualification-proposal.md)。** 确认 358 个历史封存路径无缺失；将精确后继准入接线、定向反重放验证和条件成立后的一次本地合成启动合并申请。只离线设计，未激活任何额度。

- **[Runtime 启动握手离线纠偏](gc-stage-c-visual-workspace/242-hpreview-order6-runtime-startup-result.json)。** 已复现：无特权 WSL 命名空间只有 `lo`，IPv4 路由为空但 `/proc/net/route` 连表头也没有；旧检查误判为 `confinement_refused`，父侧只看到断链。新检查要求固定全表 rtnetlink 查询成功且精确返回 `[]`，不把空输出当通过，其余隔离要求不变。合成进程级验证 17/17：错监听器在 App 初始化前被拒，正确监听器由真实 App 发出绑定 `ready`，Node 接受后立即退出，不请求租约；两例退出和清理均已验证。五份源码与测试独立复核通过；原有 pytest 守卫授权不可用，未执行该子集，也未绕过。故障是离线复现，不反写已消费运行的未知原因。

- **[只读 fixture 后继的实际终态](gc-stage-c-visual-workspace/242-hpreview-order6-readonly-fixture-result.json)。** `hpreview-o6-readonly-fixture-20261212T130051Z` 已消费；单次 Chromium 实际启动，扩展 worker 和浏览器进程树隔离通过。Runtime 有一次启动尝试，但 Node 未接受 `ready`；正式租约、私有 claim、媒体、Provider、图谱和重试全零。新运行进程退出和自有根删除已证明；两份控制恢复离线、全零预算。离线纠偏用例 12/12，实际浏览器前置闭合，不能据此宣称组合资格或 H-PREVIEW 通过。不得重跑这次身份或使用已删除目录。

- **[只读 fixture 纠偏与后继准入](gc-stage-c-visual-workspace/242-hpreview-order6-readonly-fixture-correction.md)。** 首先是两文件零外部动作纠偏；后继资格必须使用扣账前验证过的最终封存形态，以及新的计划和独立扣账位置。设计已列出测试、证据和交付顺序，未激活任何权限。

- **[本地资格单次结果](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-local-qualification-result.json)。** `hpreview-o6-local-20261212T121051Z` 已扣账，退出 1，未通过组合资格。自有扩展 fixture 的 manifest 从只读快照按 `0555` 复制，仍与源一致；启动包装器未生成。离线用同一生产 fixture 构建器对照，`0555` 写入失败为 `EACCES`、可写副本正常提升已声明权限；原运行未保留具体异常。下一步只修本地资格的 fixture 写入边界：封存源保持只读，只允许写入自有副本的 manifest，在扣账前用最终封存形态验证实际构建器的正反例。单次授权不恢复，不原样重跑，不重跑 V108。真实 order 6 取证及双视频 H-PREVIEW 均未执行。

- **[次源外层控制器离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-controller-offline-result.md)。** Node 8/8、Runtime 旧回归 6/6、最终受影响 3/3，四份最终字节独立复核。Linux 回环监听器移交给命名空间外 Uvicorn 的合成本机探针已通过，Node/Python 继承通道也获本机证明。真实入口仍 `unarmed`；下一项是原生 Linux Chromium 的本地合成资格及正式 broker 的同次组合，不增加真实媒体、Cookie 或 Provider。

- **[次源外层操作接线工作卡](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-controller-workcard.md)。** 已缩小到同进程 Runtime 私有入口与正式 broker 控制器两条线，写入与测试范围分列。当前关键前置是同一进程租约互锁与浏览器实际网络阻断；本卡不激活写入或真实效果。

- **[次源私有诊断离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-diagnostic-offline-result.md)。** 五文件范围内的私有入口与可归因收据已完成，合并断网 85/85、最后差量 11/11、独立复核最终五份摘要。找到可不打开真实视频页的正式凭据 broker 路径；尚缺同一隔离 Runtime 的私有 Controller 接线和外层效果/清理证明。现无真实准入，不重跑 V108。

- **[次源单次取证准入提案](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-diagnostic-admission-proposal.md)。** 已核实当次来源身份与合法任务租约两个输入缺口，并列明操作接线、收据能区分的阶段、文件分工和用户的一次实质选择。无已批准的无浏览器凭据供应；若使用既有正式 broker，须明确计入一次隔离浏览器。当前仍是 `offline_design_required`，提案不激活任何执行额度。

- **[同次选流交接离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-selection-handoff-result.md)。** 两份获批测试合并断网 59/59，六个文件最终字节独立复核，外部动作全零。固定选流的赢家若依赖现投影未携带的排序字段，将在媒体发送前拒绝；真实 order 6 未取证。现缺受审查的单次私有操作入口及覆盖确切效果的新准入。只有能区分选流、传输、直取观察和 remux 并改变修复决定，才安排单次零 Provider 取证，不重跑 V108 或首源图谱。

- **[同次选流交接离线提案](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-selection-handoff-workcard.md)。** 已确认现有父进程只有事后 `communicate()`，不能冒充发送前的双向准入；提案复用同一冻结提取、真实父进程和正式任务所有者，补一次有界选流交接。若已有合法可信 pin，直接走原模式、不实施此提案。

- **[正式绑定离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-formal-binding-result.md)。** 三个生产所有者已接入，定向 32/32、最终差异 4/4，最终生产摘要经独立复核。退出、撤销和重复调用获离线证明；真实 order 6 的可信有序选流输入仍缺。优先复用同次提取，先核验候选再开放发送，不用合成选流或子进程自报代替准入。

- **[次源窄诊断前序离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-transport-result.md)。** 当时只完成传输层，原守卫合并 73/73，最终 API 差异 4/4，既有来源归因 12/12；正式生产所有者接入见上。不为诊断重跑 order 5 或图谱，尚无 HTML/C0–C4。

- **[V108 同次运行已关闭](gc-stage-c-visual-workspace/242-hpreview-v108-execution-closeout.json)。** 本地资格、真实预检、order 5 来源/产物/画面、图谱发布、布局拖动及重开均获证。order 6 已创建任务但来源资格被拒：`pending_proof / pending_proof_observation_absent`。完整 Provider 对账未获证；没有同次双视频 HTML，不重跑。runner 退出和清理已证明，双视频额度已消费，两份控制恢复 `offline_design_required`。

- **[V108 后继次源离线结果](gc-stage-c-visual-workspace/242-hpreview-post-v108-source-proof-offline-result.md)：仅修复归因。** 4 个预期失败转绿，另一个超时用例单独复核通过；Runtime 直取正控在隔离守卫处停下、未执行。V108 的实际分支仍未知。没有证实可用次源被误拒的机制，因此不重跑双视频，也不重复图谱或 strict 探针；后续以合法同源样本或更小的只到来源门的诊断作为下一证据点。

- **[次源资产与最小诊断决策](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-evidence-decision.md)。** 公开盘点未发现合格的同源本地样本；现有侧栏不能保证零 Provider，全视频下载器也显式允许下载和分片各 2 次重试，无缓存音频支路走的是另一条不等价路径。未开新执行门；有合法同源输入优先断网对照，否则一次 order 6 诊断须先具备经审查的独立零 Provider、零重试入口。

- **用户已确认无本地样本。** 固定工具断网对照证明四项可设为零，但 416 仍可在同一轮发起第二次请求。[精确离线工作卡](gc-stage-c-visual-workspace/242-hpreview-post-v108-order6-transport-workcard.md)保留已完成的五文件范围和退出门；不重放 V108。

- **[V107 后继合并工作包](gc-stage-c-visual-workspace/242-hpreview-post-v107-combined-admission-request.md)已按范围执行。** A/B 修订、独立复核、真实静态对照、本地资格及一次双视频已完成；本包没有剩余的真实运行额度。

- **[V107 首败和退出观测已离线分开](gc-stage-c-visual-workspace/242-hpreview-post-v107-ordering-and-successor.md)。** 同次来源收据经生产投影证明 Stage A authority 在创建 POST 前拒绝；独立资源监控因 runner 身份未知停观、未发送信号。产品拒绝细因和两个观测的精确时序仍未知。后继合并来源和进程两线的定向验证，静态准入前置，不重放 V107 或重复未变的 strict 资格。当前无活动真实准入。

- **[V107 同次运行已关闭](gc-stage-c-visual-workspace/242-hpreview-v107-execution-closeout.json)。** 真实候选未创建媒体任务；账本 Provider 0、完整对账未知，外层终态 `HPREVIEW_OPERATION_CLEANUP_FAILED`。已另作退出后精确清理，不覆写原收据；order 6 与交付未到，不重试。

- **[V106 图谱端点后继决策](gc-stage-c-visual-workspace/242-hpreview-after-v106-graph-endpoint-decision.md)。** 断网三路对照定位同断言端点规则及 strict 提示词缺口，仍不反推 V106 究竟是哪一种坏端点。推荐一次性重冻 narrow strict 提示词并按变更后的真实请求字节重新资格；这不是活动授权。

- **[V106 同次运行已关闭](gc-stage-c-visual-workspace/242-hpreview-v106-execution-closeout.json)。** 真实准入过关；order 5 来源、产物与画面获证，但图谱 scope_expansion / edge_endpoint 被拒，order 6 未启动。无同次桌面材料，不重试。

- **[V105 后继准入提案](gc-stage-c-visual-workspace/242-hpreview-after-v105-admission-request.md)。** 先统一测试审查与运行冻结的准入规则，在本地浏览器扣账前用最终候选验证同一生产静态检查；正式双视频另要求合格的真实退出和清理收据。本文不是活动授权。

- **[V105 本地资格通过，双视频未准入](gc-stage-c-visual-workspace/242-hpreview-v105-local-only-closeout.json)。** 两条 Python 冻结规则对同一测试摘要相互冲突；无测试摘要时可重建相同执行快照，但仍不能通过旧版 V76 清单检查。已关闭本次准入并清理，四个双视频扣账标记均不存在，无 Cookie、Provider、真实媒体或桌面交付。不得重放已消费本地资格；后继须让同一真实准入入口在任何浏览器扣账前验证两种清单的边界。

- **[来源资格的复用缺陷离线已修](gc-stage-c-visual-workspace/242-hpreview-post-v104-qualification-offline-result.json)。** 真实离线路径中，复用曾覆盖同任务五阶段记录；修改后保留既有记录、缺失仍缺失，不降资格。Runtime 两例修前失败、修后通过；Node 28/28，独立复核及实际离线快照通过。V104 的实际生产子阶段仍未知。下一步为[一次性后继接线和真实准入](gc-stage-c-visual-workspace/242-hpreview-after-v104-admission-request.md)，不复跑 V104。

- **[V104 同次运行已关闭](gc-stage-c-visual-workspace/242-hpreview-v104-execution-closeout.json)。** 未交付完整双视频人工材料；只认收尾与公开收据证明的同次事实，不重试。

- **[次源脱敏收据离线就绪](gc-stage-c-visual-workspace/242-hpreview-post-v103-secondary-offline-result.json)。** 定向断网 44/44、独立终审和实际候选闭包正负对照完成。未来只在同次任务绑定、次源已尝试、生产终态已观察且清理完成时写出闭集拒绝。V103 的历史原因仍未知，无人工验收材料。下一步为[一次性后继接线和真实准入](gc-stage-c-visual-workspace/242-hpreview-after-v103-admission-request.md)，不是重放 V103。

- **[V103 真实运行已关闭](gc-stage-c-visual-workspace/242-hpreview-v103-execution-closeout.json)。** Order 5 完整视图曾就绪，图谱已发布且拖动、重开有同次事实；order 6 已尝试但核心视图未就绪。只有通用终态码，次源首个拒绝未知。未交付 HTML 或 C0–C4 人工材料。先从现有次源错误投影定位缺口，不复跑 V103、不开真实探针，不改主路径或图谱合同。

- **[V103 后继离线就绪](gc-stage-c-visual-workspace/242-hpreview-post-v102-observed-offline-result.json)。** 断网定向 36/36，独立终审与实际候选快照正负对照完成。观测只说明 runner 自有主页面回调，不证明产品 guard 的标签页或浏览器因果。扩展构建与 V102 内容摘要相同；下一次须绑定全新挂载和有效准入。当前真实额度未打开，尚无预览。下一步为[单次真实准入](gc-stage-c-visual-workspace/242-hpreview-after-v102-admission-request.md)：同构建断网资格通过后一次顺序双视频，不复跑 V102。

- **[V102 切源对照已完成并独立复核](gc-stage-c-visual-workspace/242-hpreview-post-v102-causal-result.json)。** 来源所有者断网 65/65。真实监听器看到异源事件就取消一次，替身快照不一致与先切源再返回不会改变该判断。它没有可证的浏览器导航代次，不能安全放宽取消；V102 历史触发仍未知。后继仅建议把已有 runner 导航与 worker 观测合并为闭集证据，放在一次全新候选中采集，不增加独立真实探针、不复跑已消费的 V102。

- **[V102 后切源取消的因果对照](gc-stage-c-visual-workspace/242-hpreview-post-v102-source-change.md)。** 独立核验把触发路径定位到绑定标签页的 URL 更新和既有来源 guard。下一轮先区分真实切源、短暂导航和事件回执身份不一致，保留真实切源的精确一次取消。不要重跑 V102 或延长其授权。

- **[V102 已消费并关闭](gc-stage-c-visual-workspace/242-hpreview-v102-execution-closeout.json)：未交付人工预览。** 断网定向 23/23，最终实际闭包正负对照、本地资格与真实预检通过。Order 5 来源已取得资格，媒体任务在合成之前被取消；同次公开收据为 worker / projection / `source-changed` / `different-video`，未观察到该请求 2xx，实际视频变化触发者仍未知。账本 Provider 0，完整对账未知；未进入显示、图谱或 order 6，无桌面交付。自有根、暂存构建和凭据副本已删除，准入已关闭，不重跑。下一步只对照真实切源与迟到/错误页面身份回执，保留安全取消，不重做已通过的准入层。

- **[V101 后离线纠偏已完成并独立复核](gc-stage-c-visual-workspace/242-hpreview-post-v101-offline-result.json)。** 断网定向 13/13，公开 v6 源行四组稳定码正负对照和 14 项治理拒例通过。两份控制已恢复离线设计；未启动真实操作。下一步只处理[一次性后继准入申请](gc-stage-c-visual-workspace/242-hpreview-after-v101-admission-request.md)，不重复 V101 已通过的预检或未变的 strict 合成资格。

- **V101 后离线范围已登记。** [批准记录](gc-stage-c-visual-workspace/242-hpreview-post-v101-offline-approval.json)与[可复制交付 Goal](gc-stage-c-visual-workspace/242-hpreview-post-v101-delivery-goal.md)已落盘。执行时先完成精确离线接线，再连续做实现、定向验证和独立复核；当前尚未开启实现门或任何真实操作。

- **[V101 后首个失败点已完成离线只读定位](gc-stage-c-visual-workspace/242-hpreview-post-v101-first-failure.md)。** 焦点账本与冻结生产顺序把排障收窄到 order 5 显示后、正式图谱确认前；确认组合模式会丢失已取得的图谱入口拒绝类别，仍不能倒推 V101 的具体异常。下一工作包复用现有组合替身，先区分工作区、证据回跳交互、图谱入口和确认准备；不重做通过的预检、不改请求字节或图谱门槛。当前两份控制仍为离线设计，等精确范围登记后才实施。

- **[V101 已消费并关闭](gc-stage-c-visual-workspace/242-hpreview-v101-execution-closeout.json)：未交付人工预览。** Runtime 测试 pin 保留在审查，移出运行冻结；用最终实际字节验证 63 个执行 pin、99 个扩展文件与 39 个合同文件，带回该测试 pin 的负例被生产校验器拒绝。独立复核、一次断网同构建资格、真实 prepared-hook 与预检均通过；strict 字节未变，未重复合成。Order 5 来源、产物绑定和显示采集已证，但终态是 `B6_RUNNER_UNEXPECTED_FAILURE`；账本记录 3 次 Provider 请求，完整对账、图谱实际发送与失败根因未知。Order 6 未启动，无桌面报告，不重跑 V100/V101。自有资源与凭据副本已删除，两份控制恢复离线。下一步仅对照 order 5 显示完成到图谱释放/人机主路径的观测缺口；先用生产组合和替身定位，再选择最小后继方案。

- **[V100 已消费，候选准备后置校验未通过](gc-stage-c-visual-workspace/242-hpreview-v100-execution-closeout.json)。** B 段 strict 确认绑定实现、定向离线测试、一次纯合成资格（HTTP 200，工具/结构/证据校验和单次扣账闭合）及全新同构建本地 Chromium 资格均通过。唯一双视频额度已消费：`prepare` 通过，`prepared-hook / B6_CANDIDATE_PREPARE_FAILED` 后退出，未进入预检和 runner。order 5 / order 6、回跳、布局及桌面 HTML 均未验证。自有根、暂存构建和凭据已删除，两份控制恢复离线。
- **[下一次精确方案](gc-stage-c-visual-workspace/242-hpreview-post-v100-execution-pin-and-admission.md)：不改图谱、不重跑 V100。** 使用生产闭包解析与快照校验离线证实：r100 把 `services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py` 纳入执行冻结，但生产快照不包含 Runtime 测试文件；真实执行钩子的具体异常未留存。只在内存执行冻结去掉这一个测试 pin 后，63 个执行 pin、99 个构建文件和 39 个合同文件通过。保留该测试在审查与离线证明中；下次在任何真实扣账前，用最终候选实际闭包走相同生产快照校验，不靠扩建 harness 或调宽图谱规则。下一次真实候选须使用全新准入；若 strict 字节未变，不重复已通过的纯合成资格。

- **V99 已关闭：真实图谱响应未完成，布局未执行。** [收尾](gc-stage-c-visual-workspace/242-hpreview-v99-execution-closeout.json)绑定同构建资格、生产预检、order 5 来源/显示及图谱拒绝。公开失败为 `response_unpack / finish_incomplete`；生产解包只接受 `stop` 或 `tool_calls`，公开收据不证明实际结束枚举，不推定为 token 上限。账本 5 次 Provider 请求，完整请求对账未知；order 6 未启动，未交付中文 HTML、C0–C4 或截图。自有根、暂存构建及凭据已删除，两份控制离线，V99 额度已消费，不重跑。
- **[V99 离线归因](gc-stage-c-visual-workspace/242-hpreview-post-v99-finish-diagnosis.md)已完成。** 11 个生产函数合成对照证明不同结束原因被同一旧类别合并；实际 C3 序列化固定 12000，未明确设置 thinking。下一步优先补封闭诊断类别；显式关闭 thinking 是独立的请求字节变更候选，须审查与重做资格，不能当作历史根因或用旧准入执行。
- **当前接手点：[V99 后 A 段离线收尾](gc-stage-c-visual-workspace/242-hpreview-post-v99-finish-correction-result.md)完成。** Node 定向 364/364；使用已审查原守卫与 Runtime 虚拟环境的正式 Python 回归 17/17（含生产 worker 替身 HTTP）。守卫实际 verified，测试根退出后删除，外部动作零。两份控制收回至 `offline_design_required`；不重复 A 的已验证内容。
- **已执行的[B 段与条件准入方案](gc-stage-c-visual-workspace/242-hpreview-post-v99-strict-and-dual-decision.md)。** 二文件 strict 请求及确认绑定、一次无用户数据合成资格、同构建本地资格均完成；顺序双视频额度由上述 V100 收尾消费。原请求模式仍不是已证实的 V99 历史成因。下方 V98 修复描述是历史，不是当前待办。
- [V98 后两文件布局纠偏](gc-stage-c-visual-workspace/242-hpreview-post-v98-layout-offline-closeout.json)已按用户批准实现并独立复核，定向组合 174/174。组合预览只认一次绑定的拖动自动保存，重开核对同一节点的持久布局，取消/超时后不发迟到的释放动作。[后继准入范围](gc-stage-c-visual-workspace/242-hpreview-post-v98-successor-admission.md)已按用户批准接入序号 35；受影响 Node 合并 406/406，同构建本地资格与一次真实双视频均已执行。图谱提前拒绝，不能宣称布局修复已获真实验证。

- **2026-12-10：V98 图谱已真实发布，布局重开未证，未交付双视频。** [收尾](gc-stage-c-visual-workspace/242-hpreview-v98-execution-closeout.json)和[公开终态](../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T055113Z/preview-terminal.json)确认：同构建本地资格、真实预检、order 5 来源与产物绑定、显示、图谱发布与清理、节点拖动已观察到；布局重开未获证，order 6 未启动。账本观察到 3 次 Provider 请求，但图谱单独对账和完整请求数未获证，不能补写。原运行身份与额度已消费，自有根、暂存构建和图谱凭据已删除，两份控制均恢复离线。
- **下一步只修 C3 同节点重开证明。** 独立离线对照复现：默认缩放下拖动可产生 `(66.6667, 44.4444)`，Runtime 正确保存为 `(66.667, 44.444)`，现有脚本用保存前的 CSS 数值判定重新渲染，因而会误拒正确结果。V98 历史具体谓词仍未知。最小范围为 `lib/human_preview.mjs` 与其定向测试：绑定拖动节点 ID，先确认保存的同一节点确实移动，再等待该节点按同一布局摘要和持久坐标重开；拒绝未移动、错节点、错代次和未完成加载。补一条自带自动保存且延迟响应的对照，区分真正 CAS 冲突与验收脚本重复写入。保留 Runtime 坐标规则、CAS、图谱质量和预算，不重做传输，也不重跑已消费的 V98。既有 Node 布局对照 4/4、前端图谱组件 16/16；补充 Python 对照因隔离守卫未通过而未执行。

- **V98 运行前：order 5 私有许可通道已接线。** 密封启动器在来源、持久产物和共享计数已核验后，通过自有 Runtime 的继承套接字安装一次任务许可。浏览器确认与 Runtime 发送使用获准的图谱接收方摘要，原 MiniMax 合成摘要另行锁定；无公开许可 API，order 6 不继承。隔离应用与替身 HTTP 的 26 项定向验证通过；此后基于 [V97 后离线范围](gc-stage-c-visual-workspace/242-hpreview-after-v97-admission-scope-proposal.json)完成序号 34 的独立复核、同构建本地资格及上述已关闭的真实运行。

- **DeepSeek 严格工具单次合成资格已通过并关闭，Runtime 绑定与共享账本已获断网验证。** [资格收据](../evidence/v3_media_companion/v3-completion/hpreview-post-v97-deepseek-synthetic-20261209T142819Z/qualification.json)记录 POST 1、HTTP 200、投影及本地校验通过、传输关闭。[获准场景择优选路](gc-stage-c-visual-workspace/242-hpreview-post-v97-transport-capability-decision.md)的应用组合验证图谱可占第八次、不得发起第九次、撤销后零发送。剩下的是密封启动器把 order 5 的真实任务许可交给 Runtime 并对齐浏览器确认；不重做合成探测，不复用已关闭身份，不把断网组合当作真实 H-PREVIEW。

- **V97 已收尾：scoped-v8 已真实绑定，图谱仍在 wire 校验被拒。** [收尾与正向装载摘要](gc-stage-c-visual-workspace/242-hpreview-v97-execution-closeout.json) · [公开拒绝](../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T130616Z/graph-refusal.json)。本地资格、真实预检、order 5 来源、产物绑定和首路画面均通过；图谱未发布，order 6 未启动，未交付同次 HTML。公开收据只有阶段和类别，不能恢复具体字段或候选内容；历史公开投影按 v4 wire 形状审核细节，不证明 v8 的确切拒绝原因。自有根、快照和构建已删除，两份执行控制已关回离线。
- **停止原样重跑和试探性 wire 改写。** 已真实覆盖原对象、提示词重冻与四项节点行，仍在同一图谱合同门失败。[V97 后传输能力决策](gc-stage-c-visual-workspace/242-hpreview-post-v97-transport-capability-decision.md)核对了文档和生产发送 schema：同一接收方的强约束未获证明，备选严格端点也不能原样接收目前的 schema。先解决方言与接收方决策，再用零真实用户数据的合成资格检验；不放宽本地质量或发布门，局部核心演示不冒充完整 H-PREVIEW。

- **方案 B 已按用户批准完成离线实现及重冻。** [用户决定](gc-stage-c-visual-workspace/242-hpreview-post-v96-node-rows-user-decision.json) · [scoped-v8 冻结](../contracts/gc-c3-concept-graph-scoped-v8/freeze.json) · [离线收尾与复核摘要](gc-stage-c-visual-workspace/242-hpreview-post-v96-node-rows-offline-closeout.json)。保留 12 个原产品/候选 schema 字节、锁定 Provider/模型、质量与预算。新格式完整校验再无损展开；坏行整图拒绝，无 staging 或最终图谱文件；不合格传输在发现和生成入口统一为既有码且零发送。断网生产路由合并验证 79/79，独立复核通过。Runtime 仍默认 scoped-v6；scoped-v8 仅由新候选显式装载，原 V96 入口及身份不可复用。

- **V96 已收尾：合成恢复，重冻后的图谱仍被原有结构校验拒绝。** [V96 收尾](gc-stage-c-visual-workspace/242-hpreview-v96-execution-closeout.json)和[图谱拒绝](../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T114642Z/graph-refusal.json)证明同构建资格、真实预检、order 5 来源、合成产物绑定和首路画面采集已完成。图谱的 `assertions[].nodes[]` 出现 1 项多余属性和 4 项必填属性缺失的校验记录；实际键名及对应节点未知。未发布图谱，未启动 order 6，未交付同次 HTML。已验证退出、清理与两份离线执行控制；V96 身份已消费。
- **下一步集中处理图谱输出结构，不再重跑浏览器或单改提示词碰运气。** 用合成反例对照生产请求序列化、Provider 工具结构约束与本地 schema；只有实证明确改变了失败机制并按需独立冻结新范围，才重新申请准入。保留本地来源、证据、语义、预算、顺序和验收标准，不对坏候选补造字段或发布。
- **V96 因果定位：** 公开拒绝收据不含模型身份，但经运行计划、委托确认守卫、Runtime 接收方重验和 scoped-v6 分支映射，确定为 MiniMax 指导式工具调用。生产序列化、响应提取、解码及最终候选校验的 24 个合成对照全通过，不能当作线上强约束验证。[集中决策稿](gc-stage-c-visual-workspace/242-hpreview-post-v96-structured-output-decision.md)保留关于同端点强约束和备选接收方的证据与取舍；不得跳过图谱、不自动替换接收方、不复用 V96。

- **V95 已收尾：order 5 首次合成收到上游 HTTP 429。** [运行收尾](gc-stage-c-visual-workspace/242-hpreview-v95-execution-closeout.json)确认同构建的本地资格、真实预检和 order 5 来源证明通过；合成未发布，图谱未发起，order 6 未启动，中文 HTML 和截图未交付。自有根与暂存构建已清理，两份执行控制已恢复离线。该结果不验证图谱提示词在真实 Provider 上的效果，也不说明 429 何时、因何恢复。
- **图谱提示词重冻已完成，不再改动。** [用户决定](gc-stage-c-visual-workspace/242-hpreview-v95-prompt-refreeze-user-decision.json)仅批准图谱提示词；Runtime scoped-v6 和操作 scoped-v7 保留相同 schema、Provider、预算和门限。生产 Runtime 装载和两种请求序列化对照确认只有系统提示词变化。等待同一锁定 Provider 有新的可用信号，再凭全新身份在有效授权范围内继续：资格、order 5 完整视图（含图谱和布局）、order 6 核心视图、同次中文 HTML/C0–C4 及脱敏截图。不立即重复同一失败，也不换模型或凭据。

- **V94 历史：浏览器收尾通过，图谱结构被拒。** [V94 收尾](gc-stage-c-visual-workspace/242-hpreview-v94-execution-closeout.json)证明真实握手、来源、产物绑定和画面采集通过，且浏览器自然关闭。已验明公开 wire 拒绝是断言组多余/缺键和节点缺键，具体键仍未知。该次失败触发了 V95 的提示词重冻，不应对同一结构拒绝追加未验证的修正。

- **最新 V93：真实握手通过，order 5 在图谱 wire schema 被拒。** [V93 收尾](gc-stage-c-visual-workspace/242-hpreview-v93-execution-closeout.json)证明来源、产物绑定和画面采集通过；图谱未发布，order 6 未启动。另有浏览器进程观察中断，不能仅凭两份收据推断先后。回收自有根与构建，动态权限已回到离线。下一步合并修复已离线复现的浏览器关闭竞态，以及图谱结构拒绝摘要在收尾丢失的问题。保留冻结请求、schema 和预算，不重跑旧身份。

- **最新 V92：本地资格通过，双视频控制器在扣账前退出。** [V92 收尾](gc-stage-c-visual-workspace/242-hpreview-v92-execution-closeout.json)保留实际控制器终态；四个双视频扣账标记均不存在，预检和两路视频均未启动，源根和构建已删除。只读对照复现了路径大小写对应的挂载拒绝，原操作的终态错误码未留存。后继在一个私有命名空间里同时从规范工作路径派生挂载目标与受控 PTY 的绝对入口，并用全新身份执行。

- **最新 V91：范围握手通过，资格事实握手再次超时。** [V91 收尾](gc-stage-c-visual-workspace/242-hpreview-v91-execution-closeout.json)证明同构建本地观察通过；双视频尚未启动，清理闭合。实际延迟成因仍未知。后继改为启动前核验关闭的历史证据，在同一个预检子进程的发送检查中实时复验当前控制、授权、账本、挂载、接收方和时限；不改 5 秒硬超时，不把预检缓存复用到正式 runner。

- **V90：预检事实握手与来源证明通过，worker 随后因 source-changed 取消任务。** [V90 收尾](gc-stage-c-visual-workspace/242-hpreview-v90-execution-closeout.json)区分取消观察和后续浏览器停止，不把两者混作因果。Order 5 未合成，Provider 0，order 6 未启动；自有资源已清理。URL 变更的封闭分类已接入，但 V91 未进入该产品路径，不能宣称取消原因已被真实运行验证。

- **最新 V89：断网浏览器观察通过，真实双视频停在资格事实握手。** [V89 收尾](gc-stage-c-visual-workspace/242-hpreview-v89-execution-closeout.json)绑定正向本地观察、预检负例及清理。范围握手已接受，资格事实记录 `preflight.factsReceiverTimeout` 与 `preflight.factsSenderDeadline`，两源均未进入；根与构建清理已核验。下一步只整改握手内重复证明 I/O，保留 5 秒硬超时、两道发送检查和接收端晚读拒绝。浏览器本地修复不再重做，也不复用 V89 已消费身份。

- **V88 断网诊断进一步定位到子进程参数不同。** [本地收尾](gc-stage-c-visual-workspace/242-hpreview-v88-local-observer-closeout.json)的签名观察为 `descendant_launch_args_changed`，确认旧规则把另一个直接子进程计作主候选，不等于第二个浏览器启动。浏览器/扩展确实就绪；双视频从未激活，清理和原期限已核验。对照发现产品和监督器的 Chromium argv 解析不一致；已统一到既有解析器，并验证重写的进程标题不会损坏同一主进程的绑定或隐藏子进程类型及 headless 标志。是否解释真实 V88 仍须由断网同入口确认。

- **V87-R1 断网实测定位到启动候选歧义。** [本地收尾](gc-stage-c-visual-workspace/242-hpreview-v87r1-local-observer-closeout.json)记录生产观察器在浏览器启动尚未完成时拒绝 `multiple_main_candidates`；浏览器、扩展就绪及删除事实都单独成立。V87 只消费本地资格，未激活双视频。修正后只合并直接父子、argv 相同、身份和父关系复验通过的派生项，仍拒绝独立候选或参数漂移。下一次真实双视频必须绑定同一构建的正向本地观察收据。

- **最新 V86：主浏览器身份启动回归，已清理。** [真实收尾](gc-stage-c-visual-workspace/242-hpreview-v86-execution-closeout.json)证明本地资格通过、真实预检通过且可见浏览器已建立，但主 Chromium 身份未获批准，order 5 未进入 Runtime 或媒体处理、Provider 请求记录 0，order 6 未启动。原运行自动清理、构建删除和治理关闭均已核验。先用无网络的本地资格驱动同一个生产监督器，复现并区分真实启动期的主进程、短命子进程和拒绝条件。没有正向本地证据之前不启动新的双视频候选。

- **最新 V85：浏览器进程观测中断，未交付。** [真实收尾](gc-stage-c-visual-workspace/242-hpreview-v85-execution-closeout.json)记录本地资格通过、order 5 来源与产物绑定及显示采集通过；随后监督器收到 `browser_proc_entry_missing`，向已核验 runner 发 SIGTERM，order 6 未启动。原收据没有证明自动删除；[补充清理](gc-stage-c-visual-workspace/242-hpreview-v85-supplemental-disposal.json)证明已在原期限内删除精确自有根与暂存构建，两份控制关闭。无法从旧收据判断是主浏览器退出还是短命子进程干扰扫描。后续保持原期限和通过判据，离线确认主进程身份与短命子进程分离后再评估新候选。

- **最新 V84：order 5 证据回跳拒绝，order 6 未启动。** [公开收尾](gc-stage-c-visual-workspace/242-hpreview-v84-execution-closeout.json)证明本地资格通过、双视频启动后 order 5 完成来源和产物绑定并进入显示，runner 在 C2 拒绝后自然非零退出，自有资源已清理。V83 的浏览器观测停止未复现；C2 具体谓词仍未知，不读取旧私有数据、不重跑未改变的失败路径。下轮只完成回跳封闭归因和新候选准入，再按同次双视频交付。

- **最新 V83：真实预检通过，order 5 到达显示；浏览器观测失效后按规则停止。** [运行收尾](gc-stage-c-visual-workspace/242-hpreview-v83-execution.md)记录本地及双视频扣账、归属和清理；order 6 未启动。已定向纠正单次不可判定样本，继续沿用 12 小时授权用新候选验证，不改产品门槛。

- **最新授权（2026-12-09）：12 小时内沿用一次授权，不逐次请示。** [决定原件](gc-stage-c-visual-workspace/242-hpreview-standing-user-direction-2026-12-09.json)与两份控制互绑；按北京时间 13:11:03 至次日 01:11:03，适用于当前 H-PREVIEW 的纠偏、重试和验证。用户不新增累计次数或资源配额。每次仍使用新身份、验证上次清理并遵守产品单次请求和处置边界；不能重开已消费记录。下一步先把资格结束、审查和双视频身份时刻作为一个计划验证，再推进真实验收，不因内部接线反复向用户申请。

- **最新 V82：本地资格实际通过，双视频未获准入。** [收尾](gc-stage-c-visual-workspace/242-hpreview-v82-execution.md)：独立复核发现预先绑定的双视频身份时刻早于本地资格收据，导致准备时间无法同时满足两端约束。仅本地槽位消费；双视频扣账、两个源、Cookie 内容和 Provider 均为 0；候选构建及本地浏览器自有资源已清理，两份控制关闭。不要重签已消费意图，也不要把此次结果归因于握手或产品质量。

- **最新 2026-12-09：V81 本地资格通过，真实双视频因事实接收超时关闭。** [实际运行收尾](gc-stage-c-visual-workspace/242-hpreview-v81-execution.md)记录两项额度均消费；范围握手通过，资格事实超时、父端发送失败，两个视频均未进入；无真实 Provider 请求记录、无 C0–C4、HTML 或截图，清理闭合。禁止重跑已消费运行。
- **V81 后继已完成双守卫断网整链对照，保留 5 秒预检硬超时。** [计时与实现记录](gc-stage-c-visual-workspace/242-hpreview-after-v81-facts-timing.md)记录三个未插桩正控上界 1.49–3.89 秒、一次实际子进程接受 1.76 秒，以及撤权、错扣账、坏事实、双守卫超时和子端晚处理的拒绝与清理。5 秒不是产品性能门槛；下一步走新鲜运行准入，不继续性能微调。真实额度未恢复。
- **V81 后继 ordinal 18 离线接线已通过定向验证和独立复核。** [同一工作卡](gc-stage-c-visual-workspace/242-hpreview-after-v81-facts-timing.md#最小后继工作卡离线已实现不是授权)记录 Node 16/16、Python 14/14 和真实关闭态入口拒绝。当前只剩一次真实运行准入：绑定新身份、当前构建和运行窗口，先通过本地资格再顺序运行 order 5 / order 6。不得复用 V81 额度，也不再重复性能或通用预检。

- **V80 已消费并关闭：本地资格通过，真实双视频停在生产预检。** [运行与收尾](gc-stage-c-visual-workspace/242-hpreview-v80-execution.md)记录 IPC 范围已接受，子进程在 prerequisites 退出 1，仅公开 `preflight.unhandled`；order 5/6 都未进入，无人工预览。两个本次额度均已消费，两份控制已关闭。下一步离线定位前置失败，不重跑本次运行。
- **V80 后继精确离线范围已登记。** [因果工作包](gc-stage-c-visual-workspace/242-hpreview-v80-preflight-causal-workpack.md)用真实预检 IPC 复现了同一种公开失败，确认范围握手后第二轮可能失败，但不推定 V80 的实际触发者。[范围原件](gc-stage-c-visual-workspace/242-hpreview-v80-preflight-offline-scope.json)保持原摘要，由 Execution Control 记录本次方案 B（必要时退回 A）的离线授权；无新真实运行。
- **实际 Provider HTTP 429 的单次延后处理。** 若本阶段记录到真实上游 HTTP 429，停止该请求链，最早北京时间 2026-12-09 04:00（UTC 2026-12-08 20:00）才考虑重新尝试一次；仍使用锁定 Provider 和未消费的有效准入，不复用旧身份、不做探测轮询。间隔内继续可做的离线工作。此条不表示已经发生 429，也不为 V80 或其他已经关闭的运行增加额度。

### V80 后继接续门

- 断网合并门通过 12/12：真实预检子进程的两次 IPC 闭合；正控仅访问两个环回替身；事实非法、第二次守卫撤权、超过 5 秒、以及成功收取事实后的独立前置异常各有不同结果。退出与阶段临时根均验证；不含真实浏览器、Cookie、Provider 或视频。另有此前的定向回归 16/16、最终写入器安全属性回归 3/3。独立复核确认两次判定和时限不变，并指出新准入及真实布局计时仍缺失。约 0.1 ms 是合成守卫计时，不是当前真实绑定与账本布局的耗时，不得用来放行。
- 下一次运行不得用新时间重签旧 V80 计划。当前站立准入的 ordinal 16 绑定 V79 公开终态、V80 专属意图和两项已消费槽位。后继单次工作包需绑定 V80 的公开预检及控制器终态、当前源码与全新构建，以及独立的本地/双视频身份和真实账本。先用现有入口做离线正控与旧槽位/错前驱反控，并用实际候选布局测两次守卫的总耗时。若现有入口不能接纳新身份，只开放最小准入绑定修正，不新增 harness 或改变 C0–C4、时限、预算。
- **后继范围已批准并登记。** [工作卡](gc-stage-c-visual-workspace/242-hpreview-after-v80-admission.md)及[零外部动作九文件范围](gc-stage-c-visual-workspace/242-hpreview-after-v80-admission-scope-proposal.json)绑定摘要 `5892992f89e0d9ab34592e87ef7510c82d910d947dd91835faacaa00c61a4131`。用户已同意在准入通过后执行原有范围的一次本地资格和一次条件式双视频。真实门未激活，各项外部动作仍为 0。
- 只有同一构建取得新准入、本地资格通过且清理闭合，才按 order 5 完整视图（含图谱）→ order 6 核心视图执行，向用户交付同次中文 HTML、脱敏截图与 C0–C4。当前两源均未执行，无人工验收链接。

- **V79 已消费并清理，未交付人工预览。** 新本地资格通过；真实 order 5 通过映射、来源、产物绑定和画面采集，在证据跳转 `B6_PREVIEW_SEEK_BLOCKED` 停止，order 6 未启动。当前改做 [V79 跳转因果排障](gc-stage-c-visual-workspace/242-hpreview-v79-seek-closeout.md)，不重跑、不得读取已清理数据。现有 standing 本地 2/2 和双视频 2/2 均已消费，两份控制已关闭。
- **V79 四文件修复已实施，最终离线验收未通过。** [离线工作包](gc-stage-c-visual-workspace/242-hpreview-v79-seek-offline-workpack.md)记录真实组合回归 32 通过、1 失败：同一分 P 的播放器在跳转后被替换时，未接收跳转的新元素仍可能被误报为定位成功。当前不开放真实运行。将[播放器连续性与 V79 后继准入](gc-stage-c-visual-workspace/242-hpreview-post-v79-continuity-and-admission.md)按一个离线工作包复核；接续使用 [中文长程 Goal](v3-hpreview-next-copyable-goal.md)。
- **后继双线离线范围已登记并实施。** [实施与验证](gc-stage-c-visual-workspace/242-hpreview-post-v79-continuity-and-admission.md)记录 A 线最终 C2 回归与断网构建，及 B 线资格、账本和实际派发的定向验证。当前外部动作预算仍为零；未取得新构建的真实资格或真实双视频结果。
- **后继联合准入已批准但逾期未启动。** [申请单与收尾](gc-stage-c-visual-workspace/242-hpreview-post-v79-execution-application.md)记录本次恢复已晚于两项最晚启动时间。实际账本无本次消费，申请专属构建已清理，两份控制仍离线。不重用过期身份、期限或目录。不为本次过期重做 C2 修复或通用预检。

- **V78 已消费并清理，未交付人工预览。** Order 5 在缓存绑定前的映射证明处失败，具体谓词仍未知；order 6 未启动。启动与交付接线、真实的本地 Chromium 资格不重验。
- 用户批准的映射独立 15 秒离线试行已通过：两条六分钟真实本地证明和缓存绑定分别余 2.91 / 4.41 秒。停止性能微调；V78 历史谓词仍未知。当前实质阻塞转为生产入口只认首个双视频槽位；下一步是落实[精确 V78 后继准入工作包](gc-stage-c-visual-workspace/242-hpreview-v79-offline-readiness.md)，不是重跑浏览器资格。
- 真实门关闭；本地资格 1/2、双视频 1/2 已用。不得借用旧身份、旧私有数据或再次启动同条件候选。

## 历史续接（2026-12-07）

- **当前：V76 已关闭（共享第 18 次）。** 实际 order 5 来源、产物绑定与显示采集通过；图谱拒绝 `CONCEPT_GRAPH_INVALID`，具体校验谓词未知，图谱和本机清理已闭合。Order 6 未启动，无同次 HTML、截图或人工验收。先离线补图谱原因的终态留证，并区分正常 teardown 和浏览器丢失；不重复通用预检，不重放 V76。见 [V76 收尾](gc-stage-c-visual-workspace/242-hpreview-v76-closeout.md)。
- **V74 已关闭（共享第 15 次）。** 预检、映射与回调已到达，但主视频在来源权威核验时报取消，观测到同任务的扩展 worker 取消请求与 HTTP 2xx，具体触发者仍未知。无合成、图谱或 order 6；正式清理已闭合。见 [V74 收尾](gc-stage-c-visual-workspace/242-hpreview-v74-closeout.md)。剩余工作先区分扩展 worker 内的真实取消入口，不重试这次候选；旧条目保留为历史。
- **V73 已关闭（共享第 14 次）。** 真实 order 5 来源证明、产物绑定及显示捕获已通过；在图谱等待期间中断，业务终态及清理未知。order 6 未启动，没有完整桌面交付。自动清理原结果未改写，本次确切自有根已在原截止内补删。见 [V73 收尾](gc-stage-c-visual-workspace/242-hpreview-v73-closeout.md)。后续只做离线因果区分，不重试本次运行。
- **V73 后续离线修正已完成。** [监督器复核与验证](gc-stage-c-visual-workspace/242-hpreview-v73-supervision-offline-result.json)覆盖一次受限重观察、runner 身份漂移禁止发信号、与公开终态绑定的首次停止取证。当前没有新真实运行准入；不得把已修的观察竞态推定为 V73 根因。
- **下一次预览只做完离线核对。** [post-V73 单次候选提案](gc-stage-c-visual-workspace/242-hpreview-post-v73-offline-admission-proposal.json)绑定已消费的 V73、独立本机删除收据、修正后的 769 文件闭包和原 99 文件构建；不复用 V73 的运行身份或私有产物。真实门仍关闭，提案本身不是运行授权。
- **V72 已关闭（共享第 13 次）。** 原守卫下的两个六分钟合成对照在缓存绑定后分别余 1971 / 1678 ms，限额未变；V66 浏览器等价已绑定，真实启动通过预检和浏览器身份校验。真实 order 5 在来源证明前被取消，发起者未知；order 6 未进入，无 C0–C4 HTML 或截图。收尾删除已证实，授权已消费。当前以 [V72 收尾与取消取证](gc-stage-c-visual-workspace/242-hpreview-v72-closeout-and-cancellation-triage.md) 为准；下列条目保留 V71 及更早历史。
- **下一次候选仅有离线提案，不得启动。** [单次准入提案](gc-stage-c-visual-workspace/242-hpreview-post-v72-offline-admission-proposal.json)绑定取消取证、通过只读挂载校验的原 99 文件构建与 769 文件闭包，以及独立复算的 V66 runner 等价。无已知取消修复、无新身份、无新申领；正式入口仍返回 `HPREVIEW_OPERATION_GATE_CLOSED`。只需就这个单次范围作一次决策，不能把现有通用权限或 V72 收据当作新准入。
- **原守卫已跑通；真实预览仍未就绪。** 生成媒体的短正控和定向负例覆盖已执行；六分钟有声样本可复现原 10 秒映射预算耗尽，末尾局部优化未消除整链超时，试验源码已撤下。浏览器现有资格的边界等价已独立验证，但尚未接入准入。下一步围绕证明整链的性能裕度，不再反复预检或同条件实跑。见 [受守卫验证与预算定位](gc-stage-c-visual-workspace/242-hpreview-guarded-mapping-budget-triage.md)。
- **V71 后离线归因已实现**：来源链区分产物读取、映射计算、缓存绑定异常和缓存明确拒绝；浏览器监视区分 `/proc` 缺失、不可读和已观察到的身份不符。独立采集模块四条负例通过；受守卫的生成媒体组合在收集前拒绝，暂不能证明真实映射已恢复。不重跑 V71，不解除来源门。详细见 [V71 后续](gc-stage-c-visual-workspace/242-hpreview-v71-closeout-and-source-proof-followup.md)。
- **V71 已关闭（共享第 12 次）**。正式 PTY 启动通过密封预检；order 5 媒体任务已到 `ready`，但来源映射证明及缓存溯源未闭合。未合成、未执行 order 6、无截图或 HTML。账本记录 Provider 为 0，端到端请求总数仍未知。自有浏览器和临时根已清理，授权已消费。详见 [V71 收尾和最小因果工作包](gc-stage-c-visual-workspace/242-hpreview-v71-closeout-and-source-proof-followup.md)。下阶段不重做已通过的预检；先区分 finalizer 与 cache binder 失败，再独立区分浏览器身份不符与进程观察丢失。当前动态门控离线，重复失败不以同条件候选换归因。
- 两次获准启动均已消费。共享第 9 次：[同一锁定 Provider 中性诊断](../evidence/v3_media_companion/v3-completion/hpreview-synthesis-neutral-20261207T041500Z.json)仅发一请求，HTTP 200 且响应有效，子进程和目录均已清理。
- 共享第 10 次：全新双视频候选 `gc-b6b-20261207T042000Z` [预检失败](../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T042000Z/preflight-failure.json)，故障点为 `metadata.previewScope`，没有进入任一视频、没有截图或产品终态。公开收据不区分发送端拒绝、接收校验失败或 IPC 超时，具体子因保持 UNKNOWN。[控制器收尾](../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261207T042000Z/controller-exit.json)证明退出 1、自有根消失。
- 执行控制和 Stage Packet 已回到 `offline_design_required`；不重试、不复用身份或旧根。后续离线验证应驱动真实密封父子组合，并单独留存握手阶段的封闭错误类别；不要重复基础 Provider 或浏览器资格。H-PREVIEW 及 C0–C4 尚未验收，不宣布 Stage C 或 V3 PASS。
- 密封握手复现已完成：`node --test --test-name-pattern='sealed preflight scope IPC' scripts/stage_b_b5_3/test/real_branches.node-test.mjs`。同一新快照的正控仅访问两个本地替身；父进程在收到请求后拒发、子进程拒收错误计划摘要、IPC 断开、连接保持但超时四个负例的独立过程证据均成立，且全部在元数据、Runtime、浏览器前停止。四例的现行公开失败投影完全相同。历史子因仍为 UNKNOWN；下一步最小改动是分别投影父侧拒发与子侧接收结果的封闭枚举，不记录消息载荷或放松绑定。
- 上述同形投影属于旧 v1。新的 v2 已分别记录父侧动作和子侧观察，四个分支的公开投影可区分；这不证明历史故障已修复。见[新鲜双视频准入草案](gc-stage-c-visual-workspace/242-hpreview-fresh-admission-after-scope-ipc.md)。真实运行仍关闭。
- 单次取证的[离线接入记录](gc-stage-c-visual-workspace/242-hpreview-attribution-offline-draft.json)已绑定公开前序、拟议新身份和未申领的 ordinal 8。生产申领器只在临时库演练。下一步集中处理正式 profile、新鲜 Provider 准入证据和一次真实运行授权；不把草案当成启动开关。
- 完整预览的 [V70 单次准入准备](gc-stage-c-visual-workspace/242-hpreview-v70-single-admission.md)已接入并验证：Node/Python 接受合规隔离测试对象、缺批准或执行控制独立绑定则拒绝、同一 metadata 身份锁和精确截止均受检。r27 已冻结。本轮仅获一次真实候选批准，不含额外 Provider 探测。
- **V70 已执行并关闭（共享第 11 次）。** [预检 v2 失败](../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T085513Z/preflight-failure.json)：父端 `guard_refused`，子端 `ipc_disconnected`，作用域检查失败。两个视频均未启动，未生成验收截图。[控制器](../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261207T085513Z/controller-exit.json)观察到进程非零退出、自有根消失。授权已消费，保持零预算，禁止重试。下一步只定位父端二次准入的子谓词，不再重做通用浏览器或 Provider 预检；不得据此倒推 V69 子因。

## 上轮终态（2026-12-06 18:08 UTC）

- 坐标：**V3 / V3-5.10 / Stage C / H-PREVIEW，外部 Provider 阻断**。第 8 次真实启动是单次中性摘要诊断；[公开收据](../evidence/v3_media_companion/v3-completion/hpreview-synthesis-neutral-20261206T180800Z.json)证明匹配已审查的目标配置、一次 Provider 请求、上游 HTTP 429、子进程组关闭和自有根已删除。没有媒体、Cookie、浏览器或真实候选动作。这条 429 只属于本次诊断，不能据此回填 v67 的上游状态。
- 本次诊断准入已消费，Execution Control 和 Stage Packet 均返回离线设计、外部预算为零。预先绑定的双视频候选没有启动，该负向收据不能当成恢复证据。禁止重试同一条件、换凭据/模型、复用诊断或生成替代验收材料。
- 下一步仅在同一锁定摘要接口出现可核验的恢复事实、并建立新鲜合规准入后继续。顺序仍是 order-5 完整（含图谱）→ order-6 核心 → C0–C4 中文 HTML 与脱敏截图 → 异步人工反馈。仍无正式 Stage C 或 V3 PASS。
- [阻断后的离线复用记录](gc-stage-c-visual-workspace/242-v68-post-429-offline-reuse.json)从当前工作树和同一只读 Chromium 构建重新计算了 768 文件闭包、32 项直接源码摘要及 99 个扩展文件；无未解析项，未增加真实启动。[r25 独立源码冻结](gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-06-r25.json)已通过生产冻结校验器的离线核对。只要摘要逐项仍匹配，可复用这些字节级证据，不必重复构建或重做浏览器资格验证。源码冻结不是运行准入。
- 恢复时不要沿用本次诊断所绑定但未启动的候选 ID，也不要把第 8 次的固定申领改成可重用。新的准入需带上第 8 次已消费的负向收据、可核验的外部变化、新鲜身份及当前时钟窗口；如果基于新的单次中性诊断，需要分别计入共享第 9 次（诊断）与第 10 次（候选），双视频仍是序号 7。缺少可核验变化时保持零外部动作；如果授权总窗口已结束，不沿用过期窗口。

## 先前接续（2026-12-06，历史）

- 坐标：**V3 / V3-5.10 / Stage C / H-PREVIEW**。最新 [v67 运行收尾](stage-c-route-a-v67-execution-no-go.json) 已关闭，累计真实启动 7 次（含一次 Chromium 资格验证）。order-5 的五项来源证明全部达到，实际发起一次摘要请求；Runtime 返回 `503 / V3510B_PROVIDER_UNAVAILABLE`。上游具体 HTTP 状态仍是 UNKNOWN，不能称为 429 或凭据失效。未发布摘要、未进入图谱或 order-6，未生成双视频 HTML；本次自有资源已清理。
- [v67 摘要失败归因与修订草案](stage-c-route-a-v67-synthesis-refusal-design.md)已定位两处漏报。当前只开放设计，试验改动未留在源码。未来收据应保留 Runtime 失败码；只有可信终态 adapter 失败与本次账本一致、未进入后续来源和图谱时，才独立发布上游状态和封闭错误类别。缺证不猜测，不回写 v67 历史收据。诊断改动本身不是同输入重跑的理由。
- [v68 精确离线范围](stage-c-route-a-v68-preparation-scope-proposal.json)已获[非贡献者审查](stage-c-route-a-v68-preparation-scope-review.json)，尚未登记激活。合并修订收据、中性诊断与唯一后继的验证器。本次中性请求必须匹配受审查的摘要配置、零视频/证据/Cookie/浏览器/凭据修改/重试，并另有新鲜诊断准入；不重用历史私有工具、锁、身份或操作。它若实测通过，只证明该小请求当前可用。未测得可验证变化，不启动另一轮视频。
- 只有当前 Execution Control 与 Stage Packet 中的有效精确准入可以启动真实操作。符合条件后，仍先 order-5 full（摘要加图谱合计最多 8、图谱最多 1），闭合后 order-6 core（最多 8、图谱 0），交付桌面中文 C0–C4 HTML 及脱敏截图，用户异步验收。两轮 ClaudeCode 只读工作遇到 429 已停止，不换凭据、模型或会话。

## 历史基线（2026-12-04，仅作回溯）

- 坐标：V3 / V3-5.10 / Stage C / H-PREVIEW。
- 最新运行 v52：`gc-b6b-20261204T083500Z` 已消费并以 no-go 关闭。order-5 在 Stage A `media_tasks` 阶段阻断，Provider 调用 0、完整请求总量未知；order-6 未开始。自有根及 browser scratch 已清理。不得读取/复用 disposed 私有数据、根、grant、身份或授权。公开终端：`docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261204T083500Z/preview-terminal.json`。
- v52 之后的权限诊断离线纠正已完成，聚焦 Node 131/131、治理测试 53+25 通过，独立非贡献者复核 READY。它修复未来归因与投影，不解释 v52 的媒体任务阻断。完整 preview 离线套件曾中断，明确 NOT COMPLETE，不能写成全量 PASS。最终记录：`docs/active/project/design/gc-stage-c-visual-workspace/246-v52-permission-diagnostic-final-delta-review-2026-12-04.json`。
- Execution Control 与 Stage Packet 当前为 `offline_design_required`；所有外部动作预算为 0，当前没有活动运行授权。它们是动态权限权威；旧的 v47/v51/v52 计划、运行和授权均不可复用。
- 用户已选择单次 full-C3 路线：一个新鲜 order-5 full，最多一个 graph completion；仅在 order-5 发布、身份绑定及清理全部成功后，才条件运行 order-6 core。旧证据、旧授权、reserve、替换、重试、额外来源、并发和队列均为 0。遵守当前控制文件的实际限制；不得仅凭本段 goal 激活运行。
- 用户目标是完整人工预览，不是追加无关 harness 资格工作。WSL `browser_headless_shell` 故障不在 headed 用户路径时作为 L2 环境债务记录，不重复修复或重跑；真实 headed Chrome、扩展、来源绑定、任务发布、隐私、预算和清理仍是必需门。

## 执行路线

**最新接续：**[250 离线收尾](gc-stage-c-visual-workspace/252-hpreview-offline-delivery-closeout.json)已通过复核。[253 新运行离线准入输入](gc-stage-c-visual-workspace/253-hpreview-fresh-prelaunch-inputs.json)已实测当前字节及执行闭包。真实运行前必须补证最晚启动时间在 preflight/grant/spawn 边界的约束，以及 preflight 停止、实际退出和收尾期限的责任。不得把启动隔离 Runtime、检查 Cookie 的生产 preflight 当作离线动作。250 的授权不延伸到真实运行。

[254 离线边界修正](gc-stage-c-visual-workspace/257-hpreview-owned-prelaunch-offline-closeout.json)和[258 启动、跨目录防重放及清理接管](gc-stage-c-visual-workspace/261-hpreview-launcher-custody-offline-closeout.json)均已完成并通过独立离线复核。接续使用 [262 新运行准入草案](gc-stage-c-visual-workspace/262-hpreview-fresh-admission-draft.md)，先处理继承的 Cookie 单次读取上限和生产三处读点的冲突。没有有效新身份或真实 preflight 授权。

离线开发不设额外 token、工时、测试次数或审查次数配额，不做逐修复审批。真实预览只使用一份独立复核的运行计划，去掉无独立风险依据的重复流程限额；保留冻结产品上限、外部动作硬边界、请求对账、截止与清理。若某项冻结上限确实阻断必要用户路径，合并提交故障证据、最小替代值和影响，不擅自改为无限。v52 的零预算代表已关闭，不是新运行的默认配额。

### 1. 对齐唯一当前状态

先读 `AGENTS.md`、`agent-continuity-memory.md`、`development-workflow.spec.md`、本文件、`v3-execution-control.json`、Stage Packet、v52 公开终端与 246 复核记录。当前权限只认 Execution Control。检查并修正人类导航文档中的过期坐标，但不改历史终端、旧计划、manifest 或已签名证据。保证 `AGENTS.md`、连续记忆、本计划、Stage Packet 对当前 gate、已消费身份、剩余路线的描述一致。

### 2. 一次性完成下一次运行准入包

在任何真实操作前，建立一个完整的新准入包，而不是边跑边补计划：

- 按 [Stage A 归因与下一次预览准入工作卡](gc-stage-c-visual-workspace/247-hpreview-next-admission.md)推进：[离线实施范围提案](gc-stage-c-visual-workspace/248-hpreview-task-terminal-scope-proposal.json)已绑定当前字节，但未激活。当前 runner 未读取任务记录的 `terminal_failure_code`，且没有立即处理 Runtime 字面 `blocked` 终态。仅在获准后沿现有收据补闭合分类和最小生产链路正反例，不扩大资格矩阵。v52 根因仍为 UNKNOWN。
- 248 准入已用现有 `validate_stage_c_scoped_correction` 在内存试算：零外部预算的副本被 `scoped correction manifest path invalid` 拒绝；Provider 上限改成 1 的对照更早被 `scoped correction external-action or contract boundary invalid` 拒绝。真实控制未写入。接续条件是登记并独立复核这个精确的零预算离线范围及其治理变更，不是重跑旧测试、重写工作卡或调高外部预算。
- 在获准的治理变更内，优先用一条经审查的包级离线准入规则收敛路径登记：绑定范围清单、允许文件、独立复核摘要与全零外部预算；拒绝未审查路径、摘要漂移和真实动作启用。若通用规则扩大范围或延误预览，本次只登记 248，并把通用化留到反馈后。不得把提案状态当成激活。
- 开始即拆分可并行工作：Codex 本地负责准入与集成关键路径；独立子 Codex 只读核查范围和负例；另一只读任务盘点 C0–C4 已有证据、就绪交付和缺项。只有获准并存在不重叠写集时才派隔离工作树；ClaudeCode 仅在当前可派发时接明确工作包。没有派发条件时记录原因，继续其他可做工作。单重任务、单真实操作者不变。
- 不先做通用化，也不单独激活 248 后马上准备真实运行。按 [249 合并范围](gc-stage-c-visual-workspace/249-hpreview-offline-delivery-scope.md)及其[精确文件与摘要提案](gc-stage-c-visual-workspace/250-hpreview-offline-delivery-scope-proposal.json)独立审查并绑定一次：Stage A 归因和活窗口交付时序一同修复。新绑定须显式要求 `runtimeMaximum` 为整数 0，并证明 Execution Control 和 Stage Packet 均拒绝值 1；现行通用校验未显式覆盖该字段。v52 消费绑定和全部外部预算零保持不变。

**真实运行前必须补齐就绪时序。** `human_preview.mjs` 在等待人工时写就绪状态，图谱清理已知却在 `finally` 才写；`preview_closeout.mjs` 要求该事实，且 live watcher 还消费终态账本和 order-6 的独立绑定收据。不能通过删校验、提前写虚假的 `sourceCompletion` 或提前销毁工作区解决。只确认图谱操作自己的真实清理，再用已持久化且同源的双任务发布事实、可对账请求和活窗口证明进行交付；最终关闭和候选完成账本保留原语义。优先复用现有收据 owner。至少补一个生产者、持久化和实际 watcher 的合成组合正控，证明 `H_PREVIEW_WINDOW_OPEN` 在持有活窗口时触发，再加缺失绑定、图谱未清理或请求不可对账的拒绝对照。禁止用直接注入 ready 对象代替该证明。

- 绑定当前源码、执行闭包、依赖、Provider 配置类别、扩展构建、Runtime/Chrome 与全部真实输入身份。
- 下一份源码冻结不要复制已有 23 条的 r9 列表。优先直接绑定受影响生产文件，并核对实际运行快照中的传递依赖，包括 `audit_finalizer.mjs` 和 `stage_a_diagnostics.mjs`。只在独立复核认可且实际消费者支持时，将非执行测试的摘要绑定在定向验证收据中，而非挤占直接执行文件位置。明确每项由哪个收据覆盖，不放宽上限，也不漏掉测试字节。
- 对下游冻结 schema 做精确预检；以测试证明 permission/Stage A、来源/任务绑定、请求账本、typed failure、取消、终态、publisher、隐私扫描与清理收据能从生产 runner 贯穿至安全公开终端。
- 明确 order-5 full 与 order-6 core 的条件次序、固定来源、预算、截止、硬停止、失败类别、进程所有权、根保留/销毁期限和清理责任人。请求上限依当前冻结计划，不重置共享预算；graph 最多 1，重试/reserve/替换/扩源/并发为 0。
- 一次性运行所需治理校验和生产 preflight；任一前置失败即不消费新运行授权、不触发外部动作，在同一个准入包中修复并重跑受影响检查。
- 由独立非贡献者审查最终源码、计划、测试矩阵和执行控制绑定。普通 NOT_READY 在同一包内纠正；最终审查只针对冻结后的实际最终字节。
- 只有当控制文件明确启用精确范围、当前持续授权确实覆盖该操作、身份/根全新、全部前置收据通过时才执行。不得为赶进度手工绕过 OFF gate。若确有超出现有用户范围的实质决策，只提交一次含反例、最小方案、替代项及成本的完整决策材料，不反复提出泛化授权请求。

### 3. 验证节奏：先定矩阵，再集中验收

- 开发中只运行受影响的 L0/L1 和真实 producer→persisted receipt→consumer 组合；复用同源且摘要匹配的历史结果。
- 准入冻结后只跑当前 gate 必须的集中门。用户反馈预览按已批准的 risk-based preview admission；不强行把无关的 411 模块或全部 L2 故障排列设为预览前置。正式发布/Stage 出门仍执行其全部要求。
- 每个失败第一次即记录原始 exit、assertion、owner、运行身份和影响面；先判定是产品、fixture、harness、环境还是外部服务问题。禁止不改变输入/代码的重复运行来“试试看”。
- 在同一原因修复后只运行最小区分性用例及直接受影响消费者；若同一失败签名仍复现，暂停该测试路线，做一次 owner/状态转换因果审查，不再逐条改阈值或搭建新观察器。
- 一次完整失败的归因/修复在同一工作包集中完成。全量套件只在冻结包要求的节点运行一次；中断一律 NOT COMPLETE，禁止把子集结果拼成全量通过。
- 验收后按影响分级：阻断核心读取、来源/任务串线、错误内容或 seek、崩溃/数据丢失、安全隐私、预算、清理、Fatal/Major 的缺陷必须修复。纯视觉 polish 或低频非关键问题只有在核心路径仍可用、有清楚 workaround、且不违反冻结验收行时，才能列为 deferred，写明影响、规避方式、负责人和重访触发；不得为此再花一次真实运行机会。任何强制合同/验收项不能靠“低影响”降级。

### 4. 真实运行与人工预览

只有完成上面的新准入和适用治理授权后，才运行一次 fresh、顺序、静音、隔离的操作。先执行 order-5 full；成功条件必须同时包括来源与任务身份成立、发布物真实且绑定、graph 及布局证据闭合、账本可对账、隐私扫描通过、自有进程/profile/scratch/root 清理闭合。全部满足后，才允许同一计划条件下启动 order-6 core，并再次验证身份隔离、发布、显示/seek 和清理。

任何 429、auth/source 拒绝、ledger/request accounting 未知、身份漂移、发布/seek/graph 不完整、预算/截止越界或清理不确定，立即停止该操作并保留准确 no-go；不重试、不切换模型/provider、不启动后续来源。真实失败后先完成该操作收尾和公开安全证据，再只针对新观察到的原因做一个合并离线修复包。不得读取已删除的旧私有根来补原因。

真实窗口就绪后，给用户窗口/工作区 URL、可用期限、结束方式和 [C0-C4 人工反馈单](gc-stage-c-visual-workspace/hpreview-human-feedback-template.md)。用户反馈进入同一 Stage C 反馈包，先合并高影响修复；低影响 polish 登记而不阻断关闭预览。

## 全 V3 剩余路线与出门区分

1. P0/P1：既有范围和受限验收事实保留，不扩大为整体 PASS。
2. P2/P4、Stage C：完成 C0 身份/路由、C1 图文与真实帧、C2 时间线/seek、C3 概念图/布局、C4 响应式/键盘/ARIA/恢复；交付 H-PREVIEW 并收集真实反馈。当前核心实施已有局部证据，但完整人工预览未完成。
3. Stage B：六固定来源 B-5 机器门、B-6 独立语义评审与双 session sentinel、B-7 独立复算仍未通过；不能由 H-PREVIEW 替代。正式 Stage C 出门依赖相应正式先决门。
4. Stage D：导出合同、长文布局、风格、真实帧来源标注、取消/恢复和隐私。
5. Stage E：集成矩阵、独立内容/交互复核、H01-H10 稳定候选人工审阅。
6. V3-6：冻结扩展矩阵并逐项证明；V3-7：独立最终审计；V3-CLOSEOUT-R：完成项目复盘。上述均不得由一次人工预览推断完成。

## 交付报告与停止规则

持续工作直到真实可用的人工预览交付并完成反馈收集；不要停在文档、focused tests、review READY 或内部控制更新。只在可用窗口已交付、用户明确停止、实质范围决策确实越权，或有证据的外部不可执行且所有安全可做工作已耗尽时交回。

交回时报告当前坐标、真实完成项、命令与退出码、未跑项目、当前执行门/身份消耗、用户验收窗口或精确阻塞、完整 V3 路线与 GAP、下一个责任方。严格区分 IMPLEMENTED、FOCUSED PASS、INDEPENDENT READY、MACHINE POSITIVE、HUMAN FEEDBACK 和 FORMAL STAGE PASS。不得伪造、合并或升级任何一种状态。
