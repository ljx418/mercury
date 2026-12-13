# V3 批次执行卡与验收架构

本文件规定剩余工作，**不是立即执行所有批次的授权**。开头历史 I1 阶段
现已完成指定范围审查；当前事实以 execution-control 为准，不能由旧卡推断。
近程预览按 `07-stage-c-fast-path.md` 执行：R→Stage C 核心路径→风险分级
H-PREVIEW；正式 B6/B7 与 PREVIEW-FULL 保留为正式发布/Stage 出门义务，
不作为所有预览反馈的默认前置。
每批开始先核对 machine gate、授权、文件所有权及合同。
各包补齐精确 case manifest 后连续完成，不逐文件停回用户。

## 0. 通用输入、验证与产物

每批输入：PRD 覆盖 ID、版本合同、源码/依赖基线、owner 文件表、固定样本
（离线合成与真实分开）、权限类别、资源预算、停止规则。不得未读实际文件
即照抄旧 plan 的绝对路径或测试数量。

固定文档命令（仓库根，退出码必须单独保留）：

```sh
python3 scripts/verify_gc_b6ae_contracts.py
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
python3 scripts/verify_v3_delivery_plan.py
python3 -m pytest scripts/test_verify_v3_delivery_plan.py -q
git diff --check
```

产品命令只在获准产品包中运行，不在本轮文档批次中执行：

| 命令 ID | cwd | 命令/条件 |
| --- | --- | --- |
| RT-focus | services/local-runtime | `.venv/bin/python -m pytest <该包冻结的显式测试文件> -q`，先验证准备解释器身份；无自动安装 |
| RT-all | services/local-runtime | `.venv/bin/python -m pytest tests/ -q`；生产 Python 改动后每稳定批次一次 |
| SB | 仓库根 | `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`；保留其资源隔离顺序 |
| EXT-type | apps/chrome-extension | `pnpm typecheck` |
| EXT-build | apps/chrome-extension | `pnpm build`（受控浏览器验收才按 packet 使用 `pnpm build:e2e`） |
| EXT-focus | apps/chrome-extension | `pnpm exec vitest run <显式文件清单>`；仅用已安装依赖，不安装/下载 |
| EXT-all | apps/chrome-extension | `pnpm test`；共享 UI/Runtime client 改动的批末合并门 |
| browser-local | 阶段 packet 指定 | 真实 headless/loopback 合成播放器入口，必须先落地并列入测试清单，缺入口 BLOCKED |
| candidate | 仓库根 | `prepare_candidate.mjs` 唯一入口；只有 I1 PASS+新 child+绑定 packet 才允许 |

每个新测试入口必须在该包 0 步实现并冻结 argv、cwd、超时、输入和输出，
不得把 `<测试文件>` 当作可执行命令，也不得让 runner 自动搜历史私有产物。
本表是后继批次命令约定，不回写旧冻结包；当前包以其已冻结精确argv为准。
现有测试入口存在不证明它覆盖新义务；case→owner→观察事实必须显式列出。
重资源命令不并行，先做 changed-scope 再批末合并。失败收据同样保留。

每批产物：状态/基线差异、case-owner 映射、实际命令与 exit、实际证据引用、
隐私/清理、风险与下一门。最后生成内容 manifest 并校验。
SHA-256 校验是完整性证明，不称密码学签名；没有签名密钥就不声称签名。

## 1. B6AE 集中收口（I1 输入核对后）

输入：冻结 D1 包、P1–P5 四文件交接及 T01–T28 映射。先核对交接/详细日志
矛盾，不改历史。独立 I1 一次汇总缺口，冻结一个 correction batch。

| 包 | owner/文件边界 | 正向 oracle | 负向/停止 oracle |
| --- | --- | --- | --- |
| F0 义务核对 | Codex 只读 contracts、T map、实际源码 | 28 项逐项状态与复现；P1 收据可核对 | 标题和测试数不代替实现；缺证据不 PASS |
| F1 存储/撤销 | Claude Runtime owner：task_store、display service/storage、media_cache | 同一 head/CAS、quota/lease、跨进程槽；撤销前后屏障两序 | cancel/commit、读/撤销、崩溃持久边界、删除失败不发布；不保留原媒体换通过 |
| F2 时间/预算 | Claude decoder owner：worker/rational/timeline_provenance | CFR 30000/1001、VFR/B-frame、稀疏窗/长 GOP 实际 PTS+像素；精确边界 | 多流歧义、同 PTS 异像素、映射错绑、各预算 one-over 拒绝 |
| F3 真实播放器 | Claude extension owner：MediaJumpbackController/mediaDisplayTarget + local player test | 真实播放器消费目标并观察实际呈现帧；time/digest 同源 | 发出 seek 命令或目标合法不是呈现证明；错源/过窗/旧代际拒绝 |
| F4 v2 验收闭环 | Claude harness owner：display_capture/display_v2、aggregate/publication/version dispatch | 六行 v2 authority→bundle→blind projection→review binding→public evidence 生产组合 | 对 artifact/catalog/seek/machine/review 逐类变异；v1/v2 混用拒绝；schema-only 不算闭环 |
| I1 独立出门 | 未参与上述实现的 Codex | 同一最终源码，T01–28 门、实际 exit、无阻断缺口 | 一次集中纠偏；未完成 T22/T24 不准候选 |

