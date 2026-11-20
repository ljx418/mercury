# Stage C 用户流验收草案

状态：PROPOSED / NOT FROZEN / NO IMPLEMENTATION PERMISSION。
这是现有C0-C4及H-preview义务的16条导航，不新增验收分母或宏观门。
当前B6未通过；仅B7通过、C0精确包审查和机器激活后才可实施。

## 1. 入口与证据原则

复用正式workspace入口、MediaWorkspaceRouter、MediaWorkspaceShell、
ComprehensionViews、runtimeClient、vis-timeline、React Flow及现有TaskStore。
不另造工作台、事实存储或浏览器框架。

以下P/U/L为相对`apps/chrome-extension/`的现有入口候选：

- P：`e2e/v3-5.1-production-candidate-e2e.mjs`。
- U：`e2e/v3-media-ux-deep-acceptance.mjs`。
- L：`e2e/v3-b6ae-local-player.mjs`。

现有入口有陈旧selector和弱计数断言，必须修补后才可用于新义务。
文件存在、截图存在、发送seek、mock响应或组件测试绿均不等于真实交互通过。
所有观察绑定同一受验build及对应task/revision/semantic/display/graph身份。

## 2. 最小用户流

| 导航ID/阶段 | 复用owner与入口 | 必须观察的真实结果 | C0须补齐的输入 |
| --- | --- | --- | --- |
| C-01/C0正式入口 | resolveMediaWorkspaceRoute；Router测试+P | 正式及旧路由进入同一合法任务/章节，不暗建任务 | 新旧任务、URL、selector |
| C-02/C0导航还原 | Router/Shell；组件测试+P | 选章后reload/Back/关闭重开遵循明确状态规则，不串任务 | selection/loading/layout的恢复规则 |
| C-03/C0陈旧结果 | currentSemanticProjection/manifestMatchesWorkspace；DisplayGeneration/AskRace+P | A请求挂起→切B→放行A；B不被旧帧、选择、回答覆盖 | 延迟边界、当前身份观察值 |
| C-04/C1图文帧 | SemanticOutlineView/ChapterDisplayFrame/FrameThumbnail；U | 实际图片解码与认证响应、当前章节对应；加载/失败几何稳定 | 合法PNG/失败样本、像素和布局断言 |
| C-05/C1相对时间 | InteractiveTimelineView；U | 打开和缩放后刻度均为视频相对时间，无epoch日期 | formatter规则与精确测试文件 |
| C-06/C2时间线 | 同一vis renderer；U | 滚轮横移、拖动、缩放、fit改变实际range；更新缩略图不重置选择 | range/selection可观察接口 |
| C-07/C2真seek | seek/seekToDisplayTarget/mediaDisplayTarget；Controller测试+L/U | 点击帧/时间线后真实播放器位置及呈现满足原目标约束 | 工作台到播放器的同任务绑定 |
| C-08/C2错源拒绝 | requireExpectedMediaSource/BilibiliMediaPortalAdapter.seek；L | 异步找tab时换源/part，不向错源执行；失败反馈及返回焦点 | 普通seek复用既有源屏障、有序反例 |
| C-09/C3概念关系 | InteractiveMindmapView/mindmapFlow；U | 显式生成真实概念/关系；节点边引用闭合且关系可追溯，不是章节链改名 | 图生产owner、版本合同、合法正向样本 |
| C-10/C3布局 | React Flow/既有状态owner；Shell+U | 拖动/视口后重开保留同图代际布局；语义字节不变，换代不套旧布局 | layout-only键、版本、清理/迁移 |
| C-11/C3授权预算 | 既有client/ProviderAttemptJournal；图组合入口待定 | 显式授权；同task累计；耗尽/日志缺失或重置拒绝发送，无新额度 | 真实授权来源、send计量强制绑定 |
| C-12/C3取消换代 | 既有TaskStore/comprehension发布owner；U | 处理中取消/换代后旧结果不发布；自有暂存清理，原semantic不变 | job取消hook、CAS、代际字段 |
| C-13/C4进度取消 | Shell/QuickCard/useMediaAcquisitionTask；P/U | 正式入口观察真实进度、取消、清理；取消后无新发布 | 现有控件接入及真实状态断言 |
| C-14/C4离线恢复 | Shell/runtimeClient；P | 断开Runtime→失败→恢复重开；不伪ready、不串任务、不暗启计算 | 离线表、已有任务恢复边界 |
| C-15/C2/C4键盘视口 | timeline/React Flow/evidence-return；U | 360/420/768/1280均能章→时间线→节点→返回；焦点可见，无遮挡；Axe serious/critical=0 | 同build截图/几何/Axe和真实键盘链 |
| C-16/H-preview提问 | 既有workspace Ask路径；AskRace+P/U | 同任务跨章提问及引用；切任务后旧回答不回填 | 核实实际Ask symbol/selector和已支持范围 |

