# 同包串行完成集中离线验收：只验证，不改源码

你是Codex委派的qualification执行者，不是新产品/测试写者。先读当前control与
242-consolidated-offline-qualification.json、原bootstrap-plan、产品source-freeze
及最新test隔离结果。只有当前gate明确qualificationExecutor=ClaudeCode、fullGates
为true、claudeDispatchAllowed=true且testFixtureChangesAllowed=false时才开始；
否则向协调者报告精确差异。
同一工作目标继续执行，不需要USER再说继续。不要每完成一个模块就交回一次。

## 范围与冻结

不改任何产品、测试、conftest、guard/carrier、合同、阈值、Provider/model/key、
历史证据或治理控制。保留原脏工作。实施者运行测试不等于独立PASS；测试结果
如实交回，Codex协调独立审查。实际CLI429停止该CLI，不自动重试/改模型/key/
会话，也不把CLI429当产品Provider429。

产品9pins必须匹配242-preview-package-source-freeze-2026-11-30.json。test-only
最终冻结（仅匹配，不刷新）：runtime_test_isolation.py b3e2428a95672f21f98acd2d4b518b89a0153d61b742cf7e3f63b5126f07cf4b；
tests/test_v1_5_runtime_profile.py fe7153e3f8eaf5cce3c08dfaef5d37bd462fbf7d4498301bbc25172643c9b379；
scripts/stage_b_b5_3/test/test_web_preview_runtime.py 90af187b3d930273acd56bdddf0d882527b0a3304c2cdba883570ef907e43416。
漂移停止相关操作，不补签。不要读已销毁的CODE1/CODE2或任何旧DATA。

## 每域全新根与真实守卫

一重任务串行。Runtime、frontend、harness、other-domain可分别使用自己的
fresh身份/0700根；每根最长7200秒，真实开始前声明原截止、退出后精确删除。
不是给上一根续租，也不把上域数据库/日志/产物搬进下一根。

允许机械准备已独立批准的精确CODE版本，属于验证资产，不是guard逻辑修改：
只读取持久原始CODE精确路径
`/home/administrator/navia-private/b6ae-c/wrappers/operator_isolation/sitecustomize.py`
和同目录`isolated_entry.py`（原87d34274aa0d69d0b07db075a9e6ceab4b9a8968cac833f8ede7a7124470ae79、
c49fbcbb15f1a2c0005573ec98141d89b04a0f5897510f73aa647aec03fd2949）。
在各新根内重构原guard两处已审查摘要字面量：ASRlauncher2bac71...变为
dd1d50c7bbf54aa2329b876abe7928e5aa35e88a8b3e9624c618a301aa1afe06；
display链93c811...变为6c2a20fd638aa52617ccbe8da421f23c75e9a98f998e8254a25f4db5b4138136。
最终guard必须恰为25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e、
28918字节，carrier原6069字节不变。原CODE不写，文件0600、目录0700，不安装
新软件/模型，不复制任何用户密钥。任何不匹配拒绝，不搜索其它私有根。

用原venv Python -B +原carrier+单JSON envelope启动pytest；先证明原
binding_acquisition_fixture.operator_bootstrap_state为verified，再跑目标。
显式最小环境及全部NAVIA_VALIDATION权威；HOME/XDG/TMPDIR、五个Runtime
mutable roots、ASR task/model/download/tool/network根都在本域新根内。
PYTHONPATH显式guard+runtime+tests；不继承Cookie/key/用户私有输入。
Node→Python复用仓库operator_python_environment owner；不要用-S、--noconftest、
删模块/标记、假factory资格来绕过。不要改原guards/权限/预算。

启动后的PID与后代用已有lib/process_ownership.mjs真实owner跟踪，保留首个
owned leak sighting。timeout先取消本域自有进程并等真实退出，必要时只终止
已证明owned的后代；不按名字/目录前缀广杀或清理用户进程。确认无活owned子代
才精确删根并验证消失。复用150ms采样的已知限制，不新建进程审计平台。

## 完整矩阵（一次串行批次，不逐文件停）

1. Runtime：原guard下`pytest tests/ -x -q --tb=short --durations=15`，覆盖整个
   tests目录。pytest cache显式指向本域owned根，避免共享旧cache。fail-fast只减少
   失败后的无效工作，遇失败整域仍NOT COMPLETE，
   不把未跑项目算PASS。最大操作90分钟、预留原根剩余时间清理；不安装模型。
2. Frontend：复用未失效的typecheck证据；完整配置`npm test`、生产`npm run build`、
   `npm run build:e2e`串行。前轮五分钟不足，不照搬；本次完整Vitest操作最多30分钟，
   每build最多15分钟，仍在本域7200秒内。不是产品等待阈值变更。记录所有真实
   文件/测试数量与退出；production/e2e两构建身份区分，后续真实预览用后者。
   声明的现有构建命令可以写原有generated输出目录并保留后续使用；这不是
   手工源码修改。报告这些生成物，不能回滚用户脏改动或把临时日志写入源码树。
3. Harness：`node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview`，
   既有isolated Runtime API与其余Node模块串行，L3 canary不运行、不算PASS。
   只对已有webpage_readiness合成loopback fixture允许一个自有headless浏览器，
   使用明确合法已安装Playwright浏览器目录`/home/administrator/.cache/ms-playwright`，
   不下载，不读用户profile/真实页面，不扩大到其它native浏览器场景。
4. Other：对账414模块inventory，补齐其它Node20、Python17、sidecar Node2等未
   被前三域覆盖的适用离线测试。extension/frontend还包括mjs Vitest模块；不要
   单凭.ts后缀漏它。依据真实import/runner分类，不删文件/降级回归。
   Python仍走原guard；非适用必须明确原因待独立同意，不把环境失败改成skip。
5. interaction/recorder：列出本批实际未覆盖项与可复用不变证据。没有另行
   native/真实许可的项目标NOT_RUN，不借矩阵启动可见窗口或用户媒体。

原则：一域失败先保留完整错误分类/真实退出与cleanup，再继续不受共因影响的
剩余可行域。遇真实安全边界或不可控残留先停相关工作；源码冻结漂移不再跑。
不要把失败变成新测试平台或自行修改源码；合并实际阻塞给协调者修正，未跑
项目如实记录。不要因普通失败反复启动整套；本卡只完成这一批实际矩阵。

## 交付与禁区

报告242-consolidated-qualification-result-2026-12-01.md与相邻结构化receipt：
每域命令/实际exit/总数/PASS-FAIL-NOT_RUN、输入源码/构建/解释器/工具摘要、
inventory覆盖、每根原截止/owned退出/精确删除/扫描计数；只安全结构事实。
原始日志仅在本次owned根内处理，必要安全诊断在销毁前脱敏投影，不能上传
正文/路径/secret/Provider身份或把原始log写入公开证据。新输出用独占创建，
历史报告不改。守卫不能完成的命令保留失败，不假称完整通过。

不读取Cookie/keys，不调用真实Provider/用户视频/下载/媒体/图谱，不运行真实
Chrome/窗口或任何L3，不消费B graph1，不进入B7/StageC签署。完整验收成功也只
交回Codex准备下一实际预览，不自签独立/人类/StageC/B/V3 PASS。

Placement: this machine (local), current Navia workspace.