F1/F2 可分文件并行；F3/F4 只消费冻结接口，app.py/client/runner 由指定单人
整合。不重新实现已经有效的 P1 沙箱。T22 的“later”仅允许分实现顺序，
不允许候选之前仍没有 v2 聚合/发布适配器。
F4 还必须覆盖 ENCODING 的非 T 编号义务：大体积合法 PNG bundle 真实经过
prepared-Python 子进程，输入/输出/时间/内存上限的 exact/one-over 与退出清理；
官方 prepare→sequencer→runner 的显式 v2 派发，authority/bundle/投影/发布的
完整版本生产者。16 字节拒例、容量算术和一个 capture-manifest 都不能替代。
主计划把它们列为 F4 交付，不用“28项已覆盖”漏掉正文强制义务。

I1 源码基线包含 tracked 修改和 untracked 新模块：制作明确路径/哈希清单，
读前读后核对，独立审查绑定该清单。脏树本身不是自动 NO-GO，也不是可忽略
并发漂移的理由；本批不要求为了出门先 commit，不动他人工作。
对 T11 等只做冻结实际持久边界及有序竞态，不扩成所有调度排列笛卡尔积。
如认为某条冻结义务应延期，先做版本裁决，不能在本批自行改状态。

验证：各 F 包定向；最终 RT-all、SB、EXT-type/build、受影响 EXT 测试串行一次；
共享 UI 改动补 EXT-all。单次完整退出失败与补跑分开记录。
本地浏览器仅合成素材，不可用历史 candidate 私有 bundle 偷渡“真实”证明。

## 2. B6/B7 内容验收

前置：I1 明确 PASS、v2 接线实证、执行快照/环境/协议锁一致、standing 授权
范围有效、签发新的单次 child；每次新 run/root，旧 child-06 保持已消费。
冻结 primary 六源顺序/分母不变；此处不复制旧文档中过期 BVID 列表。
独立 host 只读盲态输入；sentinel 仅 coordinator 知道身份。

步骤：官方 prepare→内置 preflight→一次六源→确定性证据→机器负向停止；
机器正向才 host review→sentinel→B7。正向四轴各≥4、critical=0。
任何新失败先形成假设/最小本地复现，不重新消费授权碰运气。
B7 复算真实链路、分母、身份/哈希、请求/上传计数、review、清理与留存。
此批只通过 Stage B，不推出 C/V3 通过。新权限类别按原授权边界审批。

## 3. Stage C：工作台与最近人工预览

依2026-11-21预览优先流程，C阶段开发不以前置B7为阻塞；正式C验收仍保留B7依赖。
C0 将现有 UI 与目标逐项对照；只冻结缺失接口/字段，不另造 TaskStore。
复用 `src/modules/media_companion/product/`、既有 vis-timeline/React Flow、
MediaWorkspaceRouter/MediaWorkspaceShell/ComprehensionViews 与 runtimeClient。

| 包 | 开发内容 | 可检验交付 |
| --- | --- | --- |
| C0 | 路由/选择/layout 状态所有权与旧任务兼容；补截图/交互 case manifest | task/revision/generation 绑定，四视口样例、无静态原型冒充运行 |
| C1 | 章节代表帧与语义引用并列、视频相对时间刻度、稳定尺寸/加载状态 | 所有帧经认证路由及同源身份；无 epoch 日期、占位图/重复帧凑数 |
| C2 | 滚轮横移、拖动、缩放、键盘、点帧/节点→真实 seek、失败反馈 | 同一任务实际播放位置/呈现证明；任务切换拒 stale，焦点正确返回 |
| C3 | 概念关系节点/边，非章节链冒充图；拖动布局持久化 | 端点/evidence 全闭合；移动重开保持；只存 layout 不改语义 |
| C4 | 离线/取消/恢复、A 状态残项、direct-open/reload/Back/reopen、a11y | 360/420/768/1280 无遮挡；Axe serious/critical=0；键盘主线通过 |

