# H-PREVIEW V99 后：图谱结束原因归因

状态：离线归因完成，未改变产品、协议、额度或真实准入。V99 是已消费的 no-go，不读取其已清理根，不重跑。

## 已证与未证

- [V99 收尾](242-hpreview-v99-execution-closeout.json)与公开拒绝证明：order 5 来源、合成产物绑定和显示已完成；图谱在 `response_unpack / finish_incomplete` 被拒，未进入布局和 order 6。没有证据恢复原始结束枚举或推定请求达到 token 上限。
- 提取当前生产解包、严格 JSON 读取、诊断和 C3 序列化函数，在不导入运行应用的进程中以合成输入执行。11 个归类对照通过：`stop`、`tool_calls` 只通过合法工具的解包；`length`、`content_filter`、`insufficient_system_resource`、`aborted` 和任意未知字符串均进入 `finish_incomplete`；空、null 和非字符串进入 `finish_absent`；完成值配畸形工具 JSON 另行拒绝。没有测试或宣称真实 Provider 成功。
- C3 的生产请求由 `ConceptGraphService._request_bytes` 构造，不走同名合成适配器的请求构造分支。用合成 schema 复验：强制单工具、strict、非流式、`max_tokens=12000`，未设置 `thinking` 或 `reasoning_effort`。
- [DeepSeek Chat Completions 文档](https://api-docs.deepseek.com/api/create-chat-completion/)区分上述结束值，并说明普通 API 未指定模式时启用 thinking，命名工具选择需要禁用 thinking；[工具调用指南](https://api-docs.deepseek.com/guides/tool_calls/)给出显式禁用的写法。V98 在同一路径已真实发布图谱，因此不能把公开文档直接当成 beta 路由在 V99 的实际模式，也不能据此宣称 V99 遭遇 HTTP 400。

## 推荐下一步

1. 先补只读诊断，不改拒绝判据：只在现有“非完成结束”分支映射有限类别，例如 `output_limit`、`filtered`、`provider_capacity`、`aborted`、`unknown`。保留冻结的失败终态，不把错误改成成功。不保存原始枚举、响应、请求、推理文本或凭据；未知值不得透传。选用新版本的私有诊断和脱敏收据，旧证据含义和校验不变。
2. 若要提高下一次图谱成功率，单独审查 strict 图谱显式 `thinking: { type: "disabled" }`。它改变已批准请求字节，必须重新绑定请求/确认并重新资格验证，不能悄悄混入诊断。保持 12000、单一锁定接收方、一次图谱、每源八次共享额度和拒绝不完整返回；不要把该候选说成已证实能修 V99。
3. 优先补结束原因归类和泄漏负例，再决定是否合并一次经批准的传输资格及全新双视频。裁决按可见证据分支：容量或中止不加预算，过滤不绕过，只有 `output_limit` 才评估输出形状与额度。原样重跑没有新的归因价值。无真实授权不启动。
