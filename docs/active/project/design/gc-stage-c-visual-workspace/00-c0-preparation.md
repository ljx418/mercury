# Stage C / C0 后继文档准备贡献

日期：2026-11-05。性质：**PROPOSAL / 非实施包 / 非独立审查**。交回主协调
Codex；建议按约 6–8 页阅读密度使用，不复制历史失败链。

## 1. Authority、观察范围与启动条件

Authority 仍为 `../v3-execution-control.json`、当前 stage packet、已批准版本
合同及 `../v3-delivery-plan-2026-11-05/{00-master-plan,01-batch-cards}.md`。
方向参考 `../v3-5.10-media-experience-repair-plan.md` 和
`../v3-workspace-comprehension-ux-optimization-plan.md`；后者旧 Markmap 方案
不覆盖现有 React Flow 决策，旧计划中的验收义务也不由本稿自动删除。

当前坐标：V3 / V3-5.10 / Stage B / B-6 / GC-B6AE I1 NO-GO，ClaudeCode
执行 GC-B6AE-C F1–F4 离线补齐，完成停独立 I1。最后合同门 B6AE-D1，最后
产品通过点 GC-B6AD。B6 fresh、独立语义评审/sentinel、B7 均未通过；C0–C4
仍 BLOCKED。本稿不激活 Stage C，不冻结字段/API/阈值，不修改计划或控制。

本轮仅有界阅读指定计划、product UI、路由、Runtime projection owner 和测试；
唯一写入为本文件。无产品测试、浏览器、Runtime、网络、Cookie、Provider、
授权创建/消费、私有历史读取。文档只读报告命令
`python3 -B scripts/verify_v3_delivery_plan.py --report` exit 0；不是产品验证。

启动 C 的必要条件：B6AE-C 实现交回并独立 I1 PASS；新 child 下 fresh sealed
六源机器正向；独立内容评审/sentinel 与 B7 PASS；主协调形成并独立审查 C 包，
机器门明确开放。standing B/C 不等于本稿可执行，child-06 保持已消费。
涉及新语义关系合同/持久化字段时，须先版本化裁决，不原地改冻结字节。

### 观察摘要，不是主实现锁

源码阅读及摘要采样发生于 2026-11-05 03:43 UTC 前后。ClaudeCode 同时写产品；
以下 SHA-256 是各文件单次采样，不是同一时刻的原子快照，也不宣称读前读后
一致或覆盖全部依赖。C0 启动时重读最终 B7 候选及 diff，只转移仍存在的缺口。
不得凭此摘要要求主实现回滚或停止。本稿行号仅为观察导航。

路径缩写：`E=apps/chrome-extension`，`P=E/src/modules/media_companion/product`，
`R=services/local-runtime`，`M=R/navia_runtime/modules/media_companion`。

| 文件 | 观察 SHA-256 |
| --- | --- |
| P/ComprehensionViews.tsx | `878f8637fef31e672eafd14856fc9bb5cebb6e8848a8c270df4f832fb78556fd` |
| P/MediaWorkspaceShell.tsx | `3f1b3d3db56e4d52e0bd76235ea390c73a53b28da6cd7ea070db0197093dc67e` |
| P/MediaWorkspaceRouter.ts | `a8817e33dbbead0f46cf77873d747a99cd3ea7155d844b9392e7739919029574` |
| P/MediaJumpbackController.ts | `5512a7e0a046200bce9e74b92f2d97027c5b6253167fc8d078e101db5b5cc682` |
| P/mediaDisplayTarget.ts | `f850d731b9c2f7d8b61b623fb861504a50be5c97fea30843b949877d5c96c90b` |
| P/evidenceReturn.ts | `725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac` |
| E/src/runtimeClient.ts | `fe7557711629b60c9814d4031679fa74e00a440457da1f29840f31dc7c495ec4` |
| E/entrypoints/workspace/main.tsx | `c960dc7c5b7d0092638e663ca85ad8f5ac31364dbaa7667aa3f1adaea576d5b8` |
| E/entrypoints/workspace/style.css | `e14b28d4d4e630e71fe28d0f296079d6fad7d0af88d6430a071280073059c16d` |
| M/comprehension/service.py | `13d47c6b899a778ae461a1b416fa3bd238cf998738ee596902efcbd34b2935bc` |
| M/task_store.py | `903a4af2fa5c13efc88d5294bc59b6035e7998edd4a09393110b974e4363b3df` |
| R/navia_runtime/app.py | `16176faa4fdd40712ce1df9d8226bf3bf24f75f9dde277f27b96f8ed37c03d5d` |
| P/MediaWorkspaceShell.test.tsx | `21a58ff8dd4f2198cb30507b0db7da5adc1637d1ac1bbde3309268ee123767c4` |
| E/e2e/v3-media-ux-deep-acceptance.mjs | `e33c3ea84ad48db9d24c71e48ebd10cfb8333da1999b3d5da5d802dc4067676d` |
| E/package.json | `27a89b82883f388d3b3a7cb0e64213f9aa68a231f54cf9cf848afe42d03ec020` |

