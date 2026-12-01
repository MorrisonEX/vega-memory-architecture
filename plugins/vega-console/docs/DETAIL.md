# 薇珈控制台（vega-console）v0.3.5

> v0.3.5（2026-11-20，雪亲王实机反馈「动画在首轮输出结束后才退场」）：终点判据前移到**流式首字**。
> 根因（asar 源码证据链）：持久 `assistant/message` 帧在步骤收尾（settle）时才落窗，流式期间事件窗只有
> transient `assistant/live-chunk` 帧（逐 chunk append，dsh-api-session-controller
> client/sessions/assistant-stream.ts acceptFrame('chunk') → session.ts publishAssistantEntry →
> eventSource.append）；v0.3.4 判据看不见 live-chunk ⇒ 交接必然晚于整段输出。
> 修正：isEnd 增 live-chunk 分支——`data.chunk` 过 animChunkHasVisibleText（对齐 dsh-llm
> chunkHasVisibleText：text-delta 非空白 / block-end text 块非空白）即交接 = 报告第一个字符落窗的一刻；
> reasoning-delta / tool-call-delta 仍不触发（v0.3.4 早退修复不回退），持久正文帧 + turn/end 保底不动，
> settle-assistant 门控与中途开窗扫描复用 isEnd 自动受益（流式中开窗、快照含重建 transient 文本帧 → 正确判已交接）。
> 沙盒 = 测试_小助手自用/20261120-动画交接点/test_predicates_v035.mjs，32/32（含 v0.3.4 全量回归 +
> 假阴性对照「v0.3.4 判据对 text-delta live-chunk 必须漏判」+ 全程回放证明交接点严格前移）。
> 同版附带修复（2026-11-20 雪亲王控制台截图红框）：注意力条目议题名 span 旧设 flexShrink:0 不缩不换，
> 长条目横向溢出卡片、盖住右栏健康体检列；改 minWidth:0 + overflowWrap:anywhere 卡内换行，
> 卡片指针 span 维持 ellipsis + title 全量。
> v0.3.3（2026-11-19，v5 预览眼验「可以」后集成）：**会话列居中** + 字幕加大。
> 居中：v0.3.2 实机逮到 fixed inset:0 吃全视口中心、被左导航栏拉偏（雪亲王红框圈定「窗口部分居中」）；
> v0.3.3 内容核（svg+字幕）改绝对定位，中心由 JS 测量——BootAnimMount 在 dock 槽留隐藏 marker span，
> 向上爬 DOM 取「left≥24 + 宽≥400 + 高≥70% 视口」的最大高容器（会话列）钉中心，resize 跟随，
> 爬不到回退视口中心。字幕入流（margin-top 20px）+ 14→16px + 星辉 shadow 提档；svg 72vmin/700px。
> v0.3.2（2026-11-19，v4 预览眼验「可以」后集成）：质感增强包 + flare 跑位修复 + 字幕池 + 仿宋题注。
> 增强包：座线三层（3.5px 辉光垫 / userSpaceOnUse 渐变主线朝织女星渐亮 / 待机巡行星光亮弧错相慢巡）；
> 座点 = 光晕 + 核心 + 十字星芒；星徽八芒（45° 垫层星反向呼吸）；星尘 3 颗升级星芒形；星云双斑提浓。
> flare 跑位修复：星芒的位移/旋转归外层 `<g>` 属性 transform，CSS keyframes 只动 opacity/scale
> （v0.3.1 实机逮到 CSS transform 覆盖 SVG 属性 transform ⇒ 五芒叠落原点；星徽同坑 v0.3.1 已修）。
> 字幕池 7 条（locale zh/en 各七键，雪亲王「多搞几条随机显示」）：每次开机随机抽 +
> localStorage 记上次索引防连抽重复；字体仿宋 14px / 字距 .3em / 星辉 text-shadow（题注感）。
> 预览定稿链：v2 叙事 → v3 增强 → v4 字幕池，均在 测试_小助手自用/20261119-开机动画v2预览/。
> v0.3.1（2026-11-19，预览页眼验「可」后集成）：开机交接动画**天琴座叙事版** + 位置修复。
> 视觉（定稿于 测试_小助手自用/20261119-开机动画v2预览/boot-anim-preview.html）：星尘 18 错拍明灭 +
> 星云 M57 双斑慢漂 → 天琴座 5 线逐笔描出（pathLength=1；平行四边形 βγδζ + 柄 ζ→α，ε 伴星点）座点线到即亮 →
> 末笔触织女星点、星徽点亮（一次性涟漪 + 四角星呼吸 + 双环缺口弧反向慢转）→ 字幕字距收拢+呼吸；
> 叙事约 3s 进待机循环；交接 = 星徽胀大 blur 化光、座线星尘同步淡出。
> 位置修复：v0.3.0 实机帷幔贴 composer 上方——dock 槽祖先 backdrop-filter/transform 按 CSS 规范把 fixed
> 后代包含块囚进 composer 盒；v0.3.1 组件 return null、帷幔改 vanilla DOM 直挂 document.body（卸载移除），
> 槽只借 inject(sessionId) 拿事件窗绑定。触发逻辑：起点 = append 且 `source.kind==='vega-boot'`；
> 终点（v0.3.5 修正）= 首个含可见文本的 assistant/live-chunk 流式帧（报告首字落窗即交接）；持久正文帧 /
> turn/end 保底；settle-assistant 仅作门控触发时机（须快照中真见 boot 之后的终点帧才淡出，工具调用步的
> settle 不算）；中途开窗扫尾防闪；
> 无 vega-boot 消息的会话永不挂载。
> v0.3.4（2026-11-19）：终点判据修复——实机开机轮先读待判卡再出报告，工具调用帧（content 仅
> reasoning+tool-call）比正文帧早 37s 落窗，旧判据「assistant 首帧」把工具帧当交接点、动画在报告前退场；
> 前四次实机报告前恰无工具调用故未暴露（判据不区分假设的实例）。判据函数独立为 animIsEndEvent/
> animHasVisibleText（client.js 带 @anim-end-predicates 锚点），沙盒回放真实事件形状验证。
> v0.3.0（2026-11-19）：首版开机交接动画（星徽+单环+字幕三件套，已被 v0.3.1 替换）。
> v0.2.0（2026-11-18 同日）：UI 重做——弹层改自绘 overlay 面板（宽 1040px，Escape/背景点击关闭）；
> 三层布局：头部 → KPI 摘要行（体检/回忆增量/整合间隔/观察期最近到期/卡片数五卡）→ 双栏明细卡；
> 排版按 4/8px 网格、面板标题小写间距 11px/600、数字 tabular-nums、id/时间戳等宽、徽章 pill 化、
> 语义色只用于状态。借鉴：NHSBSA KPI 卡置顶、ones.cn 摘要-明细分层、lablantern 网格与 pill、
> Linear 重研排版层级、porulle 语义色纪律。v0.1.0 = 首版功能落地。

