# C0 概念图精确合同输入

**PROPOSED / NOT FROZEN / NO IMPLEMENTATION OR EXTERNAL PERMISSION。**
只细化既有C3设计，不改变当前P1/P2作业包；B7通过且C0审查/机器激活后才实施。
本文件不将路线、字段、枚举或数值升格为已批准要求，也不是第二套验收分母。

## 已核对的现有能力

只读贡献者Planck核对6个非本批改动中的生产文件：comprehension的
service.py、synthesis.py、attempt_journal.py，现有task_store.py、
input_authority.py和扩展runtimeClient.ts。未读正在改动的app/credential/
downloader，不据此声称路由接线已审完。未执行、导入、联网或写产品。

- semantic_projection能读取实际derivative/catalog身份；不是概念图API。
- 现有合成逐次要求consent，但没有可复用的持续概念图授权。
- strict adapter有发送前observer；当前没有图操作，绑定返回值必须显式消费。
- journal锁内限制八次，但缺失可被重建；仅task/sequence不证明purpose、
  Provider或semantic generation，也不能排除先前重置。
- TaskStore有不可变对象和display事务的可复用模式；目前无graph CAS。
- input authority可核对来源，不等于新图操作的派生文本授权。

这些是后续冻结输入，不是已落盘完整source快照；C0必须重新绑定实际源码。

## 提案对象

下表全部是**候选字段**，具体精确键集/必填/null/枚举还须C0独立裁决。

| 对象 | 候选形状与边界 |
| --- | --- |
| Start request | schemaVersion、expectedRevision、expectedSemanticGenerationId、idempotencyKey、consent；task来自路径，source/catalog/Provider等权威事实由服务端读取，不收客户端全文或可信副本 |
| consent | purpose=concept_graph、policyVersion、derivedTextCloud=true；明确点击逐次产生server-bound授权收据，旧derivative不自动授权新发送 |
| operation | schemaVersion、operationId、binding、state、cleanupState、failureCode、graphRef；候选state为queued/running/published/failed/cancelled/stale，发布前graphRef=null |
| 私有job | 请求摘要/幂等键、输入绑定、Provider配置指纹、授权引用、journal连续性锚、取消/清理/暂存所有权、状态/时间/实际产物引用；同TaskStore owner，不另造事实库 |
| graph artifact | schemaVersion、producerVersion、graphGenerationId、binding、nodes、edges、receipt；独立不可变表示，不改原V2.1字节或semantic/display head |
| binding | taskId、taskRevision、sourceIdentity、semanticGenerationId、derivativeSha256、evidenceCatalogSha256、authorityEpoch |
| node / edge | node: id/label/evidenceIds；edge: id/source/target/relation/evidenceIds；精确键、唯一id、端点与实际catalog引用闭合，不强加DAG |
| receipt | job/授权/锁定Provider及model、实际出站摘要与消耗journal序号；由生产事实派生，不由UI填写 |
| 结构上限候选 | 2–32节点、1–64边、label最多80字符、节点/边各1–8证据引用、canonical最多256KiB；这些数字尚无冻结权威，不能据其强造概念或边 |

单概念/无可靠关系时的诚实表示及失败状态也须裁决。真实正向验收必须有
实际概念关系；不能靠最小数量迫使模型编造，或用空图/预算耗尽代替正向交付。

## 最小路线候选

这是**待核对的新v2路线提案**，不是存在的产品接口：

```text
POST   /v2/media/tasks/{taskId}/concept-graph-operations
GET    /v2/media/tasks/{taskId}/concept-graph-operations/{operationId}
DELETE /v2/media/tasks/{taskId}/concept-graph-operations/{operationId}
GET    /v2/media/tasks/{taskId}/concept-graphs/{graphGenerationId}
```

复用privileged transport和正式workspace，GET只读不生成。具体路线仍可在
C0最小化裁决；不向旧exact-key schema静默塞字段。取消必须持久且在后续发送/
最终发布前生效；仅收到取消请求不能宣称清理成功。

graph CAS在同一事务核对当前semantic head、revision、source/consent、取消，
安装并发布已验证字节；不得调用publish_semantic_generation来移动原head。
layout只改位置/视口，绑定graph generation；读/重开/换代/撤销边界独立冻结。

## 预算连续性是实质冻结点

必须是同一task/root的真实八次累计；新graph、修复、重试或新adapter实例
均不能开新额度。observer绑定失败拒绝，每个HTTP send在锁内记录并查限。

现有journal还不能证明缺失/重置/替换之前的历史连续性。C0必须明确可信锚
来自哪里、如何绑定semantic发布及崩溃恢复、何时允许初始化；不得凭当前
文件存在、receipt中的一个count或空journal重建历史为0。若新增内部锚，
须说明对旧生成路径的影响，不把它偷偷作为当前B6的新前置或改旧产物。
缺能力必须如实阻断该图操作，不用adapter-local计数静默回退。

## C0 待一次裁决的五项

1. 新图purpose授权的真正issuer、撤销/删除与只读边界；自然原媒体到期
   不续Cookie，也不自动使仍合法派生产物消失。
2. 可信journal连续性锚、逐次send检查与崩溃恢复；旧任务无锚如何诚实拒绝。
3. 同锁adapter的图方法/严格shape/共享预算修复与取消；不本地编造关系。
4. relation语义、上限/id/hash、幂等、CAS赢家、代际和布局恢复规则。
5. 一份全新合法且可运行、有剩余额度的C样本与独立内容核对；保留bundle
   不等于存在Runtime任务，不伪灌DB或反复新task来绕过已耗尽预算。

这五项在同一个C0包内收口，不分别创建五个宏观门。StageC仍按C0-C4连续
实施和集中验收，下一人工节点仍是完成后的H-preview，不是当前实施许可。

来源：Planck只读submission `01a1bda0-510b-7692-8e28-42139a2cfd16`。
本文件未宣称C0冻结、Provider可用、真实质量/预算/产品或人工验收通过。