## 2. 已有与缺失：按真实 owner 对照

这里的“已有”仅指代码存在，不是产品 PASS；“未见”限于本次列明的读取域。

| 能力 / 实际 owner | 已有 | 缺失或 C0 必须复核 |
| --- | --- | --- |
| 生产入口：E/entrypoints/sidepanel/main.tsx:2564、workspace/main.tsx:58 | Chat 打开 task overview；workspace 监听 hashchange，媒体路由先于旧知识路由；旧 transcript route replace | 两容器真实 direct-open/reload/Back/reopen 与焦点证据；background/workspaceOpen.ts 是 Knowledge coordinator，不能假定已负责媒体复用 |
| P/MediaWorkspaceRouter.ts:1 | task/library/outline/timeline/mindmap/ask/export/evidence；单 hash + `?chapter=`；章节 ID 格式校验 | 格式合法但不属于本任务时由投影校验；query-only 变化不能依赖去掉 query 的 route.path 触发重读；统一选择归属 |
| P/MediaWorkspaceShell.tsx:99、211 | Runtime 读任务与 comprehension；scope/cancelled 屏障；掉线隐藏；v2 workspace/manifest；历史只读分支 | display pending 轮询、全 binding 比较、同组件 task/revision 切换失效、异步 seek 回执隔离；这些已属 B6AE-C/F3，先消费其交回，不另开修复分支 |
| P/ComprehensionViews.tsx:27、119 | 章节 details、论点/关键点/引用；语义缩略图与 ChapterDisplayFrame 并列，受认证下载，卸载释放 URL | display 图观察时仅 figure，不可点击 seek；代表图稳定尺寸/加载失败/换代消失；稀疏章的 nearest fallback 有“邻近”标签，但不能拿邻章图证明本章代表画面覆盖 |
| 同文件 InteractiveTimelineView:179 | vis DataSet/Timeline、章节组、moment 图片、zoom/fit、select→seek、每秒读 cursor；销毁实例 | 内部 base=Date.UTC(2020,0,1)，未见相对轴 formatter；缺显式时间线键盘处理/上下一章；横滚配置与“滚轮纵向浏览”提示不一致，真实事件才裁定；thumbnailUrls 更新重建实例可能重置窗口 |
| 同文件 InteractiveMindmapView:294、mindmapFlow | React Flow pan/zoom/Controls/MiniMap、nodesDraggable、节点 seek、三层键盘树 | `nodes={flow.nodes}` 无 onNodesChange/onNodeDragStop/存储 owner，不能称可保存布局；边由 root/前章/后章拼接，非证据绑定概念关系图；树与画布折叠/选择未统一 |
| M/comprehension/service.py:1040、1079；runtimeClient.ts:931 | 章节派生 timeline；mindmap 只有 nodes/parentNodeId；章节有 relationToPrevious，key_point 是文本数组 | 未见 concept nodes + evidence-backed edges 合同或媒体 layout API；不能在前端从章节顺序猜因果。C3 如需新事实结构必须先版本裁决 |
| P/evidenceReturn.ts、Shell EvidenceView | sessionStorage 记录 task/evidence/returnHash/trigger；Esc 返回、恢复焦点；摘录与图片 | 无 revision/generation 的旧返回记录如何拒 stale；direct-open 无来源时不伪造历史；点击截图“看证据”和“播放”须可区分，不能只到详情算 seek |
| P/MediaJumpbackController.ts、mediaDisplayTarget.ts | portal media/cid/part 匹配，普通 seek readback <=2s；exact rational/window/digest helper；display seek 区分命令和观测 | readback 不是呈现帧；观察版本 targetSha256 为 null，display receipt 不能作像素证明。B6AE-C 已拥有 T24 与最终 double 检查；Stage C 要验证正常 UI 实际消费最终 owner |
| Shell.test / DisplayGeneration.test / AskRace.test | mocked Runtime 的直达/状态/取消/掉线/过期响应/历史/焦点/章节树；同投影渲染；display 不替代语义且读不生成；Ask 迟到历史不覆盖提交 | 不等价 wheel/drag、轴文字、布局重开、四视口、真实播放器；layoutTimelineMoments 单测也不证明实际 vis renderer 的防重叠 |

