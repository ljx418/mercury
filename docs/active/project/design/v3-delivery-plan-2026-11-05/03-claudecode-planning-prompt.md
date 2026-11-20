# ClaudeCode: V3 全阶段计划重整协作

```text
你在 Navia 主工作树，本轮是计划贡献者，不是独立审计者。
用户要求暂停产品实现，整理覆盖全部 V3 的自动开发计划。不要延续旧窗口
P1..P5 实现命令。保留全部已有修改，不启动新测试长跑或外部动作。

先读 AGENTS.md、design/v3-execution-control.json、project-stage-workflow.md，
再读以下路径（均在 docs/active/project 下）：
- design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md
- contracts/gc-b6ae/acceptance/ENCODING.md（若文件大小写/位置不同，精确列举该目录确认）
- evidence/v3_media_companion/v3-completion/gc-b6ae-p1-p5-offline-implementation-2026-11-04/
- design/v3-chat-know-development-plan.md
- design/v3-continuous-development-and-acceptance-plan.md
- design/v3-5.10-media-experience-repair-plan.md

唯一允许写入：
docs/active/project/design/v3-delivery-plan-2026-11-05/04-claudecode-inventory.md
用 apply_patch；不要修改产品、冻结合同、历史证据、控制文件或其他 Agent 文件。
若没有 apply_patch，返回文本，不换用 shell 写入。

任务：基于实际文件给出精简但可执行的贡献报告：
1. P1..P5 哪些是已实现、已测、未证明；不要用测试数代替义务覆盖。
2. T01..T28 尚未闭合义务，尤其 T22 v2 aggregate 与 T24 真播放器；
   核对 ENCODING 的延期是否允许 P5 完成，标出文档冲突，不自行裁决。
3. 一个集中补齐批次的文件所有权、顺序、具体测试命令及正/负 oracle。
4. Stage C/D/E、Manual Runtime、Chat/Know 尚需哪些代码/测试/验收，
   可只读源码与测试确认，不把历史 prototype 当现行 PASS。
5. 哪些极端变体可后置，哪些涉及内容身份、安全、原子发布或日常播放必须保留；
   这是建议，不能直接改变冻结要求。
6. 最短到人工预览的路线与最终验收的区别。给任务级工作量范围与前提，
   不承诺 Provider 成功率或墙钟交付日期。

禁止 Cookie、历史私有源、Provider、真实 BVID、Chrome、候选入口、授权消费、
盲评、sentinel、联网、依赖安装、commit/push/reset/clean/revert。
不要重跑全量 Runtime/Stage B；本轮只读检查和文档。
完成写唯一贡献文件并停下，返回文件路径和最重要三项缺口。
```
