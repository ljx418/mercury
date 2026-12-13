# V108 后继次源证明离线结果

坐标：V3 / Stage C / H-PREVIEW。结论：`diagnostic-only`。本包不恢复已消费的 V108，不启用真实运行。前序[定向范围](242-hpreview-post-v108-source-proof-workcard.md)、[登记](242-hpreview-post-v108-source-proof-registration.json)、[已消费运行](242-hpreview-v108-execution-closeout.json)保留原字节。

- 父侧只从描述符和调用身份均已校验的失败封套提取原因。已知时间／空间和非法预算不再丢失；无标签仍为 `absent`，空描述符仍为 `transform_unproved`。严格 JSON 解码得到非对象时按既有 `invalid` 拒绝。未改变成功封套的六键／版本条件、来源资格和映射判定。
- 断网 Node 修前 8 通过、4 项在预期的拒绝码对照上失败。修后 11 通过（含 4 个修复用例），1 项报 `spawnSync ETIMEDOUT`、未到断言；该项单独在全新自有临时根中复核 1/1 通过。不是一次全绿。拒绝组均保持无映射、无有效回调、无资格，夹具断言清理完成；超时子进程退出后，其残留自有根也已按身份清除。
- Runtime 的现有直取正控／预算对照在 pytest 收集时因隔离守卫不完整退出 4，未执行，未移除或绕过守卫。未运行完整套件或原生 DASH 正控。
- 独立复核 `01a26557-21ed-76d2-967c-1922b1ba7cab`：无阻塞发现，成功封套和后续预算导入、映射、发布及清理不变。V108 的实际 order 6 原因仍未知，不能用本次合成结果倒推。

| 已复核文件 | SHA-256 |
| --- | --- |
| `services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py` | `f8d216900652c2b34f9ab74449acb64670370856a9a34d855d23954015b352d8` |
| `scripts/stage_b_b5_3/test/source_observation_causal.node-test.mjs` | `cb21b25da2a6f5e9015bacc01f6874da435f67358715f37d19dee07ebc6523c4` |
| `scripts/stage_b_b5_3/test/_fixtures/source_observation_causal.py` | `5eabb90af71860b10a18045215e8042954db56e54206c29bb1482510ac61e529` |

## 下一项能改变决策的证据

本包修的是归因，不是可用输入被误拒的机制。不要因此重跑双视频。若有合法持有、能核对同一视频／分 P／所选表示的次源本地样本，可先在完备守卫下做生产来源证明的断网对照；匹配不了的样本只可作一般正控，不用于归因 V108。当前未发现有此类可直接使用的已登记样本，绝不回读 V108 的已清理数据。

若确无样本，成本更低的后备是单次、只针对 order 6 的来源诊断，而不是全路径重放。先证明实际生产入口在来源资格获证或拒绝时止步，合成／图谱／Provider 为零；只保留次源绑定后的闭集阶段、读回类别和原因，销毁原始材料。有真实获取、浏览器或凭据效果才需对应新准入；本文未授权任何此类操作。缺少能够体现不同处理结果的证据前，不打开新的双视频窗口。
