# 同包继续：普通输入路由与能力拒绝闭环

继续task_3af1a2177187已恢复并交回的精确修复包，不是新用户门限。
先读242-page-qa-deferred-causal-correction.md全文，尤其同包补齐与恢复附录。
当前你仍是唯一产品写者，Codex只改治理/文档。不得竞争写者或恢复旧任务。

## 目标与具体缺口

1. main.tsx普通sendChat仍用关键词分类，新闻/天气本页问答被发成显式deferred。
   question桥固定page_qa掩盖此缺口。修实际普通输入链与桥的同源性；不得仅通过
   自动操作强制hint或换问题措辞达成通过。
2. 协调者纯函数已复现：active_page=true, intent/hint=page_qa时，
   “根据当前新闻，帮我生成PPT”“只依据本页新闻，帮我改代码”均返回None。
   scan的首个主题命中掩盖真正能力，不应由主题grounding豁免。保留拒绝规则，
   不新增工具或权限；无真实页面绑定/伪造hint仍不能绕过后端权威。

## 精确编辑范围

原卡Runtime/app/测试与private observer/Node consumer范围保持。
额外仅允许main.tsx、src/chatIntent.ts、src/chatIntent.test.ts。
提取最小原intent分类/上下文helper，保留非相关intent语义及source-return绑定。
如确需另一个已有测试文件，先说明具体必要性给协调者，不擅自广改。
文档仅更新你已有结果报告；治理文件由Codex维护，不重写旧历史结论。

## 验证与约束

- 同一helper必须被真实sendChat与测试消费；普通page QA的capture/context流程
  一并核对，不只分类字符串。保持显式外部搜索/PPT/code/research拒绝。
- 增加已复现的两条混合反例、页面新闻/天气正例与上下文缺失对照；按实际风险
  聚焦测试，勿造穷举平台。复用真实route/observer组合证明，不删旧负例。
- 仅受影响L0/L1，稳定后一次typecheck和build:e2e；不跑全Runtime/全StageB。
- 现有--noconftest聚焦结果只可标局部诊断，不是完整受守卫资格。不得关闭、
  修改、绕过conftest/bootstrap/原守卫，不伪造版本或摘要。完整环境问题由协调者
  另行依法处理；它不阻止当前纯离线路由修正，也不是向USER索取继续的理由。
- 零真实浏览器/网络/Provider/Cookie/媒体/graph/授权消费；不读任何disposedDATA。
  不改公共合同、消息、schema、预算、模型/凭据、历史证据；保护原脏改动。
- apply_patch优先；若CLI无工具，保留可追溯diff并披露实际编辑方式。
- 实际CLI429立即停止该CLI并报告；不得自动重试/换模型/key/session。

交回最终文件/摘要、case→真实owner、命令/退出、未跑义务。旧结果报告中
“code/PPT永远拒绝”与“真实产品question”等过度断言需以本次事实纠正，不抹历史。
这只是同一修复包的实施交回，非独立审查或人类PASS。之后Codex统一非贡献者审查
并继续已DESIGN_READY的完整媒体集成，不需USER再次发继续。

Placement: this machine (local), current Navia workspace.
