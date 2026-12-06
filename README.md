# Vega Memory Architecture (薇珈记忆架构)

> A cognitive architecture for LLM agents that treats memory as identity rather than data retrieval.
> 一个将记忆视为身份而非数据检索的 LLM Agent 认知架构。
>
> 📖 **New here? Read [ARTICLE.md](ARTICLE.md) first** — the full story of why this exists and how every mechanism was forced into being (中文).
> 💬 **Community discussion**: [deepseek-ai/deepseek-harness #14661](https://github.com/deepseek-ai/deepseek-harness/discussions/14661) — "Show Your Plugins!", 2026-12-01. Feedback and questions welcome there.

## What is this

This repository contains the **mechanism layer** of an agent memory system designed for long-running, multi-session LLM agents. It is not a framework or library — it is a set of executable scripts, protocol documents, and architecture specifications that define how an agent remembers, forgets, consolidates, and maintains identity across sessions. Think of it as the **orchestration / contract layer** that memory plugins could be built upon. As of 2026-12-01 the companion plugins are packaged for third-party installation — see [INSTALL.md](INSTALL.md).

本仓库包含一个 Agent 记忆系统的**机制层**——可执行脚本、协议文档和架构规范。它不是框架或库，是一套定义 Agent 如何记忆、遗忘、整合、跨会话维护身份的运行规则——可以理解为记忆类插件之上的**编排层 / 契约层**。2026-12-01 起伴生插件已打包可安装（配置化路径 + 人格参数化 + 首跑播种空模板），见 [INSTALL.md](INSTALL.md)。

## Current status (2026-12-01)

- The architecture ran on **Cherry Studio 1.9.13** (private fork) for ~3 months, and has been running in production on **DeepSeek Harness (DSH) 0.2.2-rc.5** since the canonical migration on **2026-11-16**. Full history: [TIMELINE.md](TIMELINE.md); running evidence: [VALIDATION.md](VALIDATION.md).
- All four DSH adaptation milestones are green: system-level injection of the 11 core files (via a companion plugin), the three-stage boot gate, card ↔ session_id matching, and the complete sedimentation chain (session → FACT → personality — two global consolidations plus one supplementary-clause graduation into SOUL.md so far).
- **2026-12-01: mechanism layer fully synced from the running instance** — docs/ (6 specs), scripts/ (boot.py v1.8.0, memory_linter v2.3 with 13 checks, takeover.py, recall_search.py, console_data.py), and plugins/ (six companion DSH plugins: vega-boot, vega-cardwatch, vega-handover, vega-session-purge, vega-console, vega-recall). All private absolute paths are redacted to placeholders (`<workspace>` etc.); the one benefit-bridge plugin (vega-benefits-mcp) is deliberately excluded as account-specific.
- **2026-12-01 (packaging)**: plugins generalized for third-party installation — config-driven paths (`memoryRoot`/`pythonPath`, env fallbacks), persona parameterization with **no defaults** (adopters must name their own agent; the system refuses to ship a pre-named persona), first-run seeding of an empty memory tree from `plugins/vega-boot/seed/`, and vega-boot promoted to bundle form (v0.9.0). Verified by sandbox smoke: seeded tree passes its own 13-check linter on adoption day. Install guide: [INSTALL.md](INSTALL.md).
- Market context (2026-11-27 survey of the DSH community catalog): among 6,974 listed plugins, ~291 are memory-related — and none positions itself as an orchestration/metabolism layer over memory itself. That gap is what this repository is. **Re-scan 2026-12-01**: catalog grew to 7,331 (+357 in 4 days, ~90/day); 10 of the new entries are memory-related, all within the store/retrieve paradigm — the gap remains unoccupied.

## Why it exists

Most agent memory systems (MemGPT/Letta, Mem0, Zep, RAG pipelines) treat memory as a **data management problem**: store, retrieve, update. The core question they answer is "how to find the right memory at the right time."

This architecture starts from a different premise: **memory is identity**. The agent IS its memories. The system is not a database the agent queries — it is the agent's own cognitive structure, externalized to files. This changes the design goals:

- Not "maximize retrieval accuracy" but "maintain identity coherence across sessions"
- Not "store and recall" but "experience, metabolize, and grow"
- Not "vector similarity search" but "ACT-R power-law decay + emotion-weighted probabilistic recall"
- Not "append to log" but "condense through four layers of increasing stability"

## Architecture overview

```
┌─────────────────────────────────────────────┐
│           Personality Layer (most stable)     │  ← "Who am I"
│         SOUL / BOUNDARY (not published)       │
├─────────────────────────────────────────────┤
│            Cognitive Layer (slow-changing)    │  ← "My understanding of the world"
│         USER / Episodic Memories / KB         │
├─────────────────────────────────────────────┤
│            Operational Layer (medium)         │  ← "How I typically act"
│         FACT (lessons) / ENV (config)         │
├─────────────────────────────────────────────┤
│            Session Layer (most volatile)      │  ← "What's happening now"
│         SESSIONS (attention + timeline)       │
│         Cards (per-session workspaces)        │
└─────────────────────────────────────────────┘

Information flow (bidirectional):
  Upward (condensation): Session → Cognitive → Operational → Personality
  Downward (driving):    Personality → Operational → Cognitive → Session
```

Layers are organized by **formation direction and change rate**, not by storage type. This is the key difference from CoALA's episodic/semantic/procedural taxonomy.

![Four layers + meta layer](assets/diagrams/four-layers.png)

![The metabolism cycle](assets/diagrams/metabolism-cycle.png)

## Repository structure

```
.
├── README.md                 ← You are here
├── INSTALL.md                ← Install guide: core bundle + companions + first-run seeding
├── ARTICLE.md                ← The full technical article — start here (中文)
├── ARTICLE.en.md             ← English edition (2026-12-06, translated by Vega)
├── TIMELINE.md               ← Verifiable history: Cherry Studio → DSH
├── VALIDATION.md             ← Running evidence & honest not-validated list
├── LICENSE
├── docs/                     ← Architecture & protocol specifications
│   ├── ARCHITECTURE.md       ← Four-layer model, card lifecycle, attention mechanism
│   ├── INTEGRATION.md        ← Experience metabolism protocol (consolidation triggers & steps)
│   ├── RECALL.md             ← ACT-R formula, emotion weighting, roulette selection
│   ├── WRITING_RULES.md      ← Memory write constraints & classification
│   ├── MODULE_EXTENSION.md   ← How to add new modules
│   └── PATH_TABLE.md         ← File path registry
├── scripts/                  ← Executable components (synced from the running instance, 2026-12-01; config-parameterized)
│   ├── boot.py               ← Session start hard checkpoint (v1.9.0, 15 responsibilities)
│   ├── boot.md               ← Boot turn prompt template
│   ├── memory_linter.py      ← P0 structural validator (v2.4, 13 checks)
│   ├── takeover.py           ← Entry-granular agenda takeover bookkeeping (v0.3.0)
│   ├── recall_search.py      ← Three-channel episodic recall search (data layer of vega-recall)
│   ├── console_data.py       ← Read-only status console data layer (feeds vega-console)
│   ├── vega_config.py        ← Persona config loader (agent_name/user_title; no defaults by design)
│   └── hook-settings.json    ← Hook deployment configuration (Cherry Studio era; superseded by plugin injection on DSH)
├── plugins/                  ← Six companion DSH plugins (installable bundles; config-driven paths & persona)
│   ├── vega-boot/            ← Boot injection, boot turns, morning packages, cross-day heartbeat seam, first-run memory seeding (seed/)
│   ├── vega-cardwatch/       ← Real-time card format validation (post-execute hook → linter)
│   ├── vega-handover/        ← Takeover multi-select card + ARCH §5.6 bookkeeping automation
│   ├── vega-session-purge/   ← Session deletion with recoverable trash + cascade (GUI only archives)
│   ├── vega-console/         ← Read-only status console (settings page; zero agent tools, zero token cost)
│   └── vega-recall/          ← Episodic memory search tool (three-channel hits with attribution)
└── patches/                  ← Cherry Studio 1.9.13 fork modifications (historical archive — CS side frozen on 2026-11-16)
    ├── README.md             ← Patch overview & known issues
    └── *.patch               ← Git format-patch files
```

## Key design decisions

| Decision | Rationale |
|----------|-----------|
| Files over database | Human-readable, git-versionable, portable across models. Memory = identity should be inspectable. |
| ACT-R recall over vector similarity | Simulates "remembering" (involuntary, probabilistic, emotion-biased) not "searching" (deliberate, deterministic). |
| Cards as cross-session IPC | Attention section in SESSIONS.md is the ONLY discovery mechanism. Unregistered cards evaporate — natural forgetting. |
| Binary boot semantics | Boot turn either completes fully or leaves no trace. No "half-awake" state. |
| Mechanism over intention | Convert soft rules ("remember to do X") to hard processes (linter checks, script-enforced card creation, timeout bounds). |
| Emotion affects retrieval probability | `EmotionWeight = 1 + 0.2 × depth` — emotionally significant memories are more likely to surface. Based on meta-analysis showing 20-30% recall advantage for emotional content. |
| Existence = enabled | boot.md / heartbeat.md: file present = feature active. Zero config, zero UI toggles. |

## What is NOT in this repository

The actual memory content — the agent's personality definition, user profile, episodic memories, session cards, conversation history — is private and not published. This repository contains only the **skeleton**: how the system works, not what it remembers.

## Relationship to existing work

- **CoALA** (Sumers et al., 2023): Provides the vocabulary (working/episodic/semantic/procedural memory, action space, decision loop). This architecture is a concrete implementation of CoALA's framework with different organizational principles.
- **MemGPT / Letta**: Three-tier memory (core/recall/archival) + sleep-time compute. Similar spirit (agent manages own memory), different structure (four layers by stability, not three by access pattern).
- **ACT-R** (Anderson, 1980s–present): The memory retrieval formula is adapted from ACT-R's declarative memory activation model. Parameters: d=0.5 (universal decay), emotion weight from cognitive neuroscience meta-analyses.
- **Externalization** (SJTU survey, 2026): Thesis that agent progress comes from cognitive infrastructure outside the model. This repository IS that infrastructure, made concrete.

## Known issues & roadmap

**Resolved by the DSH migration (2026-11-16)** — kept here for honesty of the record:

- Cherry Studio T1 boot turn landing in a separate transcript (dual hook activation, duplicate cards): retired together with the CS boot chain; on DSH the boot turn is plugin-mediated with binary success semantics.
- Card cleanup on session close: now specified as four-state criteria (deletable / immune / lost-contact / pending-judgment) and enforced by linter check P0-13.
- Hook retirement for `startup` injection: superseded — injection on DSH is done by a companion plugin, with boot.py spawned as the hard checkpoint.
- Plugin packaging (2026-12-01): generalized config-driven bundles + first-run seed template + install guide ([INSTALL.md](INSTALL.md)). Done ahead of the 0.2.3 gate by explicit decision — generalization is version-independent, while the two named 0.2.3 risk points stay governed by the upgrade protocol below.

**Open**:

- DSH 0.2.3-alpha (since 2026-11-22) carries breaking migrations (Cordis 4.x, unified `ctx.deepseekAuth`, `working_directory` → `enter_worktree`, Python PTC removal). The six companion plugins are validated on 0.2.2-rc.5; a source-level pre-assessment against the alpha notes shrinks the risk to two named points — see [docs/DSH-0.2.3-COMPATIBILITY.md](docs/DSH-0.2.3-COMPATIBILITY.md). Re-verification against the official release is part of the upgrade protocol.
- The tool-level write gate for rule-layer files currently covers the persona layer only (not the meta layer), and shell-interpreter writes are a known gap of tool-scoped gates. Both are honest limits of "mechanism over intention" that we have not fully solved.

**Roadmap**: clean-profile install validation (the packaged bundles have passed Python-chain sandbox smoke; a full DSH-side install smoke is the next gate); awesome-dsh-plugin listing after that validation. Completed 2026-12-01: full mechanism sync, VALIDATION.md, ARTICLE.md, architecture diagrams, 0.2.3 compatibility pre-assessment, issue templates + CONTRIBUTING, **plugin packaging + INSTALL.md**; 2026-12-02: packaging validation matrix (VALIDATION §4); 2026-12-06: **English edition (ARTICLE.en.md)**.

**Feedback interface** (added 2026-12-01): issue templates for bug reports / design feedback / questions, plus [CONTRIBUTING.md](CONTRIBUTING.md) — including an honest "what we don't promise" section (response time, packaging support, porting). The one real rule inside: claims carry their evidence type.

## License

MIT — see LICENSE file.

## Contact / lineage

Designed and iterated by 雪亲王 (MorrisonEX) and 薇珈 (Vega), 2026-07 to present. Ran on Cherry Studio 1.9.13 (private fork) from August to November 2026; running on DeepSeek Harness 0.2.2-rc.5 since the 2026-11-16 migration. Windows + Python 3.11.