导航ID不替代PRD/C0-C4需求ID。C0包须将每条对应原需求、实际文件、输入、
argv/cwd/超时、观察、产物和失败条件；对已充分覆盖的行为引用有效原证据，
不为16行各新建一套测试或重跑全产品。

## 3. C3精确冻结清单

以下同属C0的一次版本决策，不另立循环宏观阶段：

1. 图表示与真实生产owner；共同引用不自动产生语义边。
2. API/schema版本及身份、精确节点/边、引用、界限、状态与旧tree兼容。
3. 实际图操作的派生文本授权、输入用途、撤销/取消与发布再检查；
   现有合成逐次`consent:true`不证明已存在任意后继操作授权。
4. 同锁Provider及同task/root原八次累计上限；每次send前真实记账，
   缺失/重置/未知用量拒绝，不退还不确定出站，不新增adapter allowance。
5. 原子追加/CAS、清理、读/重开/失效及layout-only持久化，不改原语义字节。
6. 具有合法输入及可用预算的真实正向概念关系、独立有界质量核对。
   fake Provider和额度耗尽失败态不能代替正向交付。

详细候选见`01-concept-graph-architecture-candidate.md`。这份清单未冻结字段、
端点或新的云端调用，不使当前B6或Stage C变成通过。

### C0必须绑定可运行样本，而非只绑定bundle

2026-11-09只读核对正常B6 runner：dbPath与mediaTaskRoot位于
runtimeScratch，finally删除该sqlite/tasks/profile临时根。因此合法保留的
review bundle并不等于可继续打开的产品TaskStore。TEST_ONLY DB/task-root
覆盖也不是生产保留模式，不得拿来绕过正常清理或假装原Runtime还存在。

C0应在B7通过后显式冻结其运行输入与生命周期。优先为C验证准备一个
全新、受权、同build的产品任务，按C场景事先绑定来源、目的、实际预算、
资源/派生输出保留和退出清理；它不是另一轮B6候选，也不能抹去原B6结果。
不把旧bundle灌入新DB伪造权威、不重置旧task请求账本、不隐式获取新媒体。
若选择恢复派生产物，必须先核对是否已有受支持恢复路径并独立证明精确
身份/原请求事实；不要为便捷预览临时新增一套未经设计的导入产品。

H-preview输入须是该阶段真实可运行的工作台任务，准备进入方式、读/撤销
边界及自有进程停止方式。仅存在PNG/derivative文件不能证明工作台可打开。
这项样本准备不倒置为当前P1/P2或B6的新前置；本草案不授权现在执行。

## 4. 验证调度与人工反馈

候选命令沿00文档所列`pnpm typecheck`、显式Vitest文件、`pnpm test`、
`pnpm build:e2e`及P/U/L；当前均未执行。C0必须冻结精确argv、输入和预算，
沿已安装工具验证，不安装依赖、不隐式寻找历史私有bundle。

实施主线：路由/身份→图文→timeline/真seek→图与布局→取消/离线/键盘。
包内连续完成，先相关定向、稳定后串行完整门、一次集中独立审查。
C通过即进入20-30分钟H-preview；不等待D/E/Manual Runtime/Know最终验收，
也不将preview代替E3、H01-H10或V3最终签署。

### 测试支持边界一并准备

当前P1/P2曾因一个旧回归fixture遗漏真实route而需要单文件支持附录。
C0应在首次包审查时一并声明受影响旧测试的fixture适配、相关新测试的
有限文件范围/命名前缀，以及批末实际路径和哈希清单；不要只列新功能
测试、遗漏已有owner回归。新增文件仍须属于已批准领域、不执行新外部
行为，且首次执行前记录精确argv和输入；不以通配符给予任意生产写权限。

在该预声明范围内的普通测试接线修正由单writer连续完成并保存每次结果，
集中到批末独立审查，不逐文件新建门。涉及新的产品/安全合同、其他owner、
外部动作或削弱原断言，仍须先裁决。此条为后继C0准备建议，不追溯扩大
当前P1/P2的63+1范围，也不修改其冻结03/04。

## 5. 来源与证明限度

Planck只读三份现有设计文档后提出本导航，submission
`01a1bc51-fd7e-7912-b3c3-b2187a4b2571`。该次未核对最新产品源码、未编辑、
测试、导入、联网或启动浏览器；不是独立实施验收。
Codex将建议整理为本草案。激活C0前必须核实symbol、测试路径及实际能力，
不能将文档层的owner名称当成已实现/已验证的事实。