已存在 `@xyflow/react`、`vis-timeline`、Playwright、Axe、pngjs 依赖声明。
本轮没有检查安装可用性，不安装；缺实际能力仍 BLOCKED。长文/笔记/专栏
仍在 Outline 中，深度专栏含 `#column-*` 链接，可能替换媒体 hash：C4 必测
路由安全，最小路由修复可提案；整体搬到导出及五种生成样式仍属 D，不偷并入 C。

## 3. C0 数据、路由和 layout 所有权提案

### 数据流与边界

`TaskStore → comprehension semantic projection + evidence catalog → Shell → views`；
`display workspace → immutable manifest/frames → Shell → display consumer`。
只读路由不自动合成、不自动补图、不下载原媒体、不续缓存、不调用 Provider。
semantic evidence ID 与 display frame ID 不互换，display 缺失不更改原语义结论。

| 状态 | 唯一 owner / 推荐处理 | 启动前需裁决 |
| --- | --- | --- |
| task/revision/source/depgen/semantic/display identity | Runtime 既有 TaskStore、display service；runtimeClient 仅认证传输；Shell 组装同源快照，views 不生成事实 | 复用 B6AE-C 最终全 binding/epoch 规则，旧任务不强行升级；不自造第二套 version stamp |
| 当前 route、chapter/evidence selection | Router 负责解析/构造，workspace main 负责 hash；Shell 从路由及当前投影派生有效选择 | 提议保留 `?chapter=`；非法/孤儿选择清晰恢复，不重置整个 Runtime。moment/node 若需 deep link，先批准 query 兼容规则，不添加第二 hash |
| cursor、active chapter、seek busy/error | 视图/共享 hook 的短期 UI 状态，scope 至当前 binding；controller/portal 是实际播放观察 owner | route/task/revision/source 换绑或掉线时停读并清空；单次 seek token 防迟到成功污染。不要写 EventStore 或声称全局播放状态 |
| timeline window/zoom、expanded、graph selection | 纯 UI 状态；同绑定切视图可保留，换语义代际时校验节点后恢复 | C0 写清恢复矩阵：route切换/刷新/关闭重开/换任务/换代际/权限撤销；不能从 React mount 默认推导需求 |
| graph positions/viewport | 提议独立本机 UI-layout adapter，受控 React Flow nodes 只修改位置；不写 semantic hash | 推荐 extension local storage，不新增 Runtime layout API；键含 task/source/revision + mindmap semantic hash，display 换代不必抹语义布局。持久字段/版本/清理/配额/多窗口冲突均待审，不在本稿冻结 |
| 概念与关系事实 | 若最终 B7 projection 仍无 edges，由 Runtime comprehension owner 出版本增量，再投影给 UI | labels、端点、relation kind、evidenceIds、hash、旧读者策略必须一起审查；禁止 renderer 从 key-point 文本猜关系，禁止复用 V4 Knowledge graph |
| evidence-return 与 focus | 复用 P/evidenceReturn.ts；不另建导航栈，返回前校验当前绑定和有效路由 | 是否持久增加 revision/hash 字段由 C0 定；过期记录回本任务安全页，不跨任务恢复焦点 |

layout 候选策略：只存 nodeId→有限坐标、viewport 与折叠/选择的最小必要值；
无媒体/截图/秘密/绝对路径。拒未知/重复 nodeId、NaN/Infinity、超界 zoom、
损坏版本；存储失败明确反馈但语义不变。拖动结束合并写，防每帧写盘；同 key
多窗口冲突需明确可预测策略。任务删除/撤销时清理归属布局；换投影默认安全
重排，不能把旧坐标误绑新事实。容量/坐标界限仍需 C0 测量并批准。

