# 同一完整预览包：新闻页问答误路由与假绿纠正

这是已实际定位的产品和验收缺陷，优先于完整媒体集成；不是新开发阶段。
W7所有DATA已于2026-11-30T06:36:24.158Z精确删除、withinCap、Node退出，
自有终端已关闭。禁止读/恢复/复用W7及更早目录，禁止重试该运行。
只读的真实事实在公开terminal/cleanup/semantic-correction三个文件，原件不改。

## 直接因果

- 实际NASA QA界面显示冻结DEFERRED_MESSAGE，而不是回答。
- 原函数runtime_profile.detect_deferred_intent("根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。", "page_qa")
  离线直接返回realtime_news。原因是关键词新闻优先于已绑定当前页面的问答语义。
- app.py chat_stream已经有session active_page和intent，但原调用未用其区分
  当前页面的问题与请求实时外部能力。deferred_intent_events发送既有
  intent.detected {provider:runtime_profile,status:deferred}再delta/done，无fallback字段。
- 私有web_preview_runtime.py只看error/fallback/done，忽略structured deferred，
  将其错误标成model_stream_complete。4admissions绝不等于4Provider请求/模型成功。

## 本次唯一写入者与范围

ClaudeCode owns exactly:
1. services/local-runtime/navia_runtime/runtime_profile.py 的实际deferred路由判定；
2. services/local-runtime/navia_runtime/app.py chat_stream的最小上下文接线；
3. 对应已有tests/test_v1_5_runtime_profile.py，必要时一个同目录聚焦新测试；
4. scripts/stage_b_b5_3/web_preview_runtime.py 与test/test_web_preview_runtime.py；
5. scripts/stage_b_b5_3/webpage_preview.mjs 的实际receipt消费者与其
   test/webpage_preview.node-test.mjs。
Codex owns治理/当前文档，不竞争上述代码。不得使用旧source-return任务的额外写权。
其他产品/合同/历史证据只读。下方同包补齐明确扩展前端范围；稳定后仅一次typecheck/build:e2e。

## 同包补齐：普通输入与混合能力请求（2026-11-30）

ctx_1cb8a0a769ef已交回离线结果，尚未独立资格化，源READY仍为false。
协调者直接纯函数复现：page_qa + active_page下，“根据当前新闻，帮我生成PPT”
和“只依据本页新闻，帮我改代码”都返回None。首个主题命中掩盖后续真实能力请求，
不是需要扩大模型权限的情形。保持拒绝语义，修正判定而非改问题避开关键词。

Claude仍是同包唯一写者，额外精确范围：
- apps/chrome-extension/src/chatIntent.ts 及 chatIntent.test.ts：从main.tsx提取最小
  普通输入分类/上下文判定，不建设新的路由平台；保留已有非相关intent语义。
- apps/chrome-extension/entrypoints/sidepanel/main.tsx：消费同一helper，实际普通输入
  的页面新闻/天气QA能请求当前页面上下文；question bridge不强行page_qa掩盖误路由。
- 既有runtime_profile.py及已准入测试：混合主题+code/PPT/research/search的真实能力
  拒绝不被首个主题命中短路。前端不是安全权威，后端仍独立拒绝伪造hint。

聚焦准出：普通自由输入与bridge同源、页面新闻/天气正例、两条已复现混合负例、
无active_page仍保守、真实外部请求仍拒绝；原source-return/current-session绑定不退化。
只跑受影响L0/L1，稳定后一次前端typecheck/build:e2e；不每个小改跑全套。
不得用--noconftest冒充完整受守卫回归；该模式已有结果仅是带显式隔离的局部诊断。
完整回归前环境守卫PARTIAL须以原设计合法入口解决，不改/跳过守卫，不读旧DATA。
不启动任何浏览器/Provider/Cookie/媒体，不消费未来B单次图谱选择，不改冻结契约。
完成本轮同包修正后由非贡献者统一审查，再继续完整媒体集成既定路线。

## 最小架构与准出

1. 用实际Runtime session绑定的active_page、解析的task/context intent区分
   “网页内容的主题”与“要求实时外部能力”。当前页面新闻/天气等主题的有依据
   问答不能因词汇被提前拒绝；不通过改测试问题避开新闻字样掩盖产品缺陷。