薇珈记忆系统的**只读**状态面板。2026-11-18 雪亲王拍板立项（插件化三候选 console > recall > restore 之首），健康模块按「每个会话/卡片的状态查看器」思路做详版，并加会话内 composer dock 快捷按钮。

## 入口

1. **设置页 →「薇珈控制台」**（`settings.section` 槽位，正式入口，含导航星标图标）
2. **会话输入框旁星标按钮**（`conversation.composer.dock` 槽位）→ 弹层面板（`shell.overlay` + Modal，与设置页共用 ConsolePanel）

## 面板内容（数据板块 = console_data.py 的 11 个 section）

| 板块 | 内容 |
|---|---|
| 今日底色 | 今晨开机抽中的回忆 + 感情标签（从 access_log.json 反查，**不调 recall_pick**——它有访问日志 +1 副作用）|
| 注意力 | 🔵/⏸️ 议题（指针到卡片）+ 待办 |
| 代谢仪表 | 整合间隔进度条（距 30 天硬卡点）、回忆增量 x/10 进度条 |
| 观察期条款 | 补充条款各条目剩余天数（观察中/即将到期/已满期三色）|
| 健康体检 | 13 项逐项 ✅/❌ 可展开（文件/规则/实测）+ 🟡 待判提示 |
| 卡片/会话状态 | 逐卡六态查看器：state 徽标 + 判活结论（alive/dead/unknown）+ 卡龄 + 体积 + 议题模块状态（▶️/⏸️/✅）+ 提炼状态 |
| 文件体积余量 | SOUL/USER/BOUNDARY/ENV/FACT 实测 vs 阈值 + 余量条（≥80% 变黄，≥100% 变红）|
| SESSIONS 段落密度 | 逐日段落 行数/字符/最长行 vs 三维阈值 |
| 部署核验 | vega-boot/cardwatch 版本现身 + boot.md 就位 |

## 架构（三层解耦）

```
client.js（槽位薄壳，只管渲染）
  ↓ fetch GET /__vega/console-data（同源校验）
index.js host 路由
  ↓ execFile spawn（30s 超时）
memory/元层/scripts/console_data.py（数据聚合器，独立可跑）
  ↓ import 当库
memory_linter.py（13 项检查/六态判卡/判活四段链） + boot.py（自我现身函数）
```

**判据零复制**：六态分类、判活、体检全部调 linter/boot 函数本体；console_data 只做逐卡粒度重放与展示串的容忍解析（解析失败置 null 只展示原串，绝不重算判据）。

## 纪律

- **纯只读**：无 POST 面、无写文件、不注册 agent 工具（不进工具列表 ⇒ 安装不触发全会话缓存前缀重写）
- **降级不装死**：板块级 try/except → `{"error": ...}` 上屏；spawn 失败 → 5xx + 面板显示原因；整体永远输出合法 JSON、exit 0
- Python 固定路径 `C:/Users/.../Python311/python.exe`（与 vega-boot 同款）；stdout UTF-8 由 boot.py 模块级包装提供，console_data 不自包（双包会 GC 关 buffer，冒烟当场逮过）

## 测试

沙盒：`测试_小助手自用/20261118-vega-console沙盒/test_console_data.py`（9 组：六态分类 / 注意力干扰对照 / 议题状态 / 观察期段外干扰 / 缺文件假阴性 / 容忍解析降级+正常 / tint 假阴性+命中 / 真实环境全量）。9/9 全绿（2026-11-18）。

## 升级/回滚

- 升级：先 `remove_bundle` 再 `install_bundle`（junction 链接下直接 install 不重载代码）
- 回滚：remove_bundle 即净（无状态、无写入）
- 已知边界：设置页槽位（settings.section）接法抄自 dsh-trust-check v0.2.6 运行时实证；dock 按钮若该槽位在未来版本消失，降级只影响快捷入口，设置页入口不受影响
- 动画已知边界：会话未被 GUI 打开则无动画（可接受，11-18 定调时认可）；事件窗形状漂移时兜底扫描 try/catch 放弃、只靠活订阅；客户端插件不热载 ⇒ 改动须重启 DSH 生效
