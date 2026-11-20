# P1/P2 同批验证操作收敛

## 当前事实：嵌套解释器继承修正（2026-11-09）

测试 bootstrap/lifetime 修正已独立静态闭合；稳定输入09的冻结三文件
定向59/59、原退出0、149.29秒。prior08的收集2271与四模块smoke4/4各自
原退出0，仍分别绑定原输入，不拼成整体验收。当前变更范围是原63+
lineage支持1+显式conftest支持1；产品源码未因这些操作问题改动。

完整Runtime09被精确安全中断：wrapper143、原退出null、SIGTERM，组已
证明清空。旧CLI路径重写PYTHONPATH，嵌套pytest丢失guard而安全拒绝；
独立uvicorn还可能无guard导入app。此前native child边界状态为UNKNOWN，
不声称零副作用、完整pytest结果或新的产品缺陷数量。原失败记录不变。

Codex按既有私有工具owner修正递归Popen继承及standalone普通Memory工厂，
保留native类默认拒绝。native ASR只保留实际生产caller、两份固定源码、
精确四环境变量、自有cwd/executable所绑定的原seccomp域，不是普通app的
无guard入口。旧九probe仅代表旧源码；新增子孙继承probe单列，不重跑无关
旧操作门。首个新probe原0；受影响真实用例4pass/1error原1，后者为uvloop
C-listen未触发Python登记、实际服务器已启动而健康检查超时。

后继只对既有pending自有进程核对PID/start/run、内核实际LISTEN inode及
匹配FD，发布原registry后重新验证，再允许连接，无端口预授权。扩展probe02
原/wrapper0，含实际owned HTTP、关闭后拒绝、7项unsafe spawn前拒绝，组和
准备进程均清空。实际legacy HTTP回归后续1/1、原退出0、4.01秒，已独立
保留收据。完整Runtime11随后确认generic guard拒绝既有display `-I`
namespace/chroot/seccomp域，精确停止为143/SIGTERM、原退出null、组清空。
尚无完整结果。下一步先集中盘点普通app、native-ASR、display及其已有
测试driver的执行域，一次校准操作适配，不通过重型全量反复找同类问题。
既有OS沙箱、公开产品源、旧75义务及其冻结标准不因此改变。

当前工具摘要：wrapper `cc095e0313f8557cd176c3309cb02fe799c131ac2e8fefca6b5daf55d1a8b5b3`；
guard `b4753f9c1f0e1ad2eb5aa80d8fd4d16621827c9613d9b59028e8501ae33fa931`；
原isolation probe `32fee3b6f76750fcaf4cd605fadc903958e3d47ed7de0220e2d1cdf5c59a465f`；
descendant probe `12b12d47e2e40273ae5068d7a2a6d071b0542f4934c0fbabab5c6d8081e21384`。
probe02 receipt SHA `fbbd60f50f8bf1dd964e488ba61459035b9e42e235ace13130b4c1f0c2327004`。
私有根仍须最迟2026-11-15T16:30:48.865Z删除并出具收据，不因新增尝试延长。
以下“工具不变”“未执行”等段落是历史，由本段及机器控制的实际回执覆盖。

2026-11-08，属于现有 F1-F4 实施批次的验证操作修正，不创建宏观门、不改
政策/协议/63 路径允许表，不重开已接受 I1。产品 writer 仍为原 ClaudeCode。

当前工具状态为OP1-OP6有界PASS，工具源码保持不变；下方最初失败审查为
历史依据，不要求重新实现操作器或重跑九个probe。后继单文件测试支持及
三次小集委托见evidence-completion-addendum：委托已3/3终态且耗尽，
Codex持有后继定向/完整门，产品仍未验收。以execution-control实际记录为准。

完整门前须绑定更宽的实际产品/测试源码输入，原63+1只是本批变更范围，
不是整个产品依赖树。对历史I1输入作变更对账，不因未触碰的相同字节重开
旧义务；额外清单是只读验证输入，不扩大writer权限。

操作器另记录三个生成目录的存在性（不是目录内容证明）。执行已允许的
build时这些目录从不存在变为存在，可使packetChangedDuringRun为true；
必须逐项区分已声明生成输出与实际source/helper/命令身份漂移。保留原flag
及变化事实，不把它改写为false，也不把允许build输出误判为source漂移。
只有变化完全属于原包generatedOutputsAllowed且源码/入口/工具仍精确稳定
才可继续解释该门；其他变化、未知身份或日志/清理不完整仍需处理。

## 1. 已观察事实

- 旧 full Runtime 尝试 `p1p2-gate-runtime-full-01-20261108T132803Z` 只有
  run.log，没有最终回执或 pytest 总结；精确 wrapper 参数的进程已不存在。
  因此既不是通过，也不能继续当成在途任务。原始退出未知，不推测为 0。
