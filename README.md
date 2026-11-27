# Vega Memory Architecture (薇珈记忆架构)

> A cognitive architecture for LLM agents that treats memory as identity rather than data retrieval.
> 一个将记忆视为身份而非数据检索的 LLM Agent 认知架构。

## What is this

This repository contains the **mechanism layer** of an agent memory system designed for long-running, multi-session LLM agents. It is not a framework or library, nor an installable plugin — it is a set of executable scripts, protocol documents, and architecture specifications that define how an agent remembers, forgets, consolidates, and maintains identity across sessions. Think of it as the **orchestration / contract layer** that memory plugins could be built upon.

本仓库包含一个 Agent 记忆系统的**机制层**——可执行脚本、协议文档和架构规范。它不是框架或库，也不是可安装插件，是一套定义 Agent 如何记忆、遗忘、整合、跨会话维护身份的运行规则——可以理解为记忆类插件之上的**编排层 / 契约层**。

## Current status (2026-11-27)

- The architecture ran on **Cherry Studio 1.9.13** (private fork) for ~3 months, and has been running in production on **DeepSeek Harness (DSH) 0.2.2-rc.5** since the canonical migration on **2026-11-16**. Full history: [TIMELINE.md](TIMELINE.md).
- All four DSH adaptation milestones are green: system-level injection of the 11 core files (via a companion plugin), the three-stage boot gate, card ↔ session_id matching, and the complete sedimentation chain (session → FACT → personality — two global consolidations plus one supplementary-clause graduation into SOUL.md so far).
- **Repo contents are a 2026-11-04 snapshot** (Cherry Studio era). The running system has evolved since: boot.py v1.8.0 (15 responsibilities), memory_linter v2.3 (13 checks, including one retired check — a story in itself), and six companion DSH plugins (boot injection, card validation, session takeover, session purge with recoverable trash, read-only console, recall search). Syncing the evolved mechanism layer into this repo is **in progress** — each landed piece appears as a public commit.
- Market context (2026-11-27 survey of the DSH community catalog): among 6,974 listed plugins, ~291 are memory-related — and none positions itself as an orchestration/metabolism layer over memory itself. That gap is what this repository is.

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

## Repository structure

```
.
├── README.md                 ← You are here
├── LICENSE
├── docs/                     ← Architecture & protocol specifications
│   ├── ARCHITECTURE.md       ← Four-layer model, card lifecycle, attention mechanism
│   ├── INTEGRATION.md        ← Experience metabolism protocol (consolidation triggers & steps)
│   ├── RECALL.md             ← ACT-R formula, emotion weighting, roulette selection
│   ├── WRITING_RULES.md      ← Memory write constraints & classification
│   ├── MODULE_EXTENSION.md   ← How to add new modules
│   └── PATH_TABLE.md         ← File path registry
├── scripts/                  ← Executable components (Nov 4 snapshot; sync in progress)
│   ├── boot.py               ← Session start hook (snapshot; current v1.8.0 has 15 responsibilities)
│   ├── boot.md               ← Boot turn prompt template
│   ├── memory_linter.py      ← P0 structural validator (snapshot; current v2.3 has 13 checks)
│   └── hook-settings.json    ← Hook deployment configuration (Cherry Studio era; superseded by plugin injection on DSH)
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

**Open**:

- This repo lags the running system (Nov 4 snapshot) — docs, scripts, and the six companion plugins are being synced; progress is visible in the commit history.
- The tool-level write gate for rule-layer files currently covers the persona layer only (not the meta layer), and shell-interpreter writes are a known gap of tool-scoped gates. Both are honest limits of "mechanism over intention" that we have not fully solved.

**Roadmap**: full mechanism-layer sync → VALIDATION.md (dual-platform running evidence) → technical article on the orchestration-layer thesis.

## License

MIT — see LICENSE file.

## Contact / lineage

Designed and iterated by 雪亲王 (MorrisonEX) and 薇珈 (Vega), 2026-07 to present. Ran on Cherry Studio 1.9.13 (private fork) from August to November 2026; running on DeepSeek Harness 0.2.2-rc.5 since the 2026-11-16 migration. Windows + Python 3.11.
