# 集中验收：原守卫的全新根准备方案

状态：候选，尚未创建或执行守卫。只解决合法启动，不跳过conftest。
原测试入口直接启动时，Ubuntu stdlib sitecustomize存在但无operator标记，
operator_bootstrap_state按原设计拒绝PARTIAL。不能据此移除系统模块或用
--noconftest冒充完整验收。

## 已核实的合法代码来源（不是旧DATA）

持久原始CODE目录是 `/home/administrator/navia-private/b6ae-c/wrappers/operator_isolation`。
只读原文件精确路径：该目录下 `sitecustomize.py` 与 `isolated_entry.py`；
不是任何nv-B22等运行DATA根，禁止按前缀搜索其他私有目录。
原guard字节28918、SHA87d34274aa0d69d0b07db075a9e6ceab4b9a8968cac833f8ede7a7124470ae79；
原carrier字节6069、SHAc49fbcbb15f1a2c0005573ec98141d89b04a0f5897510f73aa647aec03fd2949。
carrier原文已支持固定SHA的Ubuntu shim及apport hook，验证后安装绑定guard，
不需要改carrier或测试入口。当前stdlib shim实测SHA为
43d81125d92376b1a69d53a71126a041cc9a18d8080e92dea0a2ae23be138b1e，匹配原carrier。

原USER已批准仅更新独立审查后的源码摘要，原逻辑/权限/阈值/预算不变。
当前native_process SHA仍4c2a2188afb904b2e32d60cfd538ec7e0c0b3a79135423f05e61dc59efc69920。
从原guard只替换以下两个字面量（各恰好一次），候选字节仍28918：

| 绑定 | 原SHA | 当前SHA |
| --- | --- | --- |
| asr_sandbox_launcher.py | 2bac71d82baaa16d3388083e175c9b19c12f3a086148512745ee03c486297212 | dd1d50c7bbf54aa2329b876abe7928e5aa35e88a8b3e9624c618a301aa1afe06 |
| display_representation 16个直接.py排序filename+空格+SHA、换行拼接无末换行 | 93c81166fce1fd7c62716f64da1f3e15efec46dddc08a3d6d6ec02b6983ef86d | 6c2a20fd638aa52617ccbe8da421f23c75e9a98f998e8254a25f4db5b4138136 |

内存构造候选的SHA恰为25919611986ac5c45406b81d36d5aef9fe27485d5c736ec9e6b01cab1259cd5e，
等于当前fixture中既有EXPECTED_GUARD_SHA256，而不是新逻辑/新守卫版本。
这只是原合法CODE的可复现构造，不读取已销毁B22等根中的guard副本或bootstrap收据。

## 准备与执行边界

1. 独立非贡献者确认上述精确字节/绑定/来源后，在全新owned0700根中准备guard
   和原carrier（0600），比对目标SHA、原sourceSHA未变、仅两处字面量差异。
2. 由正式carrier接受显式envelope；所有NAVIA_VALIDATION权威和HOME/XDG/TMPDIR/
   数据库、ASR/task/download/tool/network根均指向此次新根。解释器与工具链绑定
   原始合法安装版本，不复用过期venv/资产拷贝，不读原用户secret store。
3. 先用原operator_bootstrap_state验证真正verified，不以同名假模块/版本变量
   代替真实finder；不运行测试在guard缺失状态，不更改conftest/fixture。
4. 只在完整媒体包源码稳定、独立审查闭环后集中执行适用PREVIEW-FULL；准备阶段
   不先跑全套。按真实退出记录失败，零真实网络/Provider/浏览器/Cookie/媒体任务。
   如需native fixture，仅原有合法资产+原guard边界和既定范围，不安装下载模型。
5. 此次新根用于离线资格，最长两小时且原截止不延长；完成即精确清理，先确认
   自有子进程退出再删除，不广杀或前缀清理，留下无路径/秘密的归属/退出/清理收据。

守卫执行、真实产品操作、媒体人工窗口与正式StageC通过是不同事实。
本方案无真实/付费动作、无旧DATA读取、无原安装/持久配置修改、无实际PASS主张。