### C0 交付给主协调的最小清单

最终 B7 build/源码摘要及已关缺口差异；route/selection/layout 恢复矩阵；
必要版本 delta 与兼容 fixtures；C1–C4 精确 case→文件→命令→oracle 清单；
四视口固定尺寸与真实样本登记；隔离输入/输出/超时/清理规则；一个 writer
文件表。缺任一只能继续准备文档，不得将“已有组件”作为 implementationReady。

## 4. C1–C4 精确分工提案

下表是未来文件分工建议，不授权本贡献者写入。P 内同一大文件含 outline、
timeline、graph；**不能据包号开三个 writer**。沿用现有文件先集中串行修改，
仅确需拆分才由主 writer 做一次窄拆分。E/src/runtimeClient.ts、app.py、
workspace/main.tsx/style.css、sidepanel/main.tsx 都由同一整合 owner 控制。

| 包 / owner | 既有文件写域与建议新增测试 | 交付 / 不包含 |
| --- | --- | --- |
| C1 frame/axis：UI 主 writer | P/ComprehensionViews.tsx（SemanticOutline/ChapterDisplayFrame/FrameStack/Timeline options）；E/entrypoints/workspace/style.css；P/MediaDisplayGeneration.test.tsx；建议新增 P/MediaTimelineView.test.tsx | 图文同章但分清语义引用和 display；固定 frame 占位尺寸，失败不冒成功；轴仅视频相对时间，0/跨小时/长片正确。不改 decoder/缓存；F3 已修的 display seek 不重复实现 |
| C2 navigation/seek：同 UI writer | P/ComprehensionViews.tsx（Timeline/seek consumers）；P/MediaWorkspaceShell.tsx（binding/回执边界）；P/MediaJumpbackController.ts、mediaDisplayTarget.ts（仅实际接口缺口）；新增 P/MediaTimelineView.test.tsx 的交互用例及 P/MediaSeekScope.test.tsx | wheel 横移、pointer drag、zoom/fit、上下一章、Home/End/Arrow/Page 等价路径；frame/node/Ask citation 真 seek 与失败反馈。目标摘要/rational 遵从 D1；不新增公开 receipt 字段冒充帧证明 |
| C3 relations/layout：Runtime owner 后交 UI writer | 必要时 M/comprehension/service.py（_mindmap/新版本投影）、synthesis.py/quality.py（仅经批准的关系生成/验证）、R/navia_runtime/app.py（只有已批准 API delta 才改）、E/src/runtimeClient.ts；P/ComprehensionViews.tsx（mindmapFlow/受控 nodes/tree）；建议新增 P/mediaGraphLayout.ts、对应 .test.ts、P/MediaConceptGraph.test.tsx；R/tests/test_v3_media_comprehension.py 受影响用例 | 真概念节点/有据关系、端点闭合、拖动保存重开、树形等价；layout adapter 独立于事实。Runtime 合同 delta 先审，沿用 provider/预算不扩权。不得只给章节链换标题 |
| C4 integrated/recovery：UI writer + 只读 QA | P/MediaWorkspaceRouter.ts/.test.ts、MediaWorkspaceShell.tsx/.test.tsx、evidenceReturn.ts/.test.ts、MediaAskRace.test.tsx；workspace/main.tsx/style.css；sidepanel/main.tsx 仅实际入口缺口；建议新增 E/e2e/v3-stage-c-workspace.mjs 和 E/e2e/lib/v3StageCOracles.mjs | 直达/刷新/Back/关闭重开、断线恢复/取消终态、Ask 上下文、dialog/focus、四视口/Axe/像素和真实 seek。无 Know 扩展、导出重做或 Settings 大改 |

实施顺序建议：C0 裁决并审查版本 delta → C1 → C2 → C3 → C4 统一出门；
C3 关系数据设计可先准备，但产品写入不与 B6AE-C 重叠。定向用例在包内
连续修复，稳定后一次合并重资源门、一次独立审查；不是每文件 checkpoint。

## 5. 现有命令与未来入口

**以下产品命令本轮均未执行。** 现有测试文件已定位；命令可由未来获准包调用，
不代表本机依赖或其全部 oracle 已验证。cwd `apps/chrome-extension`：

