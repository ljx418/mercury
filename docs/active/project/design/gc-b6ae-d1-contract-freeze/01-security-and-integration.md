# GC-B6AE D1 安全与接线裁决

生效条件：独立增量审查通过、freeze.json批准且机器门绑定精确manifest。
满足条件之前只允许合同校验；满足之后仅开放P1..P5本地实施，始终不开放候选运行。
本批是 D0 之后的实际合同冻结，不改写 D0 的封存文档或审查历史。

## 1. 批准范围与拒绝范围

唯一产品策略在 `docs/active/project/contracts/gc-b6ae/policy.json`。
所有上限是保守准入上限，不是吞吐保证。P1 必须证明环境能力；超限/不支持时失败，
不得以“为了六源通过”为由增加预算、改时间窗、补语义引用或延长原视频留存。

本地导入新操作在准入前拒绝；保留原 v1 功能和原始输入早删保证，不降低 WP-B 验收结果。
门户只对本任务真正消费过的完整 part 提供新操作；无消费 receipt、无 mapping proof、
section、其他门户、过期 cache、未知 edit、不可证明 remux/audio offset 都不可用。
所有已有历史候选及 child-06 不可复用；当前站立授权不授权绕过实现检查点。

本包不增加 raw retention、不允许原始媒体/截图上传、不触发 OCR/VLM/Provider/重下载。
采集阶段的额外本地 mapping 观察是公开声明的产品变更，有独立限额；display 阶段不联网。
完整 part 的播放器/movie-time 对应关系是新适配器合同，实际门户呈现仍须后续真实验收。

## 2. 唯一权威与跨进程协议

task-store SQLite 是 task/semantic/display heads、操作、预算和操作 epoch 的唯一事务域。
工具根的共享容量、cache generation、dependency generation 和 worker admission 用产品
所有者的跨进程 journal + advisory lock；禁止各 Runtime 独立计数后声称“全局一个”。
锁顺序是 publication fence -> cache/dependency metadata -> task-store transaction；
禁止在这些锁内执行大文件 hash、解码、子进程等待或网络请求。

提交：验证/安装不可变文件 -> fsync -> 关闭源与 decoder -> 短 fence 重验原 binding、
撤销 ticket、deadline、expected head -> 原子提交 head/result/event。任何变化都 stale。
撤销：同一 fence 内先写撤销 epoch/tombstone -> 释放锁 -> 停止/回收 owned worker/readers
-> 删除并验证 absence。删除失败持续占用配额且不能回答已完成。源到期不因 reader 延长。
未完成 operation 在重启时仅恢复清理，不能恢复解码。清理失败事实锁存，不可重放为成功。

新 schema 的状态约束、资源数值、唯一 ID 文法以候选产品 schema 为准；相等性、摘要、
时间有理数约分/窗口归属、CAS、文件存在和跨进程效果仍须生产语义 oracle，不由 JSON
Schema 的形状校验代签。`semantic-obligations.json` 将这些义务显式列出。

## 3. 校验器方案

产品新路由使用 Python `jsonschema.Draft202012Validator`。Node B6 新版本通过已封存的
prepared Python 执行一个私有、受控的 schema-validation subprocess，stdin 传规范 JSON，
stdout 只返回通过布尔与 allowlisted 问题类别，不输出内容/路径。完整 bundle JSON 传输上限
256MiB（包含 base64 膨胀），输出64KiB、墙钟20秒、子进程内存硬限2GiB；其余非二进制
JSON metadata合计16MiB。最多8张原图+12张display图各8MiB、原derivative16MiB，全部
base64后的上界加16MiB metadata仍小于256MiB。严格在序列化/写入前逐件计量并累计；
不得省略图片或跳过完整schema来适配上限。P5实证大包正控及各上限exact/one-over；D1
仅校验合同容量一致性，不宣称真实校验子进程已实现。绑定解释器/包环境/助手源码/schema清单，
关闭网络解析和外部 schema retrieve。
超限/异常即失败，不以现有 JS v21 子集校验器尝试兼容新 schema。
旧 V2.1 verifier 与旧 protocol 仍按原规则验证。新 keyword 不允许静默忽略；新 validator
以完整 Draft2020-12 支持当前合同，不手写 subset。跨语言 canonical/rational/hash 语义
用独立 Python/JS 对拍，不能把 schema 正例数说成一般语义等价证明。