2. 不可只凭调用方任意intentHint就放行真实搜索/联网/实时天气/Agent/tool请求。
   保留显式DEFERRED_INTENTS、无授权上下文、真正外部能力请求的拒绝行为，
   保留工具禁用、现有消息/公共事件/公共schema/公开API/阈值/预算。
   若变更确实触及冻结契约，先给精确冲突，不悄悄重冻结。内部纯函数可最小扩参。
3. 观察器必须依据原有structured事件判定本地deferred，不做回答正文关键字扫描。
   凡用于归因的intent/state事件也必须绑定本次session/request；错误/未知归因
   fail closed，第一deferred/fallback/error/unknown锁存停止后续admission。
   正常delta+done但有deferred标记永远不是model_stream_complete。
4. 收据只记录布尔、计数、封闭枚举；不得新增正文、Provider身份、路径或秘密。
   私有schema如需版本化如实升级，公开schema/SSE不改；旧收据历史兼容不等于
   可用缺字段旧值资格化新运行。未来所有新生产者与消费者端到端对齐。
5. 必须驱动真实原route与真实observer组合：本页新闻问题+有效绑定确实进入
   模型stub；真实外部搜索/实时能力仍不调用stub；原deferred事件序列被拒为
   本地响应并停止下一请求；同文本若由真实模型stub输出不能仅凭文字误判来源。
   保留身份、split frame/无效SSE、fallback、超时/取消/退出/cleanup既有义务。
   所有stub/Httpx仅本地，不做真实网络、Provider、Cookie或媒体动作。
6. 受影响L0/L1期间仅聚焦测试；生产Python变更所需完整Runtime回归在整个修复包
   稳定/冻结后的集中PREVIEW-FULL执行，不每个小修重复全量。报告这一未跑义务。

## 交付与继续路线

报告实际owner/函数、case→owner、命令退出、最终摘要与残留风险；不得将原W7
readyEver真改签为语义通过。当前没有任何可见/付费运行许可由本任务产生。
源码审查/焦点测试是内部转换，之后继续完整媒体集成设计（准备任务
242-full-media-integration-planning-task.md），不用USER再次说继续。
USER已选单次fullC3 B的graph1/sharedfamily8/retry0，不在本任务消费或扩大。
CLI429停止该CLI，无自动重试/换key/model/session。手工补丁优先apply_patch；若CLI
环境无该工具，明确报告使用的可追溯diff方式，不声称已用不可用工具。

Placement: this machine (local), current Navia workspace.

## 429后的确切恢复点（不得自动重试）

task_3af1a2177187 / dispatch ctx_e269b9ab781e 已worker-stop确认stopped、process_stopped、
liveness exited。后续只有实际额度恢复通知或USER明确变更该source owner才能恢复。
不新建Task绕429、不换key/model/session、不把Claude429当产品Provider429。

已知半成品：runtime_profile/app接线已改；private观察fact已写v2/deferredStatus，
但deferred检测未插入，Node消费者仍v1，测试闭环未取得。这些源文件原样保留。
Codex独立纯函数对照：本页news返回None（目标），但“根据当前页面，请实时查询
北京天气”“只依据本页，帮我改代码”“只依据本页，帮我生成PPT演示文稿”也均
返回None，违反应保留的能力拒绝。不能仅以news正例认为规则已闭合。

恢复测试必须在import navia_runtime.app之前设置全新owned临时NAVIA_DB_PATH及
其他必要隔离根，禁用真实网络/secret store。先前转录中的手工TestClient未显式
声明这个环境；原app默认SQLite持久库且session使用INSERT OR REPLACE，存在
fixture污染风险，实际工作者继承环境和影响UNKNOWN。未读用户正文或擅自回滚/
删除原库；不得宣称“原始配置/数据肯定未动”。只读审计需保留这个不确定性。

另外generic coreProvider=mock路径产生page.answer内部工具事件，并不能单凭
delta/done证明一个模型stub真的被调用。应通过真实llm_direct边界注入本地HTTP
client/stub并断言调用计数；全程不访问真实Provider或真实凭据。保留当源文本与
DEFERRED_MESSAGE相同但实际由模型stub生成时不靠文字误判的反例。