```sh
npx --no-install vitest run src/modules/media_companion/product/MediaWorkspaceRouter.test.ts src/modules/media_companion/product/MediaWorkspaceShell.test.tsx
npx --no-install vitest run src/modules/media_companion/product/MediaDisplayGeneration.test.tsx src/modules/media_companion/product/mediaDisplayTarget.test.ts
npx --no-install vitest run src/modules/media_companion/product/MediaAskRace.test.tsx src/modules/media_companion/product/evidenceReturn.test.ts
npm run typecheck
npm run build
npm test
```

仅 C3 实际改 Python 时，cwd `services/local-runtime`，解释器身份预检后：

```sh
.venv/bin/python -m pytest tests/test_v3_media_comprehension.py tests/test_v3_grounded_comprehension_v2.py -q
.venv/bin/python -m pytest tests/test_v3_b6ae_p4_display_api.py -q
.venv/bin/python -m pytest tests/ -q
```

影响 sealed harness/display 组合才追加仓库根
`node scripts/stage_b_b5_3/test/run_offline_suite.mjs`，不能每次 CSS 改动重跑。
所有重资源串行，原失败/补跑/skip 分开保留。共享 UI 改动批末 EXT-all；
浏览器受控包才使用 `npm run build:e2e`，不把桥接构建当生产无桥证明。

现有 `node e2e/v3-media-ux-deep-acceptance.mjs` 只是旧入口定位，**不能直接复用
为 C 验收**：默认固定 taskId、`.navia/navia.sqlite3`、固定 profile/端口，启动
Runtime 与可见 Chrome；只 1280×900，检查图片数/图节点数和 Axe，PNG 字节数
不是非空像素/源图真实性。缺 wheel/drag/keyboard/持久化/真实 seek 分母。
不允许本轮运行，也不允许未来 C runner 隐式读取这些默认值或历史任务。

GC-B6AE-C manifest 已指定 `node e2e/v3-b6ae-local-player.mjs`（createEntrypoint）。
本次有界文件枚举未见该入口；它仍由 F3 建立，不能宣称现有可执行/已通过。
C0 重读交回，复用其真实播放器/像素能力，不让两个包各造一个假播放器。

### 需要新增的 Stage C E2E 入口（未存在、未冻结）

建议入口 E/e2e/v3-stage-c-workspace.mjs：一个生产 UI runner，两个显式 mode：
`local-synthetic`（新 owned 输入/DB/profile/loopback）与 `authorized-real`
（绑定 C packet 的 fresh 样本、build/授权/权限）。不默认回落到私有 task；
不得用网络拦截伪造生产 frame/seek/semantic 成功。离线合成只证明交互，不
冒充真实内容质量或六源分母。缺 decoder/player/安装依赖时阻塞，不 skip-pass。

拟议 argv 必需项：mode、case-manifest、input-manifest、output-root、run-id、
build identity；cwd 固定 E，禁止自动搜历史产物，owned profile/DB 使用 fresh
根；sample manifest 明确 task/revision/semantic/display/source/媒体 hash 关联。
本稿不提供一条假装可执行的新命令；C0 必须先实现并审查 parser/fixtures，
再把确切命令、存在的输入文件、逐 case 超时与总预算写入正式 packet。

runner 需统一 own spawn error/timeout/exit/cleanup，输出 case 结果、事件/
console、route/binding、窗口/节点坐标、图像/pixel hash、实际 seek observation、
Axe 与 cleanup receipt。没有真实媒体或清理失败均非正向；日志不含秘密、
原媒体/绝对私有路径。四视口顺序执行，保留失败收据，不借截图失败静默重试。

## 6. E2E case 与正负 oracle 候选

建议固定视口为 360×800、420×900、768×1024、1280×900（高度是本稿建议，
宽度来自现行计划，正式 C0 固定）。覆盖 sidepanel→workspace 入口及实际
workspace 宽度，不能把宽浏览器内缩小一张截图当 narrow sidepanel 证明。
基础样本含：同源多章带真实帧、稀疏章/display-only 帧、旧只读任务、另一个
task、失败/取消/待发布态、长片密集 moment/长节点文本；不得改 frozen 分母。

