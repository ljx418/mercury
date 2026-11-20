# Stage C 提前盘点：生产差距与架构输入

状态：read-only lookahead，非实施包、非冻结、非验收。
当前仍为 Stage B/B-6 的 P1/P2 修复。只有 B7 通过且 C0 精确包激活后才写
Stage C 产品代码。本文件为 `07-stage-c-fast-path.md` 的后继文档输入，
不重开已接受 I1，也不重复造展示、TaskStore、路由或播放器所有者。

用户流导航已集中到`02-case-manifest-draft.md`：16条现有义务的可检验
草案与C3精确冻结清单。它不是新分母、实施许可、冻结或验收结果。
`03-concept-graph-contract-proposal.md`进一步列出候选对象/路线与五项精确
冻结问题；字段和上限仍是提案，不是已实现API或当前云端调用授权。

## 1. 已检查的实际差距

| 阶段/场景 | 实际 owner 与已有基线 | 缺失或待证明 | 最小工作方向 |
| --- | --- | --- | --- |
| C0 进入/刷新/返回/重开 | MediaWorkspaceRouter.resolveMediaWorkspaceRoute、workspace/main.tsx 已有规范路由、chapter query 和旧路由重定向 | 实际 reload/Back/reopen 未新验 | 保留 canonical owner，补真实路由组合和状态还原，不做第二套 workspace |
| C0 身份/陈旧响应 | MediaWorkspaceShell.currentSemanticProjection、manifestMatchesWorkspace 已核对 task/revision/generation | 新 UI 的异步操作也必须保持当前身份屏障 | 复用已有代际 owner，明确 selection/layout/loading 的唯一状态归属和切换取消 |
| C1 章节/帧 | ComprehensionViews 的 SemanticOutlineView、ChapterDisplayFrame、FrameThumbnail 已有认证帧和加载/失败态 | 图像实际渲染、加载占位几何、四视口未新验 | 保留已接受的严格 chapter window/PNG 及鉴权屏障；不可因布局修改放宽 |
| C1/C2 时间线 | InteractiveTimelineView 已用 vis-timeline、zoom/fit、选择 seek、播放位置轮询 | 当前 date-based 轴缺少视频相对格式；无显式键盘主线；缩略图更新会重建 renderer；滚轮/拖动未实证 | formatter 使用视频相对时间，稳定 renderer 生命周期，补键盘/横移/缩放及真实消费断言 |
| C2 普通/精确 seek | MediaJumpbackController.seek/seekToDisplayTarget、contentBridge.requireExpectedMediaSource、BilibiliMediaPortalAdapter.seek 已有部分源屏障 | 普通 seek 在异步发现 tab 后没有消费桥已有 expected-source guard；命令读回不等于呈现帧 | 给普通路径复用同源校验，保留更强 display target；验证实际播放器而非仅 mock 调用 |
| C3 图与布局 | InteractiveMindmapView/mindmapFlow 已用 React Flow | 当前为 root/章节链/要点分支，无权威 concept-to-concept 关系；无受控位置持久化 | 先解决下节语义数据合同，再接真实概念图和 layout-only 存储；不以章节链顶替 |
| C4 处理中/取消 | MediaWorkspaceShell pending 状态；另有 MediaTranscriptWorkspacePage、MediaTranscriptQuickCard、useMediaAcquisitionTask 控件 | canonical shell 主要是 pending 段落，已有 preview/progress/cancel 未完整组合 | 复用真实状态/取消 owner，接进规范路径；取消、清理和不发布都要实际证明 |
| C4 键盘/可访问性/视口 | 部分 tree handling、evidence-return/dialog 焦点及 workspace/style.css 已存在 | 没有本批真实 360/420/768/1280、像素/交互/Axe 结果 | 对同一 build 实测，按真实遮挡/焦点/失败态修复，不为截图计数判绿 |

代码存在只是基线，不等于运行通过；本次没有启动浏览器、测试或产品。
outline 中仍可见 article/note/column 模式；其导出视图重组属于 D，不把 D
完整交付暗加为 H-preview 前置。若 C 布局须隔离这些控件，按实际影响最小改动。

## 2. C3 是必须解决的设计缺口，不是可延期极端项

只读核对 comprehension.service._mindmap、quality 的 claim 校验、
runtimeClient.MediaComprehensionProjection 和现有 PROJECTION-01..03 后：
已有权威只有章节关系、带 evidence 引用的 claims，以及 root/章节/要点树。
没有概念身份和概念间关系记录。共同引用一个 evidence 不证明存在语义关系。

C0 必须给出一个明确的版本化决策，不能直接把 React Flow 或章节链宣称为 C3：

- 保留已有 derivative/semantic bytes、既有 B6 决策和精确 display authority。
- 定义独立的概念/关系表示：来源、版本、节点与边身份、证据引用、与 task/
  revision/semantic generation 的不可变绑定、原子发布与陈旧/撤销拒绝。
- 明确它由哪个真实生产所有者产生。若引入 Provider 生成，必须先明确目的/
  输入授权、同锁 Provider、现有八次上限如何共同记账、失败及独立质量验证；
  当前文档不授权新调用、重置预算或对历史候选补产物。
- 若选择确定性 claim/evidence 图，只能如实展示已存在的引用关系；必须独立
  判定它是否真的满足原 C3 概念关系义务，不能借命名将较弱方案改成完成。
- layout 只改变位置/视口，不得改写语义。需绑定对应代际，明确存储/重开/
  清理及版本迁移；不得另造事实仓库或凭布局缓存复活失效内容。

在选择前，两条方案都是待裁决设计输入，不是本文件认可的等价实现。
缺口在 C0 精确冻结前解决；它不取消当前 B6 修复，也不是此刻向用户新增
一次离线授权请求。实际新增安全/上传/预算边界仍按原规则裁决。

