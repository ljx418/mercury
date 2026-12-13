# 同一H-PREVIEW包：完整主视频与第二核心视频集成

先读AGENTS、workflow/memory、当前execution-control与
242-full-media-integration-plan.md全文（已由Epicurus DESIGN_READY）。
前一QA修复冻结待独立审查，不授予本卡继续改QA/前端/Runtime的权利。
你是本卡唯一写入者；Codex只协调/文档与后续操作，非贡献者统一审查最终delta。

## 完整目标与精确范围

实现设计中的显式内部profile full_primary_core_secondary：source5 full、
source6 core，同浏览器顺序独立来源、A-B-A及两view持续可用。
只改242-full-media-offline-scope.json列出的三个实现文件与四个既有测试。
先以源码核对设计行号，不因行号变化误认不适用；不重建预算/授权/清理owner。
如最小实现确需额外既有测试/窄fixture，报告路径与必要性给协调者维护范围，
不要自行扩展产品API或另建平台。普通相关小修在本包内合并完成。

## 必须保留的架构边界

1. 原core/full默认与历史v2含义不变；新组合使用明确私有v3记录，所有生产与
   closeout消费端同步。不是给旧fullReady布尔换名字。
2. source5家族<=8、graph<=1；source6家族<=8、graph0；额度不转移/重置。
   新profile只消费原主task图谱slot，secondary/foreign task请求零发送。
   使用原确认取消/确认路径、原graph service journal与生成/cleanup终态。
3. layout实际拖动改变节点位置→原保存→重开→位置一致，并保持generation fence。
   只点保存/重载不是布局验证；不本地改图谱语义/证据。
4. 两个核心view注册精确task/revision/source与发布；复用原secondary来源资格、
   发布和seek、A-B-A切换。requested2却只主task成功不能ready。
5. 分离primaryCoreReady/primaryFullReady/secondaryCoreReady/pairReady/
   completeMediaFeedbackReady；两view当前存活，非仅everReady。
6. 原未知/失败/429/超预算/身份漂移/清理异常如实非正；保留primary诊断与
   availability，closeout读取精确owned文件后才销毁，不重建旧C5 UNKNOWN。
   清理异常强于先前成功，helper只关自己view/slot，外层仍是资源owner。

## 最小证明和禁止项

- 实际owner驱动的离线正例、第二图谱/外来task拒绝、primary graph失败、
  secondary缺失/串task/A-B-A失败、拖动保存重开与过期generation、清理失败、
  缺machine仍有availability、严格v3投影及旧core/full/v2兼容。
- 只跑受影响L0/L1/必要目标用例；不全StageB/Runtime/frontend反复回归。
  整包稳定后统一PREVIEW-FULL，由协调者准备合法守卫环境及独立审查。
- 本卡零真实浏览器/Provider/网络/Cookie/媒体/图谱/授权消费。USER的未来B
  graph1选择未在本卡消费。不得更改冻结合同、阈值、生产守卫、模型/凭据、
  产品源文件（除明确runner），不读取任何disposedDATA或安装模型。
- 保留全部原脏改动与历史，apply_patch手工补丁；CLI若无此工具保留可追溯diff
  并披露。实际CLI429停止对应CLI，不自动重试、换model/key/session或改派。

## 交付与继续

写242-full-media-integration-result-2026-11-30.md：具体owner、最终文件与摘要、
case映射、命令/退出、残留义务。实现者测试不是独立/真实/人类PASS。
遇ordinary review NOT_READY在包内纠正，无需USER再次批准继续。
后续协调者在同一交付目标内完成独立审查、集中验收及合格新运行前置；
本卡交回不能宣布StageC/B/V3通过，也不是自动启动六源或B7。

Placement: this machine (local), current Navia workspace.
