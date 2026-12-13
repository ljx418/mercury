# 同包最后两项审查纠正及生产 URL 对齐

接续ctx_72273f3b4622，保持原workcard/五项纠正范围和全部offline边界。
第二次Epicurus独立审查确认前次session/sender/tab/deadline/精确tab修正有效，
仍有两个材料问题。不能靠再加入口reset绕过实际绑定变化；先从生产状态所有者
画清switch-start→await→actual-session/source-commit→late-result顺序，再作最小改动。

1. Oracle精确tab的DOM观察必须在同一回调返回location.href，并匹配bound URL。
   先前tabs snapshot的URL不可与之后另一个文档的DOM拼接成returned。补tabs facts
   后导航的反例；无重试、无本地标记注入。保持既有绝对截止/abort。
2. UI失效必须绑定实际(sessionId, sourceUrl)变化/切换epoch，而非只在hydrate
   开始前和手工submit入口清空。具体补两个顺序：hydrate等待时A又发return，B
   落地后A晚到；自动ensurePageContext提交/刷新改变来源后旧success不得残留。
   测试驱动实际使用的state owner及其生产接线，不仅文案包含；勿引入新平台。
3. Coordinator另发现生产非E2E native路径为sidepanel.html，syncView会写#chat。
   当前sender只接受空后缀或?后缀，故合法sidepanel.html#chat被误拒；用结构化URL
   精确比较extension origin与sidepanel pathname，允许合法query/hash，继续拒绝
   sidepanel.html.evil/其他文档/foreignextension等。补生产非E2E带hash正例。

Focus语义：目前唯一窗口fallback可保留，但不能称为真实focusedWindowMatched。
单列window proof模式如observed_focused/single_window_fallback；focus未知保持未知，
资格条件可明确使用唯一窗口策略，不新增调用/重试，也不降低多窗口拒绝行为。

这仍是原scope内部修复，不增加文件所有者，不真实运行/模型/Cookie/媒体操作。
只跑受影响用例；先稳定最终delta，再一次typecheck/build:e2e，勿重跑环境/Runtime/
全StageB或全frontend。报告具体生产owner、拒绝反例、命令退出和实际文件摘要。
当前没有授权新Provider探针。source-freeze完成交协调者最终审查和集中预览准备。

Placement: this machine (local), current Navia workspace.

## 最终审查发现：同因两次，先收敛所有权

本轮Epicurus确认前项均有效，仅剩refreshChatSessions({commitSessionId})晚到
竞态：A自动提交刷新等待→USER已切到B→A刷新返回→1665无条件commitA，
B显示id/source没变，effect不再触发，B按钮实际返回A。必须补这个顺序反例。

不要再逐个异步入口添加重复binding写入者。根因是来源返回ref与真正可见的
currentSession由多个回调分别维护。优先最小架构收敛：仅从实际选中的
currentSession.id/pageRef.url同步一份binding（适用的layout effect/同一可见状态
commit owner），create/hydrate/refresh等只更新原有会话状态，不再自行指定
source-return绑定；后台会话权威校验和request identity保持。若采用其他更小
修正，必须证明旧刷新不能写入当前可见绑定，且不留下新的重复权威。

集中检查A→B→A、同A更新source、hydrate等待中新return的现有义务是否仍在；
不要因此扩展新竞态平台、全UI重写或隐式改变产品会话选择语义。
测试替换须保留原义务并说明case→生产owner，不能因数量下降隐藏丢例。
只跑修改影响的state/wiring/oracle用例，不重复未变environment/operator历史测试。
最终稳定后typecheck及构建一次；此后普通源码review无需再为未变代码构建。
