# 集中验收内的测试隔离共因修正

你继续同一H-PREVIEW包，唯一写入范围为同名json的两个既有测试模块及一个可选
test-only共享helper runtime_test_isolation.py。产品9pins已最终独立SOURCE_READY，
不得改产品、conftest、binding_acquisition_fixture或原guard/carrier；不竞争写者。

## 已实证的因果，不需重新盲查

协调端通过原259guard/原carrier执行完整Runtime tests/，已收集2899items。
前段出现多组errors，约八分钟后为避免同一共因持续烧全套，向已验证owned身份的
顶层pytest发一次SIGINT。真实exit1，未完整统计，不计整包PASS。
随后同守卫第一错误对照（tests/ -x -vv --tb=short）：8pass+1error，exit1。
test_agentic_turn_runner_mock.py的fixture比较发现settings_store.db_path指向
conftest的navia-pytest-runtime-.../navia.sqlite3，而环境NAVIA_DB_PATH已变成
test_v1_5_runtime_profile.py新建的navia-runtime-profile-isolation-.../navia.sqlite3。
新增测试在collection时无条件改全局os.environ，app此前已由别的模块import，
从而破坏了原先正确的全局隔离owner；单文件测试无法发现这种组合失败。
script端test_web_preview_runtime.py也有同型无条件重绑定，要一起纠正。

## 最小正确性要求

1. canonical conftest或既有合法bootstrap已在app import前绑定owned根时，复用
   该实际owner，不在某个测试模块收集时重置全局env。若app已加载，必须验证
   当前声明与实际owner一致，不静默把env改成另外目录或更换全局store。
2. script观察测试单独执行时仍要先隔离再import app，不能删除隔离后接触默认
   用户库/原生凭据。必要时在准入的test-only helper中共享最小隔离协议，不建设
   新测试框架，不导入/修改guard来激活它，不信任任意ambient私有路径。
3. 保留已有route/observer真实本地stub与模型调用计数、deferred锁存、privacy
   用例，不能改断言去迁就不同库。没有绕过conftest的完整资格。
4. 因果控制须覆盖 app先由其他测试import→本模块collection→原DB绑定仍一致；
   以及独立script模式app之前无owner→新owned隔离→无默认库触碰。不同collection
   顺序的组合控制要驱动实际测试模块/实际owner，不只测helper理想输入。
   可在两个既有模块加控制；另添新test文件先报必要性，helper路径已准入。

## 执行与交付

当前writer只受影响L0/L1/小collection-order controls，不跑完整Runtime/StageB/
frontend；完整重任务由协调端串行。不得读取任何现有/过期资格根，尤其这次
operator使用的根；只使用你自己全新owned临时root，并精确清理。根内原始logs
不需要共享，安全因果事实已在上文。若需原guard入口，复用项目原测试所定义的
真实允许边界与显式合法隔离；缺具体准备条件就给协调者精确需求，不跳过守卫。
不使用--noconftest声称完整资格。不启动真实浏览器/Provider/Cookie/媒体/下载/
新模型，不改预算/阈值/契约/历史证据，不消费B graph1。CLI429停该CLI。

更新242-full-media-integration-result-2026-11-30.md或独立小结果报告，写明实际
代码与test-only范围、最小组合命令/退出、清理、未跑义务，不能自签独立PASS。
普通纠正在本包内继续，不形成USER新授权/阶段。原9pins必须全相同。

Placement: this machine (local), current Navia workspace.

## 独立复核后的合并纠正（原范围，非新阶段）

ctx_dc4d82ef26ea实现报告已收悉，但Epicurus NOT_READY：
1. helper约66行只认任意祖先的navia-pytest-runtime-前缀，不是canonical owner。
   必须识别实际已加载的仓库conftest及其真实root声明，或由本helper实际创建并
   持有的owned根记录；不import conftest/guard来激活它，不信任目录名字/任意env。
   conftest不声明NAVIA_ASR_ROOT，不能把这个可选资产根缺失当作重绑合法owner的
   理由；复用时保留其真实负责的mutable roots，不偷换工具/模型资产配置。
   已加载app也须有已知合法owner且env一致，不能仅因它已加载就信任任意用户库。
2. 两个collection子进程过滤全部NAVIA后直接import app，缺pre-import secret/
   socket控制。每个新子进程必须在app前显式memory secret factory、原生凭据
   调用拒绝与socket拒绝，或使用真实既有qualified guard边界。保持真实产品类与
   source不变，禁止真vault/外部HTTP；仅新SQLite不等于凭据隔离。先前未证明的
   原生凭据/网络零动作应标UNKNOWN而非继续绝对宣称；不去读用户vault做补证。
3. parent创建/持有每个子进程的精确控制根，finally确认child真实退出、精确删除
   并断言不存在；timeout也由父级负责，atexit(ignore_errors=True)不能充当证明。
   子进程不要无可追踪地创建父级不知道的持久根；不前缀清理/广杀。helper自己的
   独立根cleanup不能忽略失败；可由父级控制根包含它并证明整个owned根消失。

补最小真实模块collection控制与prefix decoy拒绝、canonical可选ASR缺失、
pre-import native/socket拒绝和parent清理（普通成功/失败或timeout），使用原两个
测试模块，不删既有断言。别把理想helper输入等价成真实import组合已通过。
仍只目标测试/小组合，--noconftest结果只局部诊断；协调者随后用正式守卫证明。
产品/conftest/guard/carrier/9pins均不改，scope json不扩展，更新原结果报告保留
本轮NOT_READY与此前局部结果。普通纠正继续，不需要USER再次批准。