测试：现有组件/路由/target 定向、EXT-type/build；共享层变更 EXT-all；
实际四视口 Playwright、事件/像素/seek assertions，真实候选测试按 stage packet
绑定样本而非隐式复用 B6 产物。RT 只在变更 Runtime 时跑受影响/全量门。
批末一次独立审查。C 通过后提供 H-preview，不等 D/Know 才获取第一次反馈。

H-preview：20–30 分钟计划窗口，五步为展开章节、浏览截图、拖动时间线、
点节点跳转、跨章提问。记录清晰度/可理解性/阻断反馈及候选身份。
明示 D/Know 未终验；不写 H01–H10 PASS，不要求用户听写 ASR。
已在 B/C 授权范围的动作按 packet 执行，超出范围不从“预览”二字获得权限。

## 4. R/K：完整产品而非媒体孤岛

代码已存在，必须先核实实际缺口，不能重复造一个知识存储。
R owner：`navia_runtime/companion.py`、安装器、`scripts/start_companion.sh`、
现有 LocalRuntimeAccess/Settings；K owner：现有 KnowledgeV3Store 所在模块、
KnowledgeDraftCard/KnowledgeItemsPanel/KnowledgeWorkspaceShell、当前 Chat 入口。
K 存储实际为 `navia_runtime/modules/knowledge_v3/store.py`；Chat 产品入口为
`apps/chrome-extension/entrypoints/sidepanel/main.tsx`。这些共享入口单 writer。

| 包 | 内容/设计原则 | 验收 oracle |
| --- | --- | --- |
| R0 | 现行 companion/session/status 契约及安装证据盘点 | 真实启动与 mock ready 分开；产品 baseline 和测试 baseline 对齐 |
| R1 | 手动桌面启动、配对短会话、任务影响提示、优雅停/再启动 | 扩展不自动起 Runtime，不随浏览器关闭强停，不留管理秘密 |
| R2 | Settings 依赖/model effective 状态、安装/离线/撤销与恢复 | 实际状态可核对；UI 安装不是自动下载授权；G1/CX-H01/06 前置 |
| R3 | 支持平台内的分发包装、安装/升级/卸载、数据保留边界与失败恢复 | 新用户能按文档安装启动；升级保留条目/配置；卸载默认不抹用户数据，不声称未经实施的签名安装包 |
| K0 | ContextEnvelope/Draft/Item 当前合同、source revision/hash、存储/API 差距 | 冻结最低字段/错误/兼容；拒第二套媒体事实；新合同必须审查 |
| K1 | 普通网页/B站上下文→提取→预览编辑→取消/确认 | 取消 DB 无新 item，确认原子且幂等；模型不能自动保存；旧页上下文失效 |
| K2 | 真本地 CRUD、标签/字段/备注/排序/priority、active/aging/archived、删除 | 重启后同 item；来源反跳；真实 DB，不用 Mock 或 V2 Query 冒充 |
| K3 | Chat/Know 两一级入口，Settings 辅助，网页+视频+Know 主流程整合 | 生产无 Agent/Debug 一级入口；离线错误真实；四视口键盘/a11y |

盘点发现的明确待补项已纳入上述包，不只是“待验收”：
- R1：完整 RuntimeStatus、停止前任务影响确认、浏览器独立生命周期；默认
  不新增自动空闲退出，若已有设置则展示真实策略。
- K0：尚未定位统一 ContextEnvelope；精确 Draft/Item/sourceRef schema 与
  网页 anchor/视频 task/part/time/hash 投影必须先落地和版本审查。
- K1：现行网页正文前缀草稿不能冒充语义提纯；视频→Draft 仍待接线；
  取消后再次提取/保存、空正文拒绝、跨页旧草稿失效须跑真实 UI 组合。
- K2：基础文本搜索（不是 V4 语义 Query）、自定义字段编辑、备注与来源证据
  详情、revision 冲突及精确网页/视频反跳。打开 URL/#t 不是精准定位证明。
- K3：旧 Workspace 与旧 Mock adapter 的生产可达性治理；Settings 辅助层级。
  不能仅因 sidepanel 一条真实路径就声称全产品 0 Mock。

这些包使用 §02 覆盖表中的原 K01–K12/G1–G6，不重新编号替换旧要求。

现有可执行基线：RT-focus 指向 `tests/test_v3_companion_runtime.py`、
`tests/test_v3_knowledge_workspace.py`；扩展 LocalRuntimeAccess、
KnowledgeQuickSurface、WorkspaceRouter/Authority、SourceLibraryPanel 定向。
实际新路径另加端到端测试，不把已有单元测试说成浏览器 E2E。
已有 `npm run e2e:chrome:v3-1.4-companion` 仅在冻结运行 packet/授权后使用。
R/K 的真实集成回执与媒体候选同 build，在 E 汇合；本轮不调用上述产品命令。

