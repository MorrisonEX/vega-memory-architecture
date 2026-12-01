# 薇珈卡片实时校验（vega-cardwatch）

## 功能

CherryStudio 时代 PostToolUse hook（P0-14 实时卡片校验）的 DSH 等价物，2026-11-16 迁移日随搬家优化清单第②项落地。

- 监听 `tools/post-execute`（观察型瀑布事件，范式 = 官方 `dsh-repeat-tool-reminder`）
- 命中条件：工具为 `write` / `edit`，且 `file_path` 落在 `/cards/` 下的 `.md` 文件
- 命中后 spawn `memory_linter.py --hook-posttooluse`（stdin 传 CS 时代 payload 契约），判据与开机 P0-14 共用 `card_format_violations()`，单一权威源
- 违规 → 文本经 `PostToolDecision.additionalContexts` 回灌模型上下文，当场修正
- 校验链路首次失败 → 回灌一次性「实时校验不可用」提示（降级不静默，防盲区）

## 使用

装上即生效，无 UI、无配置动作。Python 解释器、linter 路径、超时为 `index.js` 顶部常量（本机布局），memory 搬家时直接改常量。

## 局限

- 只拦 `write` / `edit` 工具；经 `pwsh` 等 shell 写卡不触发实时校验（开机 P0-14 仍兜底）
- 不 import 任何 `@deepseek-ai` 运行时包（本地链接 bundle 解析不到 asar 内包，0.1.0 实证）；回灌消息为手搓 UserMessage 字面量，形状经 dsh-llm 源码核实，若上游消息模式变更需跟进
- 任何异常一律放行工具调用（宁缺校验不阻塞干活）；`createUserMessage` 构造失败仅 console.error，该次反馈丢失
- 回灌消息 `source.kind = 'vega-cardwatch'` 为自定义标签，若未来 DSH 校验收紧 source 枚举需跟进

## 卸载

插件管理器移除本 bundle（`remove_bundle`），或 Plugins 页禁用。
