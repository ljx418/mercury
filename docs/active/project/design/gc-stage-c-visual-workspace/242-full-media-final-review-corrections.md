# 同包最终审查纠正：媒体组合收尾

继续ctx_34c95efbca16实现；你仍是唯一产品写者，原范围不变，新增一个明确
successor候选文档路径已录入scope。原实现结果和本次失败事实保留，不重写历史。
Epicurus只读最终审查NOT_READY，四项归组修正，不向USER再索取继续：

1. preview_closeout.mjs约137行：当前ready缺证明依赖/current⇒ever一致性。
   当前与历史五个谓词分别验约束，矛盾不得投影正；缺完整发布/布局/双view/
   A-B-A证明不可仅凭布尔宣称当前就绪。保持正常关闭后ever可为真/current为假。
2. 约110行：graphPostsAdmitted必须允许0的合法负向（尚未图谱即失败），上限1
   不变；真正full-ready必须恰好1且published/cleanup等证据。约138行不能用
   当前allRequestedViewsReady否定先前已经真实ready的历史事实。负向如实保留。
3. human_preview.mjs约1052行：finally关闭资源后必须清除组合所有当前ready；
   不把已关闭窗口仍记成可体验。普通正常关闭保留有证据的ever，清理失败更强，
   不得通过抹掉历史事实代替显式失败/cleanup状态。
4. closeout约128行：登记view revision必须与该view publication精确绑定；
   A-B-A也绑定登记的revision/sourceIdentity，不能只比task或合法revision正数。
   用实际owner产出/消费这些事实，不能仅加测试fixture字段。

每类补最小正/负与正常关闭回归，聚焦现有目标模块；不跑全StageB/Runtime。
不新建公共合同或容错豁免，core/full/v2旧意义不变。与既有设计有具体冲突时
先报告准确函数和反例，由协调者在同包处理，不扩大能力/模型/预算。

## 历史pin的正确版本化（协调者明确指定）

原242-primary-diagnostic-forward-patch.json字节及旧owner SHA保持原样。
原文件SHA7505c9d539f669a97bf91eeb3d991f8b7a9f1b0104c065ac2e1db806af4814ea。
允许创建新242-primary-diagnostic-forward-successor-media-v3.json，仅作为离线
兼容候选，schemaVersion用navia-primary-diagnostic-forward-successor/v1：
- 精确引用historicalPatch.file/sha256、historicalOwnerSha256（原60874...）；
- currentOwner.file/sha256是最终实际模块的测量，不冒称独立批准；
- status=OFFLINE_COMPATIBILITY_CANDIDATE、independentReviewPending=true、
  liveActionAllowed=false、stagePass=false；说明保留的core/v2/诊断语义。
- primary_failure_attribution既有测试读两份文档，仍严格核验原baseline、原
  patch/controller/replacements全字节；新binding精确交叉历史patchSHA和旧owner，
  再核验当前ownerSHA并驱动原真实projection/persist/cleanup三例。
  不直接删hash断言、不把当前bytes与原历史owner pin混比、不刷旧文件hash。
  候选测量不等于独立/真实资格；独立review由协调者取得后另记，不由你自签。

交付最终稳定源码/测试、successor候选、命令退出与更新结果报告。只受影响目标
回归，零真实动作/零guard执行/零disposedDATA读取，CLI429按原规停止。
bootstrap已获精确准备READY，完整环境与集中验收由协调端后续闭环，不是本卡
重跑全套或改变守卫的许可。完成后继续同一H-PREVIEW路线，不是USER新门限。

Placement: this machine (local), current Navia workspace.
