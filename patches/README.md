# Cherry Studio 1.9.13 Fork Patches

Private fork modifications to Cherry Studio v1.9.13 for agent session lifecycle control.

## Baseline

- Cherry Studio v1.9.13 (tag `v1.9.13` on GitHub)
- Source tree: `cherry-studio-src/` (not included here — apply patches to a fresh clone)

## Patch series (7 commits)

| # | Commit | Type | Summary |
|---|--------|------|---------|
| 1 | `56732f1` | chore | Materialize AGENTS.md (Windows tar symlink artifact fix) |
| 2 | `bc75ea6` | fix(renderer) | Execution detail fold-group no longer swallows intermediate MAIN_TEXT |
| 3 | `daf3295` | feat(main) | **T1 BootService** — headless boot turn on session creation |
| 4 | `bd69380` | chore(build) | `SKIP_RTK_DOWNLOAD` env flag for offline/private builds |
| 5 | `671b4af` | fix(agents) | Anchor boot turn `created_at` to fire time (not completion time) |
| 6 | `5fcb493` | fix(renderer) | UNKNOWN placeholder blocks don't break execution groups |
| 7 | `4519cab` | fix(renderer) | Defer headless reload while topic is still streaming |

## Applying

```bash
git clone https://github.com/CherryHQ/cherry-studio.git
cd cherry-studio
git checkout v1.9.13
git am ../patches/0001-*.patch ../patches/0002-*.patch ... ../patches/0007-*.patch
```

Or all at once:
```bash
git am ../patches/*.patch
```

## Known issues

- **Dual transcript problem**: T1 boot turn and user's first message currently land in separate Claude Code transcripts, causing the SessionStart hook to fire twice (duplicate card + duplicate 11-file injection). Fix: ensure both share one transcript.
- **Hook retirement pending**: Once transcript merge is done, boot.py's `startup` full-injection role narrows to "invoked once by T1's transcript" only.
- **Card cleanup on close**: Designed (skeleton detection + delete) but not yet implemented as a main-process close handler.

## Key new file: BootService.ts

```
src/main/services/agents/services/BootService.ts
```

Reads `memory/元层/scripts/boot.md` from session workspace → sends as headless turn via `createSessionMessage` → binary semantics (all-or-nothing persist) → fire-and-forget on `createSession`. 10-minute timeout. Existence of boot.md = feature enabled.

## Renderer fixes

All three renderer patches target `src/renderer/src/pages/home/Messages/Blocks/index.tsx` and `src/renderer/src/hooks/agents/useSessionChanged.ts`. They fix:
1. Fold-group range logic (closed-interval → consecutive-run grouping)
2. UNKNOWN block handling (skip, don't break runs)
3. Race between boot turn completion and in-flight user message (defer reload)