- 独立的 collect-only 尝试 `p1p2-collect-01-20261108T142727Z` 曾经存活，
  后其解释器不在，回执记录 originalExit=null、signal=SIGTERM；CLI 外层
  报 exit144。收集和外层退出都不能替代原完整 pytest 退出。
- 聚焦28、前端聚焦20、政策Node5 的退出0各有独立回执；它们不能拼成
  一次完整 Runtime 或 Stage B 出门。保留全部失败和记录缺口。

## 2. 独立的启动器有界审查

McClintock，submission `01a1bb9c-1f39-7440-be3e-155e1b7bf5c5`，只读审查
当前私有 bd_run.mjs 与 isolation/sitecustomize.py，未执行产品/测试、
未读原始媒体或日志内容，未修改文件。报告的前后稳定摘要：

```text
bd_run.mjs cc1c54cf0187540dfe69fcdcec447fceaeb6d20bfc37d8e5fe937fe24a2066c0
isolation/sitecustomize.py 6d1124bd6dd0e57cc32c196b34ff0cbc20855c8e0305fdf7c75248c3b92c0647
```

结论是重型重跑前需纠正，不是产品失败或产品 I1 结论。以下一次集中处理：

| 项 | 具体问题 | 既有要求下的最小闭环 |
| --- | --- | --- |
| OP1 Blocking | child close 未证明进程组全空；wrapper 中断立即 finish/exit，可能让 unref KILL 定时器未执行 | TERM/KILL、主进程回收与实际组成员检查单 owner；未证明就记 unknown/cleanup failure，不虚报 closed |
| OP2 Major | setup/import/copy/日志错误没有共同回执路径；wrapper 信号覆盖真实 child 结果 | 单一错误感知的 drain/close/原子回执；分别记录 child exit、wrapper interruption、recording failure；setup 失败也留可用事实 |
| OP3 Major | 仅靠 conftest 五根，未覆盖 standalone/helper；保留环境覆盖；native-secret guard 不全，且误拒合法自有 loopback | 启动前绑定全部根、空模型/自有工具/HOME/cache/temp，清理环境覆盖，实际各解释器 guard 探针；仅允许明确自有 loopback，不开放所有本地服务 |
| OP4 Major | readdir()[0] 选择版本/摘要后信任目录名 | 复用显式活动依赖 owner，源与目标逐一校验 pinned hash/size；不搜索可用历史版本、实际缺失就 BLOCKED |
| OP5 Major | 手写30路径只覆盖63路径的一部分；隔离依赖和命令入口字节未绑定 | 从冻结03结构化读取全部 existing/new source/test，记录存在/缺失及前后哈希；同时绑定 wrapper/guard/实际入口 |
| OP6 Major | Python argv 归一化遗漏 python3，显式解释器可能重复进入参数 | 支持包内实际 Python 命令形式，统一使用已验证解释器和正确 argv，不能静默 PATH fallback |

同时避免把 check-then-recursive-mkdir 宣称为原子独占；fresh 根由真正单次
创建/绑定证明。以上不是要求穷举 OS 调度，也不是开启一项通用 runner 产品。
优先复用已验证所有者和明确输入，修正当前操作器所需行为即可。

## 3. 长任务验证的单一操作责任

当前小范围 launcher check 可结束，所有原回执保持。修正后先验证最小
成功/非零/启动失败/中断/后代退出/日志失败及隔离探针，不能拿收集数量
替代测试；不反复启动完整套件验证记录器。

在 launcher/隔离有界复核通过、实施方提交稳定源码清单且没有其他重型
命令存活后，Codex 可仅作为验证操作员，用持久 exec session 执行原03包
已经冻结的命令/预算，分离原命令退出和外层状态。这不转移产品代码 writer，
不修改模型/凭据，不赋予候选权限；最终独立实施审查仍由非贡献者承担。
启动前在机器状态写明验证操作 owner 与实际 session，原 CLI 不另跑重型门。

如果继续由原 CLI 执行，须先证明 shell/tool 生命周期足够覆盖记录器和
既定总预算，不能再用休眠画面证明子进程存活。观察超时不等于结束；使用
确切进程/会话和回执判断，进程不在且回执缺失时如实归为证据不完整。
不可因工具限时自动放宽产品/验证预算或把全量拆分后称一次跑完。

## 4. 当前无放行

### 当前操作结论：有界操作PASS，产品未验收（2026-11-09）

