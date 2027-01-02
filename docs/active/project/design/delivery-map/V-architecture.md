## V4 · 目标架构、代码框架与技术决策

### 2027-01-02 · 现行设计：本地 AgentCore 编排，知识服务持有事实

现状：navia_runtime/app.py 已有 run_agentic_turn 与 run_core_provider_turn_async；modules/agent_loop/runtime/core_provider.py 已有适配器、预算与事件。Pi 聊天配置禁用工具，不能把已接模型等同于已接 Skill。modules/v4_catalog/api.py 已有星图定位、解释、来源观点、笔记与批次入口。sidepanel/main.tsx 仍分三个面板。目标是补上任务协调与个人知识持久化，不另起进程、另建聊天框或重写 Runtime。

用户意图/快捷动作/授权同步事件 → 现有 Runtime 内知识任务 → 按需选择 Skill → 受限领域 API → 证据包 → 可选 API-LLM 草稿 → 引用核对 → 用户保存 → SQLite 局部更新 → 星图与搜索共享结果。

- AgentCore 持有任务目标、当前片、范围、步骤和中断点。先把一个按钮绑定一个技能，再接显式自然语言选择；可判断的操作直接走 API，不为每次点击加规划调用。不确定只问一个消歧问题。普通检索、缩放、重开不调用模型。
- Skill-Lib 是本机技能来源接口，未指定具体仓库。按 [Agent Skills 规范](https://agentskills.io/specification) 读取 SKILL.md 的 name、description，按[渐进加载](https://agentskills.io/client-implementation/adding-skills-support)仅在命中时读取正文和必要参考。先内置一个 compare-evidence，再按重复任务抽取 capture-insight、review-inbox。首个技能只读两片，保存先复用同一确定性写入命令。版本、入口与可用工具由应用登记。支持显式导入审查过的本地目录，不扫描开发者技能、不自动运行脚本或远程代码。改提示和步骤不改界面；新增工具才改应用。
- API 负责真实检索、证据定位、预算、媒体、持久化和撤销。复用现有服务函数与注册表，不在 Runtime 内回环 HTTP。模型仅接收必要片段与短引用，负责解释差异、提炼条件和提出待确认联系。没有可用模型时返回原证据并排，不声称 AI 理解；不改变全局聊天工具策略，不自动换供应商。
- 同一资料空间内按平台、视频、分集识别来源，收藏夹为多对多成员关系。内容版本决定派生成果复用，标题变更不触发重读。保留既有媒体分段和视频级预算。按夹记录分页与同步游标，页和成员同事务提交；缺页不判删除，崩溃续接，撤权即时停止展示对应依据。
- 分开保存来源事实、可重算投影、用户修订。个人节点有稳定身份和版本，修订引用原证据而非覆盖模型结果。删除派生节点用隐藏记录防止重算复活，删除个人内容可撤销。撤源保留个人文字，失效引用不再返回正文。旧手动收藏以原 ID 兼容读取，迁移可重复执行、不破坏旧版。
- 图是知识的视图，不能反向生成事实。复用现有 React、D3 和本地索引。仅重算变化来源涉及的节点、关系和专题。DataService 只提供可撤回的文档引文，不参与 Navia 启动与基础成图。

复用顺序：本仓已有能力 → 开源格式/组件 → 少量适配代码。可参考 [公开技能样例](https://github.com/anthropics/skills)，逐项核许可证、离线依赖、数据去向。首条任务无需通用插件市场、任意代码执行、第二套 Agent 框架或向量平台。

### 开源复用决策（2027-01-02，替代新增框架清单）

USER 定案：U1，按需 U2；M1 保底、M2 对照、M3 候选小试；K2 优先，K1 精确通道保留；A1。以下是设计选择，不代表已安装、已获新推理授权或已经测得收益。以下为复用参考，A2 不排期，U3 和 DataService GraphRAG 仅列为 V5 备选。

|方向|首选及复用方式|可切换方案及触发条件|
|---|---|---|
|U1 上下文阅读|React 19 / WXT 内复用已有对读。先用原生选区和引用按钮；遇窄窗遮挡用 [Floating UI](https://floating-ui.com/docs/autoupdate)，只在打开期间监听；编辑确认需要模态焦点时用 [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog)，Portal 留在扩展容器内。|U2 高频划线批注：试 [Recogito Text Annotator](https://github.com/recogito/text-annotator-js) 的 React 包和[许可](https://github.com/recogito/text-annotator-js/blob/main/LICENSE)。仅负责选择与呈现；先确认折叠后重开原句仍准。V5 的 U3 富文本和 @ 多条引用评估 [Tiptap Mention](https://tiptap.dev/docs/editor/extensions/nodes/mention)。不重做聊天框。|
|M1 证据优先总结|vision/sampling.py 已有场景与时间预算，vision/ocr.py 已有 RapidOCR/ONNX。先从既有转写、OCR、关键帧按时间和来源取证，复用已发布结果。参考 [LangExtract](https://github.com/google/langextract) 的原文区间追溯，不直接启用多轮抽取。|M2 小规模在允许的媒体上对比 [PySceneDetect AdaptiveDetector](https://www.scenedetect.com/docs/latest/api/detectors.html) 与原采样，同等帧预算看独有数字和限定语找回、重复帧及耗时。镜头切换不等于章节；静态幻灯片保留周期采样。M3 新模型看图或重做摘要另计授权，不把抽帧当多模态理解。|
|K1 中文概念候选|保留 content_index.py 的 instr 精确命中。先用已有概念、可解释名词短语与出处；噪声多时试 [Jieba](https://github.com/fxsjy/jieba) 的 TF-IDF 与显式词性设置，不能沿用含动词的 TextRank 默认值。[RapidFuzz](https://github.com/rapidfuzz/RapidFuzz) 只提示疑似别名。|关键词排序或耗时不够才试本机 [SQLite FTS5/BM25](https://www.sqlite.org/fts5.html)，分词列与精确通道并存，trigram 的 MATCH 不覆盖两字查询。K2 优先试 [BGE-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5)，先仅嵌入短观点、章节，验证本机离线模型和内存，再考虑向量扩展。相似不能证明同一对象或立场。|
|A1 技能|沿用 agent_loop 与现有 provider，内置 [Agent Skills](https://agentskills.io/specification) 格式，静态登记一个技能，复用本机解析能力。[skills-ref](https://github.com/agentskills/agentskills/blob/main/skills-ref/README.md) 官方仅供演示，不作为生产依赖。|A2 仅在多技能出现重复类型和适配代码后再评估 [Pydantic AI](https://github.com/pydantic/pydantic-ai) 或 [Instructor](https://github.com/567-labs/instructor)，不并行维护两套调用栈，不隐式重试。|

**可借鉴而不整体接入。** [Karakeep](https://github.com/karakeep-app/karakeep) 的收件箱式整理、[Trilium](https://github.com/TriliumNext/Trilium) 的关联笔记用于交互参考。现有 D3-force 管探索，已有 @xyflow/react 只在确有手动连线需要时试局部编辑，不做第二份全图。[TanStack Virtual](https://github.com/TanStack/virtual) 等到实测长列表渲染慢再用，保留查找、焦点与滚动恢复。[VideoRAG](https://github.com/HKUDS/VideoRAG)、[LightRAG](https://github.com/HKUDS/LightRAG)、[GraphRAG](https://github.com/microsoft/graphrag) 可参考跨来源召回，不另建并行索引、处理全库或默认外发。

### K2 先行与 M3 隔离

原型可保存后先做 K2，不等整夹入库或完整导航。复用内容索引的资料范围和来源版本，只为可读取的短观点、章节生成本机向量。按空间、来源版本、片段与模型版本复用；授权过滤在召回前生效，返回前重查。小库先本机相似度检索，按来源去重、按名次融合，保留精确命中及原句。模型缺失、超资源或索引重建中回退 K1 并明确状态。撤权同步失效，不能仅靠页面隐藏。向量不写为事实边。

M1 固定语音、OCR 与原采样；M2 只换采样；M3 固定较优证据包，只比较额外视觉或结构化理解的收益。三者独立记录，不同时更换采样和模型。复用可比历史响应或获准本地离线候选；没有可比条件就标未测，不能用模拟响应替代。不接管生产调用链。

V5 只预留 DataService 可选 GraphRAG 查询：先核实现有实现和许可，在相同问题上与 K2 对比跨文档证据增益。沿用空间、版本、段落、撤权合同，不复制图数据库，不让 Navia 依赖对方启动。

### 迭代边界：一条对读路径，不做第三个阅读器

第一版按下列位置改，名字为职责建议。沿用现有模块，不要求一层一个目录。

|已有实现|要补的最小差异|不要做|
|---|---|---|
|v4_catalog/topic_discovery.py → recommendations|沿用 currentVideo 和 query，推荐理由可见，先让用户确认或换片；跨视频排除同一视频的其他分集|不要把单个 folderKey 当多个夹，扩范围前先在查询端支持并校验|
|topic_resolver.py → resolve_pair|沿用两侧精确引用、原文、画面与版本。手选、推荐和 Agent 的完整引用都走同一解析路径|不放宽双来源约束；估计时间不是精确时间；多来源先换对读对象，不做两两全量预计算|
|gallery/ManualPairTopic.tsx、SourcePairReading.tsx|保留手选与轻量来源对读。共享一个对读结果和“记下判断”动作，片段能无歧义解析时才转入完整对读|不要混用两路选择态或把轻量并排升级为已证明关系|
|galleryPairSession.ts|仅持有窗口位置与引用。重开按持久 ID 回读内容，再解析有效出处|不用窗口缓存保存用户知识，不依赖当前图坐标|
|store.py → upsert_note、旧 V3 KnowledgeItemsPanel|单视频笔记和旧收藏保留。优先查现有可跨源持久化能力；若没有，最小新增个人判断记录和有序引用，沿用 SQLite|不把判断复制到两条笔记，不用 topic/correct 存个人文字|

**写入一次，按需读取。** 保存时在短事务内写个人正文、引用、修订与操作标识。先按 ID 可读；星图、全文搜索只是派生视图。现有索引可复用则更新该条，否则首版先查本人的小型记录集。图刷新失败显示“已保存，待更新”，重开按修订补齐，不再次提交。个人节点即使没有有效外部引用也可独立存在。无需消息总线或全库重编译。

**Agent 不挡住首屏。** 先用一次直接命令跑通同一领域操作；接入 Core 时用薄适配器调用原操作，不复制业务规则。无模型、断网或草稿失败，仍可选片、读证据、保存。任务切换后迟到结果不能覆盖当前选择或个人修改。快捷命令不是模型自主规划，不混报。只有同步等长作业使用现有持久队列；读操作直接响应，模型草稿另行返回。

**迭代成本标准。** 仅改变比较问题、措辞和分析步骤，用同一工具和结果结构做第二个技能变体，不改数据库、路由和页面。新增证据类型只扩对应读取和展示适配；新增外部动作才增加工具与权限。第二个真实用例出现再抽公共层，若为改提示就要同步改三层，先收回耦合。不把 SKILL.md 当可执行程序：无模型路径由已登记动作执行，有模型才解释技能指令。

### 2026-12-31 · 单装可用的数据流（目标）

平台适配器 → 分集/内容版本 → 多模态证据 → 观点与论证 → 内容域实体、概念及关系 → 专题与星图投影 → 插件、工作台。现有 V4 Catalog 和 Runtime 管理证据、版本与派生状态；前端只持有可失效的视图和阅读位置。视频时间轴、图文页序及原文段落是不同定位器，不把页序换算为秒数。

1. 优先读取已发布观点，按同一来源版本对齐语音、OCR、关键画面。保留原句、讲者、转述对象、反驳、条件、单位和比较范围。只有转写就按原文命中展示。禁止拼接不同分集的证据。
2. 由可独立解释的对象、完整名词短语或研究问题形成节点。句中谓词优先作有方向的边；保留确有定义的术语。词频、同名、子串与共现只作召回，不能直接命名群落、合并实体或证明关系。原文不改，低价值词仍可搜索。上下文不足保留分离。
3. 跨片对齐对象、时间、单位、基准与出处。有双方证据才展示解释性关系。分别计算知识显著性、个人关注、证据覆盖与搜索亮度；布局吸引力不改变事实。按来源版本维护反向依赖，只重算受影响节点和专题，旧响应不得覆盖新选择。
4. 资料服务是读取时附加的可撤回图层，不进入本地成图必经路径。独立安装、索引、凭据、模型和升级。撤权清除外部引用、缓存与仅靠外部来源形成的结论，不移除本域证据或笔记。