## 5. Stage D：导出

前置 C；D0 冻结导出版本/策略合同和现有 export owner。
输出引用 task/revision/semantic/display identity、style/prompt版本、选择证据、
范围/长度/图片选项及结果 hash；不改变 semantic derivative。

- D0：确认现有导出 API/存储、五种 style 的实际 prompt 差别和质量 rubric。
- D1：长文/笔记/专栏从 Outline 分离至导出视图；原摘要/章节保留。
- D2：至少五种 prompt-distinct 样式，选择范围/长度/真实帧；没有证据则拒绝。
- D3：生成进度/预览/取消/失败恢复；一次操作状态所有权、并发同 task 不覆盖。
- D4：Markdown ZIP/JSON、附件清单/hash、打开下载验证、隐私/资源清理。

文件边界：Runtime 现有 export/derivative owner 与 extension export 视图，
不是新的 Provider registry。D0 精确列现有文件及需新增文件，冻结后一次执行。
测试：五种真实输出不能只换标题；图文来源闭合，恶意 ZIP 路径拒绝，取消不
宣称完成，重复请求幂等，重启可读。同一 Provider/预算边界不暗扩。
先离线组成验证，真实 Provider/浏览器生成须明确涵盖 D 的授权，不继承 B/C。

## 6. Stage E：合并验收与正式人工

前置 C/D/R0–R3/K0–K3 验收和现有 A 残项重新核对。

- E0：冻结整个 build、六源交互集、网页/Know/Runtime 增量、H01–10/CX-H01–06
  表单；解决 H03/H10 历史范围冲突，版本审查后才发正式人工表。
- E1：同 build 的路由、状态、身份、截图、timeline、graph、Ask、export、
  Know/Runtime E2E；四视口、键盘、Axe、断网/取消/重启、隐私清理。
- E2：独立内容与交互复核；原 3×12 问人工质量提交逐项对照，不被 B6 或
  preview 抹掉；等价复用必须有具体义务、同候选关联及独立认可。
- E3：集中正式人验 H01–10、CX-H01–06 和 V3-5.1 最小体验复核。
  不重复机器测试，记录实际 PASS/FAIL/BLOCKED，用户本人签署候选 hash。
- E4：完整 PRD 覆盖、机器/人工引用、风险/版本/清理/留存和出门候选汇总。

正式人验缺任一必须项就不能签 E/V3。preview 反馈仅帮助提前修复；不能
事后挪成正式签署。正式签署后如产品变更影响所签行为，记录失效范围并
只重验受影响项；无变化不要求用户重复做一整轮。

## 7. V3-6 / V3-7 / CLOSEOUT-R

V3-6.0：冻结 12 个唯一 B站 URL 与互斥类型（6 字幕/3 ASR/1 多 P/
1 restricted/1 low-signal），不得复用六源代替；10 个成功样本 OCR、至少
8 个真实 VLM，按现行合同路径执行。固定普通网页/知识/Runtime 增量单独计数。
样本失效诚实阻塞，任何替换需先批准版本，不能跑后调整分母。

V3-6.1：授权后一个 fresh sealed 单 run，故障/隐私/cleanup、两容器路由、
source anchors/5次真实 seek（原误差门槛保留）、导出/hash/持久化。只重放
有效人类签署引用，不让人类为机器失败补证。
V3-6.2：确定性证据生产者+独立复算，0 Fatal/Major；真实 restricted/low-signal
按冻结预期判定，不全算失败也不全改 complete。

V3-7：未贡献者核对全 PRD、候选、单 run、完整分母、正式签署、遗留范围、
合同与输出声明；无 V4/V5 越界。记录限定 V3 PASS 或精确 NO-GO。

CLOSEOUT-R：一次项目复盘，按 master §9 固定内容；给出 Agent 分工模板、
阶段包模板、验证成本指标、返工预防清单、后续负责人。用户要求已纳入
项目出门必做项，不能因产品 PASS 自动省略。

## 8. 未来自动化选择下一任务

读取 plan.json + execution-control，先检查所有依赖和当前 gate。
可选任务只有：当前范围的未闭合离线包，或一个后继 stage 的文档准备。
文档 planned 状态不允许写产品。阶段结束由 Codex 更新控制并保留历史，
范围内已授权低风险包可连续交给 Claude；独立审查/人工签署不能自动代替。
发生新问题只添加本包 issue 和 case，不自动创建新宏观 Stage。
停止时渲染完整计划状态，明确“下一人工门前还剩哪些包”。