## 3. 已有依赖和验证入口

UI 已有 React/ReactDOM、WXT、vis-timeline/vis-data、React Flow；Mermaid
已声明。工具已有 Vitest/jsdom、TypeScript、Playwright、Axe、pngjs。
不预设需要新依赖或改安装环境。

已有组件/路由/身份测试：MediaWorkspaceRouter、MediaWorkspaceShell、
MediaDisplayGeneration、MediaAskRace、MediaJumpbackController、
mediaDisplayTarget、evidenceReturn。C0 包须给出真实文件 argv，不以本表名称
当可执行命令。包脚本已有 test/typecheck/build/build:e2e，精确调用和预算
在实际 C 包冻结；不照抄过时的 npm/pnpm 混用约定。

已有浏览器脚本 v3-5.1-production-candidate-e2e.mjs 的 selectors 存在陈旧点；
v3-media-ux-deep-acceptance.mjs 的元素计数不能证明操作；
v3-b6ae-local-player.mjs 可作为实际播放器基线，但不能声称它已覆盖整个 C。
本次均未运行。后继 C 包应修补真实入口和断言，不另写一套只测 stub 的脚本。

### 真实路径与命令准备（2026-11-09补核，未执行）

生产入口为`apps/chrome-extension/entrypoints/workspace/main.tsx`，复用
`src/modules/media_companion/product/MediaWorkspaceRouter.ts`、
`MediaWorkspaceShell.tsx`、`ComprehensionViews.tsx`，client实际位于
`apps/chrome-extension/src/runtimeClient.ts`，不是media_companion子目录。

下列argv是已存在文件/脚本的候选，不是已冻结C包、已跑结果或当前执行许可。
统一cwd为`apps/chrome-extension`；沿本项目当前作业包的pnpm调用约定，
不用package.json里旧的复合历史e2e命令代替新的C case。

```sh
pnpm typecheck
pnpm exec vitest run src/modules/media_companion/product/MediaWorkspaceRouter.test.ts src/modules/media_companion/product/MediaWorkspaceShell.test.tsx src/modules/media_companion/product/MediaDisplayGeneration.test.tsx src/modules/media_companion/product/MediaAskRace.test.tsx src/modules/media_companion/tests/MediaJumpbackController.test.ts src/modules/media_companion/product/mediaDisplayTarget.test.ts src/modules/media_companion/product/evidenceReturn.test.ts
pnpm test
pnpm build:e2e
```

这些现有tests只提供回归起点，不证明新增C0-C4实际交互已覆盖。浏览器脚本
真实位于同cwd的`e2e/v3-5.1-production-candidate-e2e.mjs`、
`e2e/v3-media-ux-deep-acceptance.mjs`、`e2e/v3-b6ae-local-player.mjs`；
精确argv/输入/四视口case/超时及合法样本仍需C0包绑定，当前不调用。

已直接核对的C3授权/预算接缝：

- app的`POST /v1/media/tasks/{task_id}/comprehension/synthesize`精确要求
  expectedRevision/consent/style；client的
  `synthesizeMediaWorkspaceComprehension`逐次发送`consent:true`。不能凭此
  推定存在未核实的持久derived-text授权对象、任意图操作许可或新公开字段。
- `comprehension/service.py::synthesize`读取当前source/input authority，
  组装同task证据并使用`ProviderAttemptJournal`；既有bind函数返回bool，
  当前旧合成路径没有据返回值拒绝。C图路径须明确自己的强制绑定语义，
  不把旧兼容行为直接当成新路径的可靠计量保证。
- `comprehension/attempt_journal.py::record_attempt`在锁内校验/追加并限制
  八次，但缺失日志仍可ensure创建；新图路径必须在实际send边界拒绝既有
  semantic的计量消失/重置，不能只在UI读一次remaining。

因此C0还需冻结图操作的具体同scope授权、取消/撤销和原子发布契约，不得
凭设计名词假造现有owner。这里不改旧B6路径、公共合同或请求预算。

## 4. C0 包准备清单

1. B7 明确通过和当前 build/任务/合法输入边界；不隐式搜索历史私有产物。
2. 上表每项区分“需开发”和“已有但需实测”；读取源码的前后哈希重新绑定。
3. C3 明确选型、合同增量及原有要求是否全部满足，必要时独立版本审查。
4. 实际 source/test 文件 allowlist、共享入口单 writer、真实浏览器四视口
   case/操作/观察事实和最少必要正负例；冻结明确 command/cwd/timeout/exit。
5. UI 单一状态所有者、当前任务/代际屏障、错误/取消/导航/重开恢复和清理。
6. 完整 copyable 单文件提示词、连续 C0-C4 调度、批末一次集中独立审查。
7. H-preview 进入方式、五步操作、已验/未终验范围和反馈表；不是正式 E3。

尚缺这些内容，因此本盘点不能把 Stage C implementationReady 改为 true。

## 5. 观察来源与限定

只读贡献者 Lovelace，submission
`01a1bb93-7436-7942-be57-5dbf0188832f`，在收敛要求后停止扫描并提交部分结果。
贡献者报告 33 个检查文件的前后清单总摘要一致：
`0c1a004c0acd286e502c21af6e4ff5ea110287c55713850f60fa8a9caef3ee38`。
该值是报告的观察记录，不是已落盘的逐文件冻结清单；主协调未据此宣布
所有源已独立校验。更大范围扫描期间仅 plan.json 被观察到变化；扫描是
顺序的、非原子快照，不据此推断未读文件或并发窗口绝无漂移。

当前产品 writer 仍是原 ClaudeCode。无文件修改、测试、浏览器/公网、
真实源或私有 bundle 访问。该盘点不承担产品验收或未来盲态语义评审。
