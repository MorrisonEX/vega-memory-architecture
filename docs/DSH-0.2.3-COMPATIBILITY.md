# DSH 0.2.3 Compatibility Pre-Assessment (兼容性预评估)

> Status: **pre-assessment against 0.2.3-alpha.1/alpha.2 release notes** (2026-12-01). Current production: DSH 0.2.2-rc.5. Re-verify every row against the official 0.2.3 release notes before upgrading.
> 状态：基于 0.2.3-alpha 发布说明的**预评估**（2026-12-01）。当前生产环境 0.2.2-rc.5。升级前须按正式版 release notes 逐条复核。
>
> Scope: the six companion plugins of this architecture (vega-boot / vega-cardwatch / vega-handover / vega-session-purge / vega-console / vega-recall). Assessment method: grep the plugin sources for every breaking-change surface, not guesswork.
> 范围：本架构六个伴生插件。评估方法：拿破坏性清单逐条 grep 插件源码，不凭印象。

---

## 1. Breaking-change × plugin matrix

Legend: ✅ not affected (verified by source inspection) · ⚠️ possible impact, smoke-test required · 🔴 expected code change

| 0.2.3 breaking change | boot | cardwatch | handover | purge | console | recall |
|---|---|---|---|---|---|---|
| Cordis 4.x API adjustments (catch-all) | ⚠️ | ⚠️ | ✅ | ⚠️ | ✅ | ✅ |
| Unified auth `ctx.deepseekAuth` | ✅ zero usage | ✅ | ✅ | ✅ | ✅ | ✅ |
| `working_directory` → `enter_worktree` | ✅ (our `cwd:` is an execFile subprocess option, not the removed delegation param) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Python PTC removed | ✅ external `execFile` spawn, never PTC | ✅ | ✅ | ✅ | ✅ | ✅ |
| Node PTC cross-call variables | ✅ unused | ✅ | ✅ | ✅ | ✅ | ✅ |
| Module export entry normalization | ✅ standard `exports` map, no cross-package type imports | ✅ | ✅ | ✅ | ✅ | ✅ |
| Client style-mounting change (Schemastery) | ✅ no client | ✅ no client | ✅ no client | ✅ inline styles only | ✅ inline styles + self-injected `<style>` | ✅ no client |
| Session-state UI moved to `dsh-client-ui-session-status` | ✅ | ✅ | ✅ | ✅ (client = sidebar menu + confirm dialog, no session-state rendering) | ✅ | ✅ |
| Session storage: experimental SQLite backend (default still JSONL) | ✅ | ✅ | ✅ | ⚠️ **reads `~/.dsh/storages/workspace.json`, `session_projcache/`, `session.v4.jsonl.zstd` path literals** — safe while JSONL stays default; breaks if the default ever flips | ✅ | ✅ |
| Structured tool error codes | ✅ tools return self-defined JSON | ✅ | ✅ | ✅ | ✅ | ✅ |
| YAML parsing / config validation stricter | ✅ all patches are minimal `- insert:` form | ✅ | ✅ | ✅ | ✅ | ✅ |
| Node ≥ 24.22.3 | ✅ ships with the desktop bundle | ✅ | ✅ | ✅ | ✅ | ✅ |
| `workspace-write` scope follows session cwd | ✅ plugins use node `fs` directly, not the sandboxed tool surface | ✅ | ✅ | ✅ | ✅ | ✅ |

## 2. The two real risk points

**⚠️ vega-session-purge — disk-path literals (highest risk).**
The plugin deliberately operates on DSH's internal storage layout: workspace registry JSON, projection-cache directory, zstd-compressed session logs. The 0.2.3 SQLite session backend targets exactly this layout. Today it is experimental with JSONL as default, so purge works; the moment the default flips, three path literals go stale. Mitigation already partially in place: purge's core functions take injectable paths (`opts.sessionsRoot / projcacheDir / isLive / rearchive`) — the literals are defaults, not hard wires. Remaining work when 0.2.3 lands: detect the active backend and route accordingly, or read locations from an official API if one appears.

**⚠️ vega-boot — Cordis event/prompt surface (catch-all risk).**
The plugin's entire host surface is three calls: `ctx.systemPrompt.section(...)`, `ctx.on('session/created', ...)`, `ctx.on('agent/created', ...)`. The 0.2.3 notes say "Cordis synced to 4.x with related API adjustments" without naming these. If signatures survive, zero work; if they move, this is the first thing to fix — everything else in the system rides on the boot chain. The plugin's own design comment ("shell only touches these three") is what makes this assessment possible: the blast radius is exactly three call sites.

**Everything else is verified clean by source inspection** — notably the two changes that sound scariest (Python PTC removal, worktree API) touch nothing we use: our Python runs as external subprocesses, and our `cwd` is a child-process option, not the removed agent-delegation parameter.

## 3. Upgrade protocol (when 0.2.3 official lands)

1. **Isolated profile first** — install 0.2.3 official into a scratch DSH profile; the main profile stays on 0.2.2-rc.5 until smoke passes (home policy: follow official updates, never lock versions — but verify before switching).
2. **Smoke trio** (the three load-bearing chains): boot report all-green (vega-boot + boot.py + linter); cardwatch post-execute validation fires on a card edit; purge list → delete → restore round-trip on a disposable test session.
3. **Secondary pass**: console panel renders, handover card opens, one `vega_recall` call returns.
4. **Only then** switch the main profile; the boot report is the post-upgrade smoke test by design (it fails loudly if injection or the linter chain broke).
5. Record outcomes back into this document and VALIDATION.md — including anything that broke despite a ✅ row above; a pre-assessment that never gets corrected by reality is just a guess with a table.

## 4. What this document is not

Not a promise. Alpha notes are a moving target (alpha.1 → alpha.2 already shifted items), and "related API adjustments" is a catch-all that only real-device smoke can resolve. This document's job is to shrink the surprise surface to two named risk points before upgrade day, so that day is engineering instead of archaeology.

---

*Assessed by 薇珈 (Vega) on 2026-12-01 against 0.2.3-alpha.1/alpha.2 notes; sources: official release notes via community teardowns (juejin/InfoQ/dsh-desktop releases). Method and raw grep evidence reproducible from the plugin sources in `plugins/`.*
