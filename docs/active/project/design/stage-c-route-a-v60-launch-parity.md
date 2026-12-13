# v60：生产启动环境对照与最小修正

坐标：V3 / Stage C / H-PREVIEW。v59、v60 与先前本地资格均已消费。
本对照不读取历史运行目录，也不启动浏览器、Runtime、媒体或 Provider。

## 观察到的差异

| 边界 | 本地资格 | v60 生产 runner |
| --- | --- | --- |
| Chromium、扩展、启动所有者 | 已绑同一批字节 | 已绑同一批字节 |
| 进程环境 | 独立 PID/网络命名空间、白名单环境，无 `TMPDIR` | 真实 runner 进程，绑定绝对 `TMPDIR` 为私有 phase 根 |
| 浏览器 profile | 单层自有临时根 | 私有 phase 根下两层新鲜目录 |
| 结果 | 空白页可用，关闭及根清理已证 | 启动失败，归属终态未知；order 6 未开始 |

[Chromium 单例实现](https://chromium.googlesource.com/chromium/src/+/HEAD/chrome/browser/process_singleton_posix.cc)
将单例 socket 放在临时目录；
[POSIX 临时目录实现](https://chromium.googlesource.com/chromium/src/+/master/base/files/file_util_posix.cc)
优先使用 `TMPDIR`。以该机制构造同长度的合成路径，在本机用 AF_UNIX 实测：

| 本地对照 | `TMPDIR` 字节数 | socket 路径字节数 | 实际绑定 |
| --- | ---: | ---: | --- |
| 短根 | 46 | 92 | 成功 |
| v60 等长合成根 | 68 | 114 | `AF_UNIX path too long` |
| 内核边界 | 61 / 62（等长合成） | 107 / 108 | 107 成功，108 拒绝 |

主对照调用生产 `validateFreshOwnedRoot`、`createOwnedOperationRoots`、
`createPreviewPhaseTemp`、`previewPhaseTempForChild` 和 `removeExactOwnedRoot`，
由一次性 Python 子进程按实际注入的 `TMPDIR` 绑定本地 socket。两根均由原所有者删除。
这证明当前生产路径设计能越过系统边界，是优先修复项；没有取得 v60 的 Chromium 原始
故障证据，不能将 v60 的历史底层原因改为已证。

ClaudeCode 独立只读复核已返回（`task_3b45641da85e` /
`ctx_6496505f17f1`，Orca `worker_done`）：已核对固定 Chromium 的摘要、
生产 runner 的 phase TMPDIR 与两层 profile、正式预检仅构建启动计划的边界。
复核同意路径长度优先修正，但也指出原资格检查的 PID/网络命名空间不同，
现有错误码不能还原 Chromium 原始拒绝。具体路径模型以可执行对照和上游实现为准：
用户 profile 内的 SingletonSocket 名称可指向临时目录中的实际 socket；
不要把 profile 内链接路径长度直接当成内核实际绑定长度。缩短运行根同时缩短两者。

## 推进到人工反馈

1. 只缩短**下一次**新鲜运行根 basename，例如 `nhp-` 加 16 位随机十六进制字符。
   运行身份继续由计划、父子授权和目录归属绑定，不靠目录名承载。
   保留同一 Linux 临时文件系统、相位隔离、拒复用、原删除守卫和绝对期限。
   不把 `TMPDIR` 指向共享目录，不开第二个清理所有者，不改 Chromium 参数及产品合同。
2. 新准入下进行一次生产几何的本地启动确认：实际经过生产目录构造和浏览器调用，
   使用短根与生产 profile/fixture 嵌套，保留生产 env 配置边界但不携带 Cookie 或凭据，
   只进本地空白页，不访问外网；退出与清理均闭合才允许双视频。旧资格不是这条路径的证明。
3. 一次 fresh order 5 → 条件 order 6，继续沿用原预算、候补零、替换零、重试零。
   有真实体验才交付 C0–C4 截图；无真实证据不得标通过或进入后续阶段。

当前只承诺完成离线对照和准备工作；不激活生产运行。Codex 负责准入、集成、启动和清理；
ClaudeCode 已完成只读交叉复核，未接触旧根或任何凭据，不承担实际运行。

需要一次新的合并决定：允许一次短根、生产目录结构的静音 Chromium 本地检查
（空白页、无 Cookie、无外网、无 Runtime、无 Provider；至多 60 秒，关闭和清理必须可证）。
仅通过后，允许一次鲜活身份的双视频候选，沿用
[原预算和交付边界](stage-c-route-a-v59-followup-admission.md) 中的 8 GiB、30 分钟、
order 5 / 条件 order 6 及各自请求限制。相比上一轮只改变新运行根的长度，不授权任何
重复尝试或旧目录处置；两道检查在同一次决策内，但各自一次性留证。