| Case / 操作 | 正向事实 | 必测负向 / false-green oracle |
| --- | --- | --- |
| C-R 路由与选择：Chat 打开→章节 query→证据→Esc/Back→reload/reopen | 单 hash；章节展开；task/revision 不漂移；回原触发点，direct-open 有安全返回；旧任务仍读 | 错 task/evidence/chapter、非法 query、第二 hash、跨任务返回记录；旧 projection 不伪装 current；只比较 URL 不算内容身份正确 |
| C-F frame：展开每章，冷加载/失败/换代 | naturalWidth/Height>0，认证 frame route 与 manifest PNG/pixel/hash 对应；语义引用和 display 角色可辨；加载前后稳定框；换代释放旧 URL | 401/404/撤销/manifest 错绑/迟到 blob/邻章图/重复帧不能补覆盖；失败显示可操作状态而非旧图成功；不以 img 数量认定真实 |
| C-T relative axis：0/跨分钟/跨小时，wheel/drag/zoom/fit | 实际 vis range 随事件变化并有屏幕位置变化；标签只相对时长，无 2020/日期；fit 全片、缩放受界；加载图片不重置窗口 | 到边界不溢出；时间线外 wheel 不劫持页面；destroy/remount 不重复监听；tabIndex=0 或 synthetic dispatch 单测不算键盘通过 |
| C-K 键盘：Tab 进入 toolbar/axis/tree，Home/End/Arrow/Page/Enter/Space/Esc | 可见焦点；时间线等价 pan/zoom/选章/seek；tree roving 单焦点，展开/折叠后焦点可达；drawer/dialog 返回原控件 | 不吞 input 的方向键/Space，不锁死页面滚动；隐藏 child 不留焦点；graph drag 有键盘等价移动/重置且可保存；没有 pointer 才能走的主线 |
| C-S 五入口：chapter/moment/frame/node/Ask citation，每类至少两次 | 同 task/source/cid/part 真实播放器回读，原普通 seek <=2s；播放变化后 <=1s 更新 cursor/current chapter；display exact target 按 D1 半开窗/rational/digest，并观察实际呈现帧 | wrong part/source、越窗/旧代际、portal 消失、command 拒绝、超时、迟到回执均非成功；display 不能用宽松 2s 替代 exact/pixel；只有 sendMessage/commandAccepted 不算完成 |
| C-G graph：pan/zoom/fit/选节点/拖动→离开→reload/reopen | 关系端点/引用闭合，区别因果/对照等真实关系与树层级；坐标真的改变且重开保持；semantic/content hash 不变；键盘树可读同一关系 | 孤儿/重复节点、缺 evidence 边、不支持关系拒绝；坏 layout/旧 hash/另 task/存储失败安全回退；默认章节链/单纯 nodesDraggable 属性不算关系图或持久化 |
| C-X 断线/取消/恢复与 Ask | Runtime 断线清旧内容/控件，重连重读；取消不显示旧 ready；保留同绑定问题编辑态，回答引用可返回原证据 | navigation/换 revision 后异步 read/seek/Ask 回答不污染新任务；重连不自动合成/发请求；失效内容不能仅灰掉仍可 seek |
| C-V 四视口 + Axe | overview/outline/timeline/graph/Ask/evidence、dialog 与错误/恢复态逐项截图；Axe serious/critical=0；文本可读、控件互不遮挡；graph/timeline 非空且可操作 | 不用 PNG 长度或 DOM count 认定非空；量测 bounding boxes/scrollWidth，允许画布局部滚动但不能整页溢出；长字/焦点/缩放后不遮挡；Axe 不能替代键盘与真实像素 |

真实 seek 呈现建议复用 F3 的 owned 合成视频，含可辨时序帧/PTS；正常 UI
点击→生产 controller/portal→真实 HTMLVideoElement，观察 requestVideoFrameCallback
或等价实际呈现与帧像素、目标摘要、帧时间同源。真实门户采用批准样本的
生产观察，不绕过 portal 身份校验去挂假的 success bridge；若需本地 test
adapter，必须 test-only 且证明 production 不可达。不能把本地播放器通过
报告成真实 B站通过。普通 seek 的旧容差与 display exact 是两类 oracle。

性能沿用现行 UX 计划的低资源方向：8 GiB/no GPU、投影到可交互 <=2s、拖动
不持续 >=200ms 阻塞；本稿未测、不新冻结。C0 仍需明确硬件、长片、测量起止、
DOM/内存预算和异常处置，不以静态页面 render time 冒充生产体验。

## 7. 到 H-preview 的最小完整可用主路径

