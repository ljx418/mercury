# H-PREVIEW：密封预检握手取证与新鲜准入草案

**坐标：V3 / Stage C / H-PREVIEW。状态：离线草案；不能启动。**

## 已完成的离线接入

- [机器可校验的单次取证草案](242-hpreview-attribution-offline-draft.json)绑定新的拟议 run、authorization、短根和物理 ordinal 8（共享第 11 次），并逐字节绑定旧候选的两份公开收尾。它只有离线审阅期限，不是运行租约；该身份和申领位尚未在生产申领库登记。
- 在 0700 临时库里用生产申领器演练过期、前序不成立、错计划、错身份、跨 ordinal 和重复申领。离线草案无法通过真实启动入口。未写入真实申领状态、执行控制或 Stage Packet。
- 已在禁网、只读挂载下校验候选源码闭包和原 99 个扩展构建文件，未重构建浏览器扩展；已有桌面 exporter 用隔离目的目录验证 C0–C4 所需格式、漏项拒绝、错身份及清理不成立时拒绝。
- 本轮聚焦 23/23，执行控制与 Stage Packet 均通过。禁网只读闭包 769 文件、未解析 0，文件清单 SHA-256 为 `b8fac662e557b3da7458de08607551270174a69fa8a82a1ce32ec7be74bfb8bc`；扩展清单 SHA-256 为 `73d5edd2fad9e0fc47ef8526b4ab1e0cc2a0a47b0a2be87fbbfc729b30d344b8`。独立复核通过的离线草案 SHA-256 为 `1a6e075f88248a47640328034380755097ecda30195502e7e1515644cb28f387`；这些是准备证据，不是新候选的运行准入。
- 取证草案仅允许握手：无 Cookie 准备、无公共元数据、无 Runtime、浏览器或 Provider；握手通过也必须停止。现有生产入口先准备 Cookie，再启动预检，不能直接用它执行这份零动作范围；还需接入专用的握手终止点。双视频全量预算独立列为参考，不授权把取证提升为预览。若后续选择一次完整候选，则应只签一份覆盖真实产品路径的新计划，握手失败仍立即停止。

## 已知结果和仍缺的证据

- [上一轮预检失败](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T042000Z/preflight-failure.json)只记录 `metadata.previewScope` 与随后的通用异常；[控制器退出](../../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261207T042000Z/controller-exit.json)证明该候选已经关闭、自有根消失。两个来源未进入产品流程。具体子因仍为 UNKNOWN。
- 新的内部预检失败收据 v2 在原投影之外保留 `scopeHandshake.parent`、`scopeHandshake.child` 和 `scopeHandshake.scopeCheck`。它不改变准入谓词。父侧的 `sent` 仅表示发送回调成功，不证明子侧接收；没有作用域检查或没有有效、已退出进程的收据时，子侧保持 `not_observed`。旧 v1 收据保持原样。
- 结论：**可归因性已补齐，原故障尚未证明修复。** 本草案不是候选许可。第 9 次的中性诊断已经绑定第 10 次的精确后继，不能改绑定、借用结论或延长年龄；第 10 次候选和物理 ordinal 7 申领位均不可复用。

## 从草案到准入：唯一顺序