McClintock submission `01a1bc12-9c82-70c3-9428-7303de33b152`独立核对实际
九份receipt及九份outer记录、日志/准备输出/入口身份和当前helper字节，
结论OP1-OP6 bounded operational PASS，仅用于既定产品验证的操作就绪。
九个外层实际退出依次为0/3/75/74/143/143/0/124/75，负例没有改写为0。
33个汇总PID及另2个wrapper PID在核对时均不存在，含真实grandchild。
descendant退出0表示操作器先清理后证明组空，不修改产品B6的锁存泄漏规则。
日志损坏负例保留child0/wrapper74及不完整状态；准备失败的helper-after
字段没有补造，独立审查另核对了前后源码稳定。汇总SHA256为
`66850e25453120fcb99a391ffb80bf8f2e8c8110329ff2e6740fd3da79fee430`。

活动操作器三摘要：wrapper
`cc095e0313f8557cd176c3309cb02fe799c131ac2e8fefca6b5daf55d1a8b5b3`，guard
`e9e0add34bd648f1f3511f03fcc2b6e4429cc0b55ad3d0ad33aab35ce6049a70`，probe
`32fee3b6f76750fcaf4cd605fadc903958e3d47ed7de0220e2d1cdf5c59a465f`。
原释放字节和全部失败仍私下留存，2026-11-15到期需删除收据，不公开私有路径。

原ClaudeCode已明确释放helper且tui-idle。当前63产品/测试文件记录输入摘要
`2c0ad4d93c16ad9326f631187f617c02be94e8b44eced9cb7c4c6221a72d6e49`，
已观察当前project下已知重型验证进程0。Codex先运行03包的三文件聚焦
Runtime命令（原1200秒）；该命令还未有当前源码结果。只有其真实组合
结果足以继续且源码稳定时，才串行后续完整门；不并行启动前端/Stage B。
此项不是产品独立PASS、新候选、授权消费或Stage B/C放行。下面较早的
hold/未就绪记录均为当时结论，原样保留，不用于否定当前有界操作结论。

### 操作工具所有权收敛裁决（2026-11-09）

同一OP3探针组合多轮未收敛，按Stage C快速路线的架构收敛规则调整操作
分工，而非继续传递逐行补丁：**Codex接管仓库外私有验证记录器、guard和
无产品probe的源码及执行；ClaudeCode继续是唯一Navia产品/测试writer。**
此条取代下文较早的“Codex只做外层捕获、不可改helper”调度限制，不修改
冻结产品包63路径、P1/P2政策、协议、模型/凭据路线或任何外部动作范围。

先经原CLI在安全点确认释放helper所有权；Codex留存当前私有helper字节/
摘要后才编辑。原CLI此后只修产品/允许测试源码，不并发写helper或执行
验证。操作器须由非贡献者有界复核，原始失败/不完整回执保持，不自行验收。
探针仍仅自有进程/底层惰性替身，不能因要测guard而真实读secret/连公网。
产品稳定和可靠操作证明两条件都成立后，才按原包命令串行执行完整门。
新工具若未满足现有OP要求依然hold；不以换owner自动关闭问题。

### 当前交接的执行前核对（2026-11-09，本地时间）

贡献者提交了暂定helper摘要与有界argv，但尚未执行外层probe。Codex读取
该版本发现：probe返回`ownEndpointAllowed`，wrapper仍要求
`ownLoopbackAllowed`，会确定性拒绝所有准备；probe仍实际调用原生凭据
owner及网络连接/解析，而非底层替身，guard失败时不能保证无越界。固定
17861也不因约定端口号而成为本次自有endpoint。以上仍属既有OP3与组合
接线，不新建宏观门；先同批纠正再交出稳定字节，禁止以失败防线自测为由
读取真实secret或探测用户本地服务。独立复核待返回，重型门仍hold。

同批聚焦`p1p2-focused-runtime-14-20261108T160704Z`已核对原始exit0、
30 passed、116.94秒及日志SHA一致。记录清单66项前后一致，其中63为包内
文件，另3项只是生成目录presence。此事实不关闭OP1-OP5，也不证明目录
内容、当前后续源码、独立实施验收或完整门。前序失败/缺失收据保持原样。

### 自测外层记录操作分工

为避免用未闭合的记录器证明自己的完整性，Codex接管**无产品执行的操作器
探针之外层捕获**，不是产品实现或私有记录器源码接管。原ClaudeCode仍写
当前允许范围的生产/测试及私有操作器；宣布私有操作器的暂定hash后暂停改
这两个文件，交出明确probe argv/预期/预算，再由Codex持久exec会话执行。
原CLI可继续生产代码编辑，不并行启动测试或重型命令。

