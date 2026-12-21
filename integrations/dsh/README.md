# Navia Watch · S1 本地演示

仅处理随包提供的 42 秒虚构样例，没有真实视频解析、登录、模型或图片。服务只读同目录 demo.json，不连接浏览器或 Runtime。DSH 本身处理用户对话时仍可能计费。

在 WSL 使用本机 Node 22、DSH 0.2.1-rc.2 和已有 dsh-tui 配置档。解压后在包含 install.mjs 的目录执行：

```bash
node install.mjs install
node install.mjs connect
dsh-tui
```

本机已预装并关联。请打开新终端，直接运行第三行（或 dst），输入 /mcp，应显示 navia (2 tools): video_brief, evidence_lookup（顺序可能不同）。旧会话不会热加载。默认注册只追加到当前用户 dsh-tui 配置，不要再同时传 --patch。其他后端和 Web 配置不在该范围。

仅撤销默认挂载：在本目录执行 `node install.mjs disconnect`。撤销后可选用单次命令 `dsh dsh-tui --patch "${DSH_HOME:-$HOME/.dsh}/skills/navia-watch/navia.patch.yml"`。若托管段后又新增了用户配置，自动撤销会拒绝而不会删除个人配置。

提问示例：“使用 navia-watch，给我这条模拟视频的一句话简报，再查 e1 并标注时间。”应标明模拟，引用 30–42 秒，不能编造画面。不可用时先查两个工具是否带 mcp__navia__ 前缀，不要重复发送对话。

零模型验证：在包目录运行 `node --test server.test.mjs install.test.mjs`。可直接用下列命令读取本地服务，不启动 DSH：

```bash
node server.mjs <<'FRAMES'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","clientInfo":{"name":"local","version":"1"},"capabilities":{}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"video_brief","arguments":{"sourceId":"demo:navia:p1","revision":1}}}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"evidence_lookup","arguments":{"sourceId":"demo:navia:p1","revision":1,"evidenceId":"e1"}}}
FRAMES
```

手动导入：仅在不存在同名项时，将 navia-watch 目录置于 DSH 用户 skills 下；在支持 stdio 的客户端使用名称 navia、当前 Node 绝对路径和参数 [解压目录下 server.mjs 的绝对路径]。勿同时用两种方式注册。手动导入的内容由你手动撤回。

卸载预装：退出本次演示会话，用同一版本和同一 Node 路径执行 `node install.mjs remove`。仅删除逐文件匹配的四个文件及空目录；有改动会拒绝，保留现场。升级时先用旧包移除，再用新包安装。