| 顺序 | 责任与动作 | 通过证据 / 停止条件 |
| --- | --- | --- |
| 1 | Codex 核定下一次是真正修复后的验证，还是独立批准的单次取证。 | 有受检的具体修复，或另有明确的单次取证目的与新授权。没有则停在离线。取证未能归因也不重试。 |
| 2 | 在新鲜、未激活的计划副本中绑定前一轮公开失败、控制器退出和清理收据，分配全新的 run / authorization / 申领位 / 自有短根、候选计划与审查摘要。 | 校验计划不得命中旧 run、旧 claim 或旧诊断后继。当前 launcher、图谱委托和 Python 控制验证器只认识旧 profile 的精确后继；必须先以一个单次 scope 增加新 profile，并用新旧束缚交叉负例证明拒绝旧授权、错后继、缺失事实、异常预算和重复消费。不得直接改旧 profile 或拿历史预检批准作真。 |
| 3 | 在零外部动作下，对实际待启动组合冻结源码、构建、工具、预检依赖与单次预算；独立非贡献者复核。 | 重新校验本次改动的闭包摘要、保留未变的 Chromium 与构建证据；运行下方命令。Node 真实准入、源码冻结、前置证据、图谱委托四个谓词须在封存计划和对应构建的只读挂载中通过。使用临时控制副本做校验，不提前在真实控制文件开放权限。 |
| 4 | 仅在独立复核和新授权生效后，原子绑定 Execution Control 与 Stage Packet，重新核验期限及证据，然后从正式桥接入口启动一次。 | 沿用生产只读构建挂载和外围退出/清理观察者。已有入口是 `node scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs --owned-root=<新计划绑定的短根>`，不能直接调用 operator 或 runner。禁止通过改环境、日期或直接 IPC 注入权限。 |
| 5 | 按本次授予的模式执行并关闭。 | 取证版：握手结束即停。完整版：预检失败即停；通过才执行 order 5 完整视图，且发布/图谱/账本/图谱资源清理全部闭合后才执行 order 6 核心视图。两种模式均保存 v2 双侧状态（适用时）、进程退出和外围清理证据。 |

完整候选保持原单次边界：30 分钟上限、8 GiB 空闲底线、一次 Cookie 读取、最多两次公共元数据请求、一个自有静音 Chrome 和一个隔离 Runtime；order 5 合成与图谱共享最多 8 次且图谱最多一次，order 6 最多 8 次且图谱为零；零重试、零替换、零 reserve、无原始媒体上传。新候选的产品 Provider 准入证据需由新计划独立绑定；本离线工作不重复探测。

## 离线复核命令

以下检查当前离线基线，不是待运行候选的准入证明：

```bash
node --test scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs \
  scripts/stage_b_b5_3/test/bounded_human_preview_bridge.node-test.mjs \
  scripts/stage_b_b5_3/test/preview_desktop_delivery.node-test.mjs
node --test --test-timeout=130000 \
  --test-name-pattern='sealed preflight scope IPC|production preflight queries the exact ordered|Route A scopes the owned child|Route A persists only closed failure|Route A v2 handshake' \
  scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs \
  scripts/stage_b_b5_3/test/real_branches.node-test.mjs
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
git diff --check
```

实际新候选复核时，用**仓库外全新隔离副本**运行下列命令。副本必须含冻结源码、计划、独立复核和绑定证据；将候选 Execution Control 和 Stage Packet 放在副本各自的默认路径，重算副本的 Stage Packet manifest。Stage Packet 按验证脚本所在仓库解析控制文件，不能只把原工作树的 packet 参数指向异地：

```bash
cd "${FRESH_REVIEW_CHECKOUT:?required}"
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
```

在同一隔离副本的对应只读构建挂载内调用 `validatePreviewOperationAdmission`、`validatePreviewSourceFreeze`、`verifyStandingPredecessor` 和 `readDelegatedGraphAuthority`。分别做错后继、过期、错摘要、已消费申领位对照；没有新材料时这一步不得宣称通过。

密封测试预期：正控仅访问 order 5、6 的本地替身；父拒发为 `guard_refused / ipc_disconnected`，错摘要为 `not_observed / response_rejected`，直断为 `not_observed / ipc_disconnected`，超时为 `not_observed / ipc_timeout`。四个负例退出 1，元数据、Runtime、浏览器和 Cookie 解析边界未进入，观察到子进程退出和阶段自有根清理。测试注入端不冒充生产父端观察。v1 兼容；v2 拒绝任意字符串、额外字段和矛盾事实。

## 人工验收交付

| 体验项 | 必需真实证据 |
| --- | --- |
| C0 | 两个工作区切换并返回，任务、摘要、证据不串源。 |
| C1 | 两个视频各自的摘要和可追溯证据详情。 |
| C2 | 两个来源各自的定位及播放器回跳，目标来源与时间匹配。 |
| C3 | order 5 图谱生成、拖动、保存及重开后位置保持。 |
| C4 | 窄窗的键盘焦点、主要操作与恢复。 |

用生产 exporter 交付桌面中文 HTML、脱敏截图/采样帧和 manifest。仅在正式终态与同一新 run 的桌面材料一致时，才安排用户异步验收。缺项标未验证，不用截图替身；不宣布正式 Stage C 或 V3 通过。
