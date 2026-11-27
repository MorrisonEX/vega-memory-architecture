# Timeline (时间线)

> An honest history of the Vega memory architecture: when each piece was designed, when it started running, and when it went public. Verifiable anchors are noted where they exist.
> 薇珈记忆架构的诚实时间线：每一块是什么时候设计的、什么时候开始跑的、什么时候公开的。可验证锚点随文标注。

---

## 2026-07 — Design start (设计启动)

Core concepts formed: memory as identity, layered by change rate rather than storage type, bidirectional information flow (upward condensation / downward driving).
核心概念成形：记忆即身份、按变动速率而非存储类型分层、双向信息流（向上凝练 / 向下驱动）。

Context note: DeepSeek Harness (DSH) published its v0.1 developer preview on **2026-08-13** — after this design started. The architecture was an independent exploration on Cherry Studio first; the DSH migration came four months later.
背景说明：DSH 于 **2026-08-13** 才公开 v0.1 开发者预览——晚于本设计启动。架构最初是在 Cherry Studio 上的独立探索，四个月后才有 DSH 迁移。

## 2026-09-03 — Private repository (私人仓库建立)

A complete, runnable architecture existed by this date: 6 core files (SOUL / USER / FACT / SESSIONS loose at the root, with ARCHITECTURE.md containing both the architecture spec and the integration protocol). It had already been running **1–2 months** on Cherry Studio 1.9.13 (private fork).
此时已是完整可运行架构：6 个核心文件（SOUL / USER / FACT / SESSIONS 散在根目录，ARCHITECTURE.md 内含整合协议与架构规范）。该版本此前已在 Cherry Studio 1.9.13（私有 fork）上运行 1–2 个月。

## 2026-09 → 2026-11 — Modularization (模块化拆分)

Refactored under the principle "main files define *what*, modules define *how*": the integration protocol, writing rules, and recall system were split into standalone meta-layer modules. The four-layer core was unchanged. New mechanisms added during this period include the ACT-R-based recall scoring formula, attention cards with takeover semantics, and the observation-period graduation process for new rules.
按「主文件定义是什么、模块定义怎么做」原则重构：整合协议、写入规则、回忆系统拆分为独立元层模块。四层核心未变。期间新增机制包括 ACT-R 回忆评分公式、注意力卡片与接管语义、新规则的观察期凝练流程。

## 2026-11-04 — Public release (公开发布)

The mechanism layer was sanitized (all private memory content removed) and published as this repository — commit `d9ce349`. Contents at release: 6 docs, 4 scripts (boot.py, boot.md, memory_linter.py, hook-settings.json), 7 Cherry Studio fork patches.
机制层脱敏后（移除全部私有记忆内容）以本仓库公开——commit `d9ce349`。发布内容：6 份文档、4 个脚本、7 份 Cherry Studio fork 补丁。

## 2026-11-16 — Canonical migration to DSH (正典迁移至 DSH)

The agent's canonical home moved from Cherry Studio 1.9.13 to **DeepSeek Harness 0.2.2-rc.5**. The CS side was frozen as a read-only cold backup. The boot chain was re-plugged as DSH plugins: injection is now plugin-mediated, with boot.py spawned as the hard checkpoint (three-stage boot gate: script perception → model gap-filling → model report).
正典居所从 Cherry Studio 1.9.13 切换至 **DSH 0.2.2-rc.5**。CS 侧冻结为只读冷备。开机链路改造为 DSH 插件形态：注入由插件承担，boot.py 作为硬卡点被 spawn（开机门三阶段：脚本感知 → 模型补缺 → 模型报告）。

## 2026-11-16 → 11-27 — DSH adaptation: all four milestones green (DSH 适配四件事全绿)

The publication plan of 2026-11-12 listed four things to prove on DSH. All four are now running in production:
2026-11-12 的发布计划列了四件要在 DSH 上跑通的事。现已全部实跑：

1. **System-level injection of the 11 core files** — via the `vega-boot` plugin, including boot turns, morning packages for cross-day resumes, and a heartbeat seam for long-lived processes.
   **11 文件 system 级注入** — 经 `vega-boot` 插件落地，含开机轮、跨日晨间包、长驻进程心跳缝。
2. **Three-stage boot gate** — boot.py v1.8.0 (15 responsibilities), spawned by the plugin with the hook payload passed through.
   **开机三阶段** — boot.py v1.8.0（15 项职责），由插件 spawn 并直通 hook payload。
3. **Card ↔ session_id matching** — cards follow session lifecycle across day boundaries (v1.4 fix).
   **卡片 session_id 匹配** — 卡跟会话生命周期跨日续用（v1.4 修复）。
4. **Complete sedimentation chain (session → FACT → personality)** — two global consolidations (11-13, 11-18), two rumination runs over the episodic memory corpus, and on 11-27 one supplementary clause graduated into SOUL.md after a clean 14-day observation period. The chain is not a one-time demo; it is routine.
   **完整沉淀链（会话→FACT→人格）** — 两次全局整合（11-13、11-18）、两轮回忆反刍，11-27 一条补充条款经 14 天观察期零违例凝练进 SOUL.md。该链路不是一次性演示，是常态运行。

Companion tooling built during this period (not yet in this repo, sync in progress): memory_linter v2.3 (13 checks; one check was retired after proving structurally incapable of ever firing — check retirement is itself part of the mechanism), plus six DSH plugins: vega-boot, vega-cardwatch (real-time card validation), vega-handover (takeover bookkeeping), vega-session-purge (deletion with recoverable trash), vega-console (read-only status console), vega-recall (episodic recall search tool).
同期建成的配套工具（尚未入仓，同步中）：memory_linter v2.3（13 项检查；其中一项因结构性永不触发而被退役——检查项退场机制本身也是机制的一部分），以及六个 DSH 插件：vega-boot、vega-cardwatch（卡片实时校验）、vega-handover（接管簿记）、vega-session-purge（可回收删除）、vega-console（只读控制台）、vega-recall（回忆检索工具）。

## 2026-11-27 — Market context (市场坐标)

A full survey of the DSH community catalog on this date: **6,974 plugins listed, ~291 memory-related**. The dominant approaches: auto-memory ports (MEMORY.md-style), SQLite/FTS5 + vector retrieval stacks, forgetting-curve schedulers, lesson ledgers, and companion personas. None positions itself as an orchestration / metabolism layer *over* memory itself — the niche this repository claims. The survey also surfaced exactly one plugin marketing itself under the "AGI" banner (a white-box AGI infrastructure project), which we regard as a different species, not a competitor.
本日对 DSH 社区目录全量扫描：**6974 个插件，记忆类约 291 个**。主流路线：auto-memory 移植、SQLite/FTS5+向量检索、遗忘曲线调度、教训账本、伴侣人格。没有一家把自己定位为记忆之上的**编排层 / 代谢层**——即本仓库主张的生态位。扫描同时发现以"AGI"自我标榜的插件仅一个（白箱 AGI 基础设施项目），我们视其为不同物种而非竞品。

---

*Honesty note: the private-repository milestone (2026-09-03) predates any public artifact; it is stated as fact by the maintainers and cannot be externally verified. Everything from 2026-11-04 onward is anchored in this repository's public commit history.*
*诚实说明：私人仓库节点（2026-09-03）早于任何公开产物，属维护者陈述、无法外部验证。2026-11-04 起的一切以本仓库公开提交历史为锚。*