## 4. 解码隔离与 P1 可行性门

候选版本 PyAV 19.0.1 已在当前环境存在，但未直接声明；P1 将它加入直接依赖和 sealed
执行身份，并记录实际 wheel/动态库内容身份。不得自动 pip 下载/安装或替换现有工具。
worker 最小环境不含 Provider/Cookie/key，不继承无关 FD；只读 source file object
提供累计 I/O 计数。允许受控代码/库加载，但不能打开任何额外媒体或网络资源。

Linux 强制隔离必须有：不可提高的内存/CPU/文件输出限额、owned process containment、
父进程死亡时停止、不可绕过的网络禁用、外部 media reference 拒绝。具体 syscall/进程
实现由 P1 选择现有可用机制并证明，不能只做字符串过滤或事后 RSS 轮询。当前没有可用
`bwrap` 命令的只读探测结果，不等于系统不支持其他隔离；也不能宣称隔离已被证明。
若本机无法提供强制边界，P1 输出精确 capability failure 并停回 Codex，禁止做 P2..P5。

pixelTransformId=`navia-rgb24-fit1280-png-v1`：按源显示旋转元数据作0/90/180/270整数旋转，
其他角度拒绝；保持显示宽高比，最长边不超过1280且不放大；输出紧密行序 RGB24。
色彩矩阵/范围来自已验证元数据（BT.601/BT.709/BT.2020 SDR），缺失/矛盾或 HDR 拒绝，
不做猜测性增强。缩放用已封存库的 area 下采样，无损 PNG 不写任意文本/EXIF。
具体库路径只在私有依赖对象；公开只保留 identity SHA。像素 hash 对输出 RGB24 原始行字节。
PNG 编码器与色彩/缩放实现身份共同封存；相同目标像素的压缩字节可因明确的库版本不同
而不同，冻结后不得无声明替换。P1 已知像素 fixture 须覆盖旋转、色彩和长宽比。

## 5. 产品与验收接线

正常 UI 成功 synthesize 后，读精确 v2 workspace，明确 POST display；GET/刷新不生成。
状态文案仅为“准备截图中 / 截图不可用 / 已取消”，不把不可用伪装成“生成完成”。
旧任务或 local import 使用 v1 阅读，不隐藏原功能。用户取消操作单独取消展示，不能被
旧 terminal task cancel 的早退吞掉。切 task 时取消自己的未提交操作并拒绝旧响应。

runner 也必须执行相同正常产品 POST，不依赖 UI 恰好触发。只 POST 一次，500ms轮询、
125秒总界；原语义 derivative 走认证 generation bytes GET，不再扫描目录取第一文件。
产品操作计数进入独立 display 账本 plane；providerCall/runtimeSynthesize 不增加。
图、manifest、catalog、derivative 逐字节重读；捕获/cleanup闭合后才能 sourceCompletion。

新验收 bundle 不修改原语义目录或引用。新展示 frame 不冒充 mev/mtr evidenceId。
只有机器正向才能独立 host review；图在窗内并不保证语义相关，四轴及所有 critical
错误仍独立裁决。图像被取样/展示这一事实不能为 claim 增加语义支持。

## 6. 执行权限

D1 正式批准后仅启用离线 P1..P5，实现过程中可在原冻结范围连续推进，I1只合并跑一次。
允许：自有临时合成视频/图片，真实本地 decoder，loopback API，受控短命 Runtime，
不展示窗口的本地合成播放器测试。这些是本地测试，不许写成零本地进程。
不允许：真实 BVID/历史私有源/Cookie/公网接口/Provider/外部 evaluator/用户浏览器，
也不创建或消费新 child。实现完成必须停 Codex I1；不得自动进入 fresh 六源/B7/Stage C。
如果只有 P1 失败则报告 P1 BLOCKED，不能写 OFFLINE IMPLEMENTED。

本政策不授权新的私有数据用途或更长留存。若必须扩大上述边界，回到单独合同/安全决策，
需要用户决定的高风险变化才向用户提出具体授权请求，不反复请求已有范围的同意。
