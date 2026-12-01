# vega-handover

**版本 0.1.0 · 2026-11-16 · 薇珈的记忆系统配套插件（三件套之三：vega-boot 开机 / vega-cardwatch 卡片校验 / vega-handover 议题接管）**
**逻辑层 v0.2.0 · 2026-11-18 · 接管语义改「全量排空」（ARCH §5.6 同步修订，雪亲王「确认」）**：实证并行窗口从未存在、老卡永不会 resume ⇒ 选中条目 = 🔵/▶️ 接管、未选条目 = ⏸️ 寄居，**老卡全部模块迁新卡、排空即释放**；注意力条目从此只指活卡。安全阀：选中条目匹配不到模块 → 整卡不动、报 manual_required（宁停不误寄居）。沙盒 33 组（含反向）。插件薄壳不变，语义权威 = takeover.py docstring。

## 解决什么问题

DSH 通用选择工具 `ask_user_question` 让模型在开机接管时手工把 ⏸️ 暂停议题拆成子项展示，
点选后没有任何机制执行 ARCH §5.6 规定的搬运簿记（议题搬入新卡 / 老卡移除 / 注意力 ⏸️→🔵），
展示粒度与簿记粒度脱钩。2026-11-16 实际发生：ENV 事项经待办路径完成后，老卡内的镜像节点
无人销账，留下会误导后续会话的过时残留。

裁决（雪亲王）：**不改 ARCH 宪法，改平台侧适配规则**——「不能老是改我们的」。

## 机制

注册 `vega_takeover` 工具（`ctx.tools.register`，工具定义手搓字面量，不 import 运行时包）：

1. `takeover.py --list` 解析 SESSIONS 注意力 ⏸️ 节 → **条目粒度**选项（想拆子项也拆不了）
2. `ctx.userQuestions.ask` 弹原生多选卡（与平台选择卡同一 UI 缝）
3. 按点选 `takeover.py --apply` 自动执行整套簿记，返回结构化结果

簿记安全边界（在 takeover.py，沙盒 26 组验证含 4 组反向）：模块匹配歧义 → 拒绝不动；
目标会话卡缺失 → 报错零改动；不做备份（git + transcript 可溯，整合协议判据）。

## 三层解耦

- 数据 = Markdown（SESSIONS / cards，更新半径外）
- 逻辑 = Python（`memory/元层/scripts/takeover.py`，权威源，可独立手动使用）
- 插件 = 薄壳（本包，只搬运 JSON；升级 DSH 不伤逻辑）

## 回滚

`plugin_manager remove_bundle @local/vega-handover` 一键卸载；takeover.py 不受影响。
