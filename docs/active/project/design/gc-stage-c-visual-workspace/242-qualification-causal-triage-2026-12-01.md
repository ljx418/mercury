# 242 集中验收：只读因果归组与记录补正

## 任务与边界

承接 task_1cd34ee84ba9 / ctx_1c010f455284。这不是新产品阶段，
不是全量重跑，也不是可见运行。当前仍为 offline_qualification，只读源码和测试，
允许新增本任务的脱敏结果文件。不得修改产品、测试、守卫、治理控制或历史结果。
原结果保留；所有补正均另写文件。遇到真实 CLI429 停对应 CLI，不换身份重试。

交付目标是一次性提出可实施的最小分组修复范围，而不是再为每个用例拆阶段。
本任务结束交回 Codex 内部续接，不向 USER 请求普通继续许可。

## 必须保持的约束

- 产品九 pins 与测试隔离三 pins 不变；先后验证并记录。
- 所有已销毁资格 DATA/CODE 根禁止读取、复用、重构或延长租期。
- 可读原始持久 CODE：/home/administrator/navia-private/b6ae-c/wrappers/operator_isolation。
- 沿用原 carrier 和仅两个已审查摘要字面量更新后的原守卫。
  guard SHA256 25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e；
  carrier c49fbcbb15f1a2c0005573ec98141d89b04a0f5897510f73aa647aec03fd2949。
- 不改 conftest，不使用 -S/跳过守卫，不安装软件或模型，不读取 Cookie/密钥，
  不启动真实浏览器/媒体/Provider，不执行或收集 L3 模块。
- 单一重任务。新根须当前用户所有、0700、独立身份、开始前确定截止。
  任何子进程实际退出并确认 owned0 后，精确删除本任务根。

## A. 不回读销毁数据的审计补正

仅从已经看过的工具输出或现存合规公开记录，列明上批实际失败 case ID、命令、
开始/结束/销毁时刻和曾持久化的日志摘要。缺失即 UNKNOWN，禁止追溯编造。
原 recordedAtUtc=2026-12-01T00:00:00Z 在报告交付时尚在未来；区分日历标签与观察时间。
原“协调者并发修改导致失败”仅凭 mtime 不成立：须实际运行起止和前后字节摘要，
否则改记因果 UNKNOWN，不把猜测当根因。

原 Other Python 19 模块包含两个 L3 learning 文件并发生收集错误，违反本批选择边界。
补正需如实保留该事实，区分发生收集、实际外部调用、是否访问配置；无证据项 UNKNOWN。
不要为调查读取密钥库或导入这些文件。下一次仅从生产 preview 选择器取列表：
selected411/deferred3，核对实际 inventory，不使用目录 glob 把 L3 带回。

前端 PASS 保留为执行者报告的102文件/1026项与构建 exit0；不要声称完整可追溯证据
已经齐备。可对当前仍在的构建作前瞻摘要，不追认旧日志/构建时刻，不重跑前端。

## B. 最小因果探针

协调者已在 /dev/shm 验证当前用户0700目录可执行原 /usr/bin/true 副本，
native exit0，空闲约8.3GB，探针根已删除。可用全新 /dev/shm 根，
不改 mount、不清用户数据、不降低原4GiB磁盘门。
本任务实际分配上限256MiB（按 blocks，不按稀疏逻辑长度），最长1800秒，
运行前确认空闲内存与文件系统裕量；不足则报告，不强行运行。

1. 用原 verified bootstrap 与现有
   tests/binding_acquisition_fixture.py::declare_owned_validation_listener
   证明实际 owned 子进程 HTTP fixture 可被原守卫接受。
   可使用同解释器 -u -m http.server、全新中性文本、127.0.0.1 正端口，
   通过原声明桥和内核归属证明后至多一次 GET；真实 wait/清理。
   对照同进程 ThreadingHTTPServer 被拒。禁止扩大网络允许集合或改守卫。
2. 只重现足以归因的治理/历史 source-proof 失败 case，记录精确 ID 和失败断言。
   不全量Runtime/95模块，不跑真实 canary，不把旧 before hash 改成当前 hash。
3. 对 action_ledger 提取回调缺 additionalTasks 的断言核对真实词法依赖。
   建议补测试上下文或真实组合，不改冻结 runner 来迎合提取器。
4. 如确需小范围 harness 对照，在 RAM 根重跑最少代表 case，区别空间不足与
   缺准备环境；锁/依赖/解释器只从当前合法输入创建，不借用历史运行身份。

## C. 最终交付

新增 242-qualification-causal-triage-result-2026-12-01.md/.json：
实际时间、命令/退出、case、归因证据、UNKNOWN、根引用摘要/截止/销毁/owned0；
独立列出原结果补正和 L3 选择偏差。
提出一次性 test-only 修复 allowlist（准确文件和原因），优先：两个 Runtime HTTP
fixture + 最小 owned-child 测试助手、action_ledger 词法夹具、治理历史状态夹具。
历史 source-proof 必须保留冻结证据，可考虑受控源码夹具而非改历史 pins。
不要改源码实施；Codex 将在独立审查范围后统一准入并继续同包修复。

Placement: this machine (local), the user named this workspace.
