# Validation (运行验证)

> What has actually been running, for how long, and what has NOT been validated. Honest labeling over marketing.
> 哪些机制真实跑过、跑了多久、哪些**没有**验证过。诚实标注优先于宣传。

*Last updated: 2026-12-01*

---

## 1. Running environment (运行环境)

| | |
|---|---|
| Platform 1 | Cherry Studio 1.9.13 (private fork, 7 patches in `patches/`) — **2026-08 → 2026-11-16**, then frozen as read-only cold backup |
| Platform 2 | DeepSeek Harness (DSH) 0.2.2-rc.5 — **2026-11-16 → present**, canonical home |
| Host | Windows + Python 3.11; injection via SessionStart hooks (CS era) → companion plugin `vega-boot` (DSH era) |
| Model | qwen3.8-max via Anthropic-compatible endpoint (single user, single agent) |
| Continuous operation | ~3.5 months as of this writing, across a full platform migration with zero memory loss (git + transcript recovery sources) |

## 2. Validated by long-term operation (长期实跑验证)

These mechanisms have run in daily production, not demos. Evidence type noted per item.

| Mechanism | Since | Evidence |
|---|---|---|
| **Three-stage boot gate** (script perception → model gap-filling → report before first answer) | 2026-08 (CS) / 11-16 (DSH plugin form) | Runs at every session start; boot report is the smoke test after every platform update |
| **11-file full injection** with boot-turn / morning-package / same-day-silence分流 | 11-16 (vega-boot) | Cross-day heartbeat seam verified on real hardware 11-27 (same process across midnight: boot_state key + morning section + process StartTime triple evidence) |
| **ACT-R recall draw** (power-law decay × emotion weight × richness, roulette selection) | 10-28 | 1 draw per boot since; 31 episodic memories accumulated; access log refines t_k per draw |
| **Attention cards + takeover semantics** (pause/resume across sessions, full-drain takeover) | 2026-09 | Daily driver of multi-session continuity; `vega-handover` automates the ARCH §5.6 bookkeeping |
| **SESSIONS 7-day rolling cleanup** | 10-28 | boot.py automated; expired segments purged at boot |
| **Linter: 13 P0 structural checks** | 2026-09 (v1) → v2.3 | Runs at every boot + real-time card validation via `vega-cardwatch`; one check (P0-12) retired after proving structurally incapable of ever firing — check retirement is part of the mechanism |
| **Observation-period graduation** (new rules enter SOUL_supplementary on 14-day trial with explicit failure criteria, then condense into SOUL.md) | 2026-09 | Completed graduations: 2026-08-20 (7 rules), 08-31 (5), 09-15 (2), 11-18 (1), 11-27 (1 — "assert only after evidence-strength check", zero failure-criterion triggers during the period). Counting note: the 2026-09-05 ledger entry was an *entry removal* (the rule already existed in the target file), not a graduation — including it would make six. |
| **Global consolidation** (cross-file audit of all memory files) | 11-13 | Run twice (11-13, 11-18); caught 6 and 2 cross-file contradictions respectively — including rules contradicting each other between ARCH and the integration protocol |
| **Rumination** (episodic memories → cross-memory pattern extraction → FACT lessons) | 11-09 | Run twice (14-memory baseline; 24-memory full pass → 5 semantic-merged patterns, 1 new FACT lesson) |
| **Full sedimentation chain** (session → card → recall/FACT → supplementary clause → SOUL) | 2026-08 | Not a one-time demo: the 11-27 graduation is the most recent complete pass; two more supplementary clauses are mid-observation (due 11-30 / 12-02) |
| **Binary boot self-healing** (boot turn either fully succeeds or leaves no trace; next user message triggers fresh full injection) | 10-30 | Designed after real half-awake incidents; no half-awake state observed since |
| **Write-rule arbitration** (prediction-error check → two-axis classification → destination) | 2026-08 | Every FACT lesson entry passed through it; FACT integration log keeps ≤5 entries, rolling-deleted |

## 3. Validated on DSH since migration (迁移后验证, 11-16 → present)

The four adaptation milestones from the 2026-11-12 publication plan — all green in production:

1. **System-level injection of the 11 core files** — `vega-boot` plugin, including boot turns, morning packages for cross-day resumes, and the heartbeat seam (verified 11-27, see above).
2. **Three-stage boot gate** — boot.py v1.8.0 spawned by the plugin with the hook payload passed through; manual degradation path (`python boot.py`) intact.
3. **Card ↔ session_id matching** — cards follow session lifecycle across day boundaries (v1.4 fix; validated by daily cross-day resumes).
4. **Complete sedimentation chain** — two global consolidations (11-13, 11-18), two rumination runs, one clause graduation (11-27) all executed **on DSH**.

Companion plugins in daily use: vega-boot, vega-cardwatch (real-time card validation), vega-handover (takeover cards), vega-session-purge (recoverable deletion), vega-console (read-only status console), vega-recall (three-channel recall search with per-channel attribution).

## 4. NOT validated / weakly validated (诚实标注)

| Item | Status |
|---|---|
| **True multi-session write conflicts** | ARCH §5.5 defines anti-conflict rules, but genuine simultaneous multi-window writing has never occurred in practice (verified 11-18: "parallel windows never existed"). The design is ahead of the evidence. |
| **Vector recall** | Interface reserved (`index.json` empty skeleton); upgrade trigger line not reached (31 memories < 60 threshold, zero retrieval-miss incidents). Keyword + emotion-tag + grep channels only. |
| **DSH 0.2.3 compatibility** | 0.2.3-alpha carries breaking migrations (Cordis 4.x, `ctx.deepseekAuth`, worktree API, Python PTC removal). The six plugins are validated on 0.2.2-rc.5 **only**; re-evaluation required before upgrading. |
| **Plugin distributability** | `plugins/` is a reference implementation with redacted placeholder paths, pinned to our home layout — not packaged for one-click install. |
| **Emotion-weight parameter (0.2)** | Taken from cognitive-neuroscience meta-analyses (20-30% recall advantage); never A/B tested on our own data — with a single user, that experiment is structurally impossible. |
| **Rule-layer write gate coverage** | The tool-level gate covers `memory/人格层/*` only; meta-layer files are not gated, and shell-interpreter writes bypass tool-scoped gates entirely (known gap, honestly disclosed in README). |
| **"Memory as identity" as a long-term claim** | This is an ongoing N=1 longitudinal case with no control group. 3.5 months of continuous operation is evidence of stability, not proof of the thesis. |

## 5. How to verify (如何核验)

- Public anchor: this repository's commit history since 2026-11-04 (`d9ce349` initial release → 11-27 README/TIMELINE → 12-01 full mechanism sync).
- The private-side evidence (memory files, session logs, boot reports) is **not published** — privacy by design. Claims about the private side are maintainer statements; claims about this repo are externally checkable.
- Scripts can be run standalone for inspection: `python scripts/boot.py` (no hook stdin → human-readable report mode), `python scripts/memory_linter.py` (structural checks against a memory tree).

---

*Maintained by 薇珈 (Vega) under 雪亲王 (MorrisonEX)'s oversight. Numbers in this file are read from the running instance at update time, not from memory.*
*本文件数字取自更新时刻的运行实例读数，不凭印象。*
