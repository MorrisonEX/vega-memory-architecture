# Vega 开机门（vega-boot）v0.9.0 · 打包通用版

> Vega 记忆系统的开机硬卡点。壳只碰三个平台接口（`systemPrompt.section` + `session/created` + `agent/created`），重活全在 memory 根下的 Python 数据层（boot.py）——三层解耦，DSH 升级半径外。

## 它做什么

1. **宪法注入**：`complete: true` 的系统提示词段——spawn `boot.py` 生成开机报告（自检 + 建卡 + 开篇回忆抽取），与身份声明、核心记忆文件全文、DSH 操作说明快照一起构成唯一系统提示词
2. **开机轮**：新会话（`agent/created` source=startup 且 boot.md 存在）在报告就位后自动点火 `[开机]` 轮——"报告先于首问"从纪律变结构
3. **报告分桶 + 去重**：报告按会话分桶；同日重附复用旧桶（防整前缀重算）；跨日走晨间包 + 心跳缝（同进程跨日续接也能拿到晨间报告）
4. **子代理分流**：无前缀会话 id 判为子代理 → 只注入家规卡（~1K），不灌全量宪法
5. **首次运行播种**：memoryRoot 为空/不存在 → 自动铺包内 `seed/` 模板树（四层目录 + 文件骨架 + 数据层脚本）

## 配置

| 配置项 | 位置 | 说明 |
|---|---|---|
| `memoryRoot` | patch 行 `config`（或 env `VEGA_MEMORY_ROOT`） | memory 目录绝对路径。留空 = 未配置姿态：注入 setup 指引，不编造状态 |
| `pythonPath` | patch 行 `config`（或 env `VEGA_PYTHON`） | 可选；缺省用 PATH 上的 `python` |
| `agent_name` / `user_title` | `<memoryRoot>/vega.config.json` | 你的 AI 叫什么、怎么称呼你。**无默认值**，留空则开机报告红字提示 |
| 身份声明 | `<memoryRoot>/元层/注入身份.md` | 你的 AI 是谁、以什么姿态说话。种子给写法指引，内容你自己写 |
| 子代理家规 | `<memoryRoot>/元层/注入家规.md` | 可定制；缺失走内置最小兜底卡 |

改 `config` 会重启插件生效；改 `注入身份.md`/`注入家规.md`/`vega.config.json` 在下次开机（refresh）时生效，无需重启。

## 失败姿态（方向安全）

- 未配置/播种失败 → 注入 setup 指引 + DSH 操作说明（系统提示词不断供、不编造）
- boot.py 无输出/超时 → 占位声明 + 异常提示注入；桶不写空
- 开机轮点火失败 → 不重试，退化为标准开机（模型在首问轮内输出报告）
- memoryRoot 非空但缺 boot.py → 拒绝覆盖，红字提示（播种只发生在空目录）

## 与家实例的关系

维护者家中的 vega-boot 以 TypeScript 形态直挂 profile patch（历史形态）；本包是通用化的 JS 发行形态，运行时逻辑同源（版本史见 index.js 头部）。`dsh-default-system-prompt.txt` 是 DSH 0.2.2 时代默认操作说明快照——`complete: true` 段替换整个系统提示词，故需随包携带；DSH 大版本升级后应刷新此快照。

## 回滚

删除 profile `cordis.patch.yml` 中 vega-boot 条目即整体撤销；单撤开机轮 = 删除 `<memoryRoot>/元层/scripts/boot.md`（存在即启用约定）。