## 使用协调者已准备的真实代码入口，不再模拟bootstrap缺席

ctx_066da9c82bf3仍NOT_READY：canonical控制用-S主动跳过site（不等于真实guarded）；
两个模块常规standalone入口未执行pre-import防护；child TMPDIR不在父control下。
本轮直接用scope json中readOnlyPreparedCode两个文件（只有已批准CODE，绝非旧
DATA/日志/DB/密钥）。哈希为原reviewed259/c49；已由协调者从持久原始CODE按
唯一已审查两字面量重构，原logic/carrier不变。你只读，不修改/删除这些文件。
有效期到2026-11-30T17:24:11Z；期限不足则停止该测试，不延长，不读取其它私有根。

所有DATA由你另建全新0700根、自己持有/清理。正式入口为实际venv Python -B
调用该isolated_entry.py，单个JSON envelope：kind=module,payload=pytest,
tail=目标用例argv,origArgv=对应原Python -B -m pytest argv。
显式最小环境：PATH/LANG，PYTHONNOUSERSITE=1、PYTHONDONTWRITEBYTECODE=1；
PYTHONPATH=上述guard目录+实际services/local-runtime+其tests目录。
NAVIA_VALIDATION_GUARD_ROOT=该CODE目录，GUARD_SOURCE_SHA256/TRAMPOLINE_SHA256
使用json中精确值，NAVIA_VALIDATION_ROOT/RUN_ID/NETWORK_ROOT是你的新DATA身份。
HOME/XDG_CACHE_HOME/XDG_CONFIG_HOME/XDG_DATA_HOME/TMPDIR、NAVIA_DB_PATH、
NAVIA_VISION_PROVIDER_DB_PATH、MEDIA_TASK_ROOT/MEDIA_ASR_TASK_ROOT/
ASR_TASK_ROOT/ASR_ROOT/BUNDLED_ASR_ROOT/MEDIA_DOWNLOAD_CACHE_ROOT/MEDIA_TOOL_ROOT
均用完整NAVIA_变量名并绑定你DATA根内；mkdir好目录，DB变量是文件不是目录。
不继承用户Cookie/key/model配置，不读原vault，不安装模型，不调用外部网络。
此CODE目录不属于你的DATA；guard允许它作为精确绑定源码，不向里面写输出。

先证明真正operator_bootstrap_state verified，再在同一合格入口跑小组合。严禁
以-S令bootstrap缺席、去标记/删模块/改guard/改conftest换取通过。没有合格guard
的裸standalone可以明确fail closed，不必再开发一套无守卫启动兼容系统。
已有qualified guard时保持原网络/凭据策略，不在整个suite上另加会误伤合法
loopback的全局拦截。常规两个模块入口也须在app之前确认合格防护或拒绝。

run_isolated_child必须让child TMPDIR（以及其可写HOME/XDG等）在父control根内，
canonical conftest临时根自然在其下；父finally实际wait后才能删除并证明。
保留guard authority，不靠过滤它规避。原guard会为child携带必要资产变量；若
测试optional ASR absent，在guard已安装后的明确合成控制里做这个case，不把
父root资产状态与产品真实配置混同，也不把原guard正确携带变量当产品失败。
移除本包为无guard启动新增的-S/pure-site绕路。聚焦真正guarded40类组合和
两个模块collection/cleanup即可，不跑全Runtime/StageB/frontend。所有普通
相关修正在本轮合并到稳定，不再用未guarded演示代替真实入口。

产品9pins不变；报告guarded命令/真实退出/清理，更新既有结果，保留默认库
open/是否写入UNKNOWN与此前NOT_READY。CODE源归协调者在你交回后精确删除。

## 最后两处修正：当前operator权威，不是临时任务文档

ctx_326e3162afc7已报告正式guarded34/48/82/40通过，但Epicurus最后复核仍
NOT_READY，给出恰好两处最小修正。不要重建隔离平台或扩大用例矩阵：
1. prepared_code()不得再读取本任务scope的readOnlyPreparedCode或其期限作为
   所有未来测试的源码来源。必须消费当前真正verified operator的既有绑定来
   取得guard与carrier，保留原259/c49摘要约束，不搜索、回填、续租旧根。
2. require_qualified_guard()直接使用原fixture.operator_bootstrap_state()，
   要求实际verified（含原finder/root/marker/source权威）。不要用自建version/
   hash-only判断代替原owner。摘要可作一致性断言，不自造另一份资格来源。

原CODE根已于16:11:03.155Z精确删除，activeCodeUsers=0，早于原17:24:11Z；
严禁访问/重建原根。协调者已从持久原始CODE另行准备全新readOnlyFreshBootstrapCode，
值在scope json；259/c49字节相同，仅供你的外层操作准备当前真实operator环境。
新CODE到17:41:03Z即截止，不是旧根续租。仅你的外层命令可以读取该准备字段，
test helper本身不能依赖task scope路径；它应只消费本次真正已安装operator。
你的DATA仍新建、自有、受守卫、精确清理，不能读取任何前轮DATA。

沿用之前正式carrier最小环境/命令，增加一个小控制：在这个不同的fresh合法CODE
根下，实际bootstrap verified后导入两模块并执行既有子进程控制，证明不依赖已
删除的旧scope CODE路径。由于旧根缺失，原prepared_code实现会失败，该控制
必须有牙齿。拒绝/cleanup旧控制沿用，不跑完整Runtime/StageB/frontend。
原guard/carrier/conftest/产品9pins/阈值/预算不变；只写已准入3个test-only文件，
更新既有报告保留NOT_READY与旧结果，待最后只读review后协调者恢复整包资格。