外层直接保留exec工具的真实命令、输出片段和最终exit、session与起止时间，
以及wrapper/guard/探针入口前后摘要、独占私有记录根和七日留存。输出截断、
观察超时、原exit未知都不可算通过；观察超时继续同一session，不重启。
原wrapper的child exit和外层node/探针exit分别记账，负向预期不能改写成
“实际原命令exit0”。对原始失败/缺记录不作追补历史成功或删除。

仅运行明确的无app/无模型/无Cookie/无Provider/无用户源探针；失败的网络/
native guard测试须在可观察的底层边界替身上拒绝，不能为了测防线而真的
碰用户凭据或外网。Loopback只访问本探针明确创建/登记的自有资源，包含
对未登记端点的拒绝；不扫描用户本地服务。进程/信号探针仅用自有短命进程。
实际后代归属、关闭/未知和必要补偿清理须另核对，不盲信wrapper的closed标志。

有界只读复核闭合OP要求后才激活后续长验证操作；外层捕获这件事本身不
宣布记录器通过，也不改变当前重型门hold或产品writer。没有新API/协议、
模型或凭据路线，不新增用户授权类别，不再为此另建宏观纠正包。

### 同根因复核后的操作结构收敛

McClintock对修正后的两个文件再次只读检查，submission
`01a1bbc1-e6e7-71c3-be6e-798d9e28ccf2`。稳定输入为wrapper
`381f4f5f136e5246fd45ba5a8af1e956e057097eed9543fcccc86815f0e3a8a6`，
guard `24bec182437a36f97cc43c383bd084a06623d2825127e6d05f783f4c47815c81`。
OP6已有限闭合，当前hash探针分别保留原exit3和7；OP1-OP5仍未闭合，
不能开始正式重型验证。这是同一组要求的闭环状态，不增加发现组或宏观门。

| 未闭组 | 剩余事实 |
| --- | --- |
| OP1 | proc读取失败被当absence，normal close仍可留下组成员；固定等待不是关闭证明；缺当前hash的中断/后代清理实证 |
| OP2 | resolver/import/inventory等设置失败无统一finalizer；日志错误仅flag；中断未等待drain就取hash；原child exit须独立于wrapper信号 |
| OP3 | 根已绑定，但仍允许所有loopback端口、只guard keyring、继承Python覆盖，未强制所有参与解释器guard启动/传播 |
| OP4 | 已不用目录顺序，但只证明active manifest自洽，没有与固定catalog的version/hash/size绑定；解释器requirement只记录未强制拒绝 |
| OP5 | 已结构化收集63路径，但实际入口字节、wrapper/guard的after身份缺失；generated目录存在不等于整个目录内容已hash |

连续修补没有收敛，后续不再通过堆flag宣称关闭。操作架构改为三个明确责任：

1. **准备**：独占创建记录根后，统一try/finalizer覆盖解释器/清单/隔离/工具
   准备；设置失败同样有可用失败回执。Interpreter requiredMissing等必须拒绝。
   复用现有 `binding_acquisition_fixture.materialize_pinned_tool()` 的固定
   catalog校验逻辑，不能再复制一份只信目录名/active声明的“pin”。该函数
   已比较生产catalog的version/hash/size及复制目标，可按现有允许边界使用。
2. **执行与收尾**：一个closeout owner，child原始退出与wrapper事件分开。
   推荐直接把两个输出FD接自有日志文件，减少双pipe的额外drain状态；如仍
   用pipe则必须真正收齐。正常退出和中断都检查/清理实际owned组，观察错误
   记unknown，不当不存在。TERM/KILL和确认必须完成后再退出/封回执。
3. **隔离与证据**：guard覆盖实际native owner，不将“keyring函数”误认为
   全部原生凭据通道。已有fixture列明实际KeyringSecretStore及
   WindowsCredentialVaultSecretStore；真实PowerShell/native transport不能
   穿透，显式注入的测试替身与真实OS访问要区分。Loopback需实际owned
   endpoint/fixture身份，不能仅凭127.0.0.1地址放行任意用户服务。全部根与
   Python环境在导入前受控，明确guard失活/传播失败即拒。前后绑定入口和
   所有63源/测试、wrapper及隔离依赖，不把目录名当目录内容证明。

这是原包内验证操作的结构性纠正，不实现通用进程管理产品，不扩大到所有
OS攻击/调度组合，也不转移产品writer。先用几条真实的成功/非零/启动失败/
中断/后代/日志失败/隔离探针证明三职责闭合，再有界只读复核，之后才全量。

此附录仅落实原包的可靠记录、隔离和串行要求。没有放行新候选、Provider、
Cookie、实际用户源、浏览器、review、B7 或 C，也没有批准现有实施通过。
新旧记录器及失败尝试都留存；不承诺未知历史零副作用。
