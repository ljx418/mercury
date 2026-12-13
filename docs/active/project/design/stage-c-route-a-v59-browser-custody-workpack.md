# H-PREVIEW 浏览器启动与归属收尾工作包

状态：待启用的离线设计，不是权限记录。基线为 [v59 公开收据](stage-c-route-a-v59-execution-no-go.json)、
[离线复现](stage-c-route-a-v59-next-goal.md)。不读取保留的根，不延长清理期限，不重用 v59。

## 生产机制

1. **启动所有者。** 在 `scripts/stage_b_b5_3/lib/browser_launch.mjs` 中仅收敛 Linux
   persistent-context 分支的拒绝清理。先注册取得的 context，再检查形状和取消信号。
   每条失败路径使用同一个幂等、受等待的关闭所有者；保留启动失败与关闭失败各自的稳定码。
   可观测状态分为：本地守卫在调用启动适配器前拒绝、取得 context 后已确认关闭、
   调用适配器后终态未获证明。对后者保持未知，不能用“没有 handle”或“没有窗口”替代证据。
   不改变正常 Playwright 启动选项、Windows CDP 分支、扩展或产品 API。
2. **启动失败到公共终态。** `run_one_bvid.mjs` 在启动失败处记录闭集事实；对外只投影
   已知相位、allowlist 失败码及归属终态，不复制异常文本、命令行、浏览器日志、地址、
   进程列表或凭据。由 `bounded_human_preview_operation.mjs` 在正式产品收尾缺失时，
   使用独立绑定 run/registry/order 5/精确 runner 的负向事实；不影响就绪谓词，
   也不伪造机器收尾。确认现有公开收据兼容后写入新证据；不改写历史 v6。
3. **清理边界。** `preview_operation_custody.mjs` 的既有删根守卫不放宽。
   缺归属、缺终态或截止已到均不可删除。通过已确认的所有者结果消除可证明路径上的
   假未知，而不是将全部启动失败标记为安全。保留整批清理失败与起始失败两条事实。

## 为什么不从 Playwright 原始拒绝推导终态

只读核查了本仓安装的 `playwright-core@1.60.0`。内部 `launchProcess` 有进程关闭
事件，`BrowserType._launchProcess` 的失败支路尝试 `closeOrKill` 后重抛；
关闭或终止异常可能被吞掉。Navia 使用的公开 `launchPersistentContext` Promise
拒绝没有结构化的进程终态。因此这次最小纠偏不解析 Playwright 文本、不导入其私有实现，
也不靠事后扫不到进程转为可删。若将来真实复现仍是这种不透明拒绝，需单独选择由
Navia 明确拥有并确认子进程终态的启动适配器；这不是本包隐式授权的架构变更。

## 最小拟议权限与验收

- 写入范围：上述三个生产文件；只补
  `scripts/stage_b_b5_3/test/b6l_browser_transport.node-test.mjs`、
  `scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs`
  及其已存在的浏览器场景夹具 `test/_fixtures/b6l_browser_scenario.mjs`。
  若实现证明需要额外快照或治理代码，先说明原因并明确扩展，不顺带放开真实权限。
- 一批运行受影响离线用例：本地守卫拒绝、原始 Promise 拒绝、畸形 context 关闭成功及失败、
  迟到取消、正常并发幂等关闭、伪造或跨 run 负向收据、起始失败与清理失败并存、
  未观察终态仍保留目录。用真实生产投影与清理守卫验证，不只检查私有错误字符串。
- 所有外部动作预算为 0；不消费批准，不改阈值、超时或候选分母。独立复核最终摘要后再交接真实准入，
  不重复已经通过且未受影响的预检。未经新的明确运行准入，不得启动第二次真实双视频。
