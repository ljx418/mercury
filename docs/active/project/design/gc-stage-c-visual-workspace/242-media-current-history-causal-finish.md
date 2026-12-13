# 同包因果补齐：真实关闭视图后的历史证明

继续ctx_3282c622b632，原唯一writer/精确scope/零真实动作不变。
Epicurus复核后仍NOT_READY，只剩已发现类别中的一个确定残留：

preview_closeout.mjs约154行，pairEverReady仍要求views[0/1].lastObservedCoreReady。
真实过程为双view+A-B-A完成→关闭secondary→原refreshCoreView约380行把
secondary.facts.coreReady=false→Ever仍真→closeout返回null，整份历史证明丢失。
“normal close”新测试只清顶层ready，没有走这个真实view状态迁移，所以漏过。

一次闭合该因果链：
1. Ever由已经绑定revision/sourceIdentity的历史A-B-A与各自发布/seek事实证明，
   不再依赖当前coreReady。历史不等于当前可体验，也不承诺布局当前存活。
2. 当前primary/secondary/pair/完整ready仍必须依赖各自当前就绪/存活。
   移除Ever的current条件时，请同时检查pairReady分支不能仅凭
   allRequestedViewsReady=true和历史switch放行。需要primaryCoreReady与
   secondaryCoreReady及当前view事实；历史可以true但当前pair必须false。
3. 至少一个回归必须驱动实际helper的refresh关闭secondary路径，再把实际写出的
   private v3记录交给真实projectPreviewMetadata消费；不要只手写顶层布尔
   或加一个理想fixture假装真实生产链已覆盖。不建新平台，不新增真实浏览器。
4. 在现有目标tests里同时保留合法关闭的非null历史、当前pair非正、矛盾当前
   positive拒绝和既有正常pair控制。普通core/full/v2语义与预算不变。
5. 完成所有改动后测量最终preview_closeout SHA并更新本包新successor候选，
   原historical forward patch与baseline/replacements仍字节不动。目标四文件
   一次合并跑，不跑全套，不重建新的阶段/USER门限。

其余前次四类修正已被review看到，本卡不能谎称此前已经SOURCE_READY。
bootstrap已通过正式carrier的operator_bootstrap_state返回verified、exit0，
探针新根已精确销毁（见242-bootstrap-verified-and-disposed-2026-11-30.json）；
不能再读/复用该根。完整回归尚未跑，等稳定源码实际独立READY后由协调者集中做。
不执行guard/真实调用、不读disposedDATA、CLI429按原规停止；无新的许可问题。
更新原结果报告的真实因果与目标命令，不自签独立/真实/人类PASS。

Placement: this machine (local), current Navia workspace.