这是完整主线而非展示原型：授权样本的真实任务已发布 → Chat 清晰状态/摘要
进入同 task overview → 展开章节并区分代表图与语义引用 → 在相对时间线用
wheel/drag/keyboard 找到中后段 → 点击帧实际 seek 并看见正确画面 → 切关系图
选概念跳回、移动布局后重开保持 → 提一个跨章问题，答案证据可到详情并 Esc
返回 → 掉线/取消/换任务后无旧任务可操作。四视口和键盘均可独立走完。

不要求此时 Know/D 全部验收，但不能删除已有 Chat/Know 入口、历史读者或
Manual Runtime 边界。C 内只修实际依赖的最小 R/K 接口，跨 owner 扩展先交协调。
内容生成沿用已通过 Stage B 的事实/预算/授权，不为 preview 重新走旁门合成。

H-preview 前必须有：最终 C 同 build/candidate 绑定、C0–C4 case 收据、真实
frame/seek/四视口/Axe/键盘、失败与 cleanup 结果、PRD 对照、独立出门审查无
阻断缺口；所需真实动作在 C packet 的有效权限内。预览计划 20–30 分钟，
只做展开章节/截图/时间线/节点跳转/跨章问答反馈，记录可理解性与阻断项。
**不签 H01–H10，不替 E3，不用用户判断代补缺失播放器或机器证明。**

### 交回主协调的待决项（不是新的阻断审查结论）

1. B6AE-C/F3 交回后，哪些 display/身份/像素缺口已闭合，仅保留真实 delta。
2. 概念关系数据是否仍缺：若缺，由谁持有版本 delta 与兼容审查，禁止 UI 猜边。
3. layout 本机持久化、query 选择、恢复/删除/冲突策略；不默认增 Runtime API。
4. 固定四视口、真实交互样本/权限、旧计划 3×12 问等义务归属与可复用证据；
   不用本稿 case 表缩减现有分母，H-preview 反馈不作 E2/E3 签署。
5. 新 runner argv/输入/超时/输出/owner、F3 能力复用与 production 无 test bridge。

本贡献者不作独立 C 审查；下一 owner 为主协调 Codex，当前产品 writer 仍
ClaudeCode。此刻仅交文档建议，不派发 C、不运行候选、不更改任何机器权限。

## 8. 停止时全 V3 大纲（只读 report）

以下摘自本轮 exit 0 的 delivery-plan report；“未完全核实”不是零实现或百分比。

| 子阶段 | 状态 / 子项 |
| --- | --- |
| V3-0X 规格合同；V3-1 页面/会话/凭据 | 基线，最终集成未证；各未完全核实 / 3 |
| WP0；WP-A；WP-B | 指定范围已过；各 1/1 |
| V3-2-4 媒体/ASR/视觉/TaskStore | 基线，最终集成未证；未完全核实 / 3 |
| Stage A | LIMITED、残项保留；未完全核实 / 2 |
| Stage B B5 | 指定范围已过；1/1 |
| B6AE D1 | 合同门已过；2/2，不是产品接受 |
| B6AE I1 / GC-B6AE-C | 当前集中纠偏，独立收口未过；未完全核实 / 6 |
| B6 fresh；独立 review/sentinel；B7 | BLOCKED；0/3、0/2、0/1 |
| Stage C C0–C4；H-preview | BLOCKED 0/5；计划未执行 0/1 |
| V3-1.4 Runtime R0–R3；V3-4.1-5 Chat/Know K0–K3 | 代码存在、验收未确认；各未完全核实 / 4 |
| Stage D D0–D4；Stage E E0–E4 | BLOCKED；各 0/5 |
| V3-6；V3-7 | BLOCKED；0/3、0/1 |
| V3-CLOSEOUT-R | 必做、计划未执行；0/3 |
| WP-C tabCapture | 明确延期；0/1，不能计已完成 |

完成：一份 C0 准备贡献，未认证任何产品行为。剩余：B6AE-C→独立 I1→fresh
六源→正机器门后独立 review/sentinel→B7→获准 C0–C4→H-preview；随后 R/K、
D、E（含 E3 正式人工及 Chat/Know/Manual Runtime）、V3-6、V3-7、CLOSEOUT-R。
最后产品门仍 GC-B6AD。下一人工节点 H-preview 有前述前置；正式人工仍 E3。
