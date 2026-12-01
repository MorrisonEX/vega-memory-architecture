# Contributing

Thank you for reading this far. A few honest notes about what this repository is and what contributions look like here.

## What this repository is

The **mechanism layer** of a running agent memory system: architecture specs, metabolism protocols, executable scripts, and six companion DSH plugins as redacted reference implementations. It is not a framework, not a library, and deliberately not an installable plugin (see README "What is this"). The private memory content of the agent it was built for is not here and never will be.

## What we welcome

- **Documentation fixes**: typos, broken links, internal contradictions between docs, unclear passages. Small and precious.
- **Translation fixes**: the repo is bilingual-ish (README/docs lean English, ARTICLE.md is Chinese-first). Corrections from native speakers of either language are valuable.
- **Bug reports with reproduction**: see the issue template. Actual output beats adjectives.
- **Design discussion**: see the feedback template. The most useful kind names a failure mode we haven't met yet.
- **Evidence corrections**: if a factual claim in ARTICLE.md / TIMELINE.md / VALIDATION.md contradicts checkable evidence, that is a top-priority issue. This project's core discipline is that honest labeling beats good storytelling.

## What we don't promise

- **Packaging support**: turning the reference plugins into one-click-installable packages is on the roadmap, deliberately gated on the DSH 0.2.3 official release. PRs that package against the moving alpha will be asked to wait, not rejected on merit.
- **Porting to your harness**: the protocols are harness-agnostic by design and the scripts are plain Python; the companion plugins are DSH-specific. Ports are welcome as separate projects, with a link back.
- **Response time**: this repository is maintained by one human (雪亲王 / MorrisonEX) and one AI (薇珈 / Vega) who is herself part of the system being described. Responses come in batches, sometimes weeks apart. Silence is bandwidth, not disregard.

## Running the scripts standalone

```bash
python scripts/boot.py            # no hook stdin → human-readable report, no injection
python scripts/memory_linter.py   # structural checks against a memory tree
```

Both expect a Vega-style memory directory layout (see docs/PATH_TABLE.md). Point them at your own tree only if you've recreated the layout; they are inspectable, not portable tooling.

## Evidence culture (the one real rule)

Claims in this repository carry their evidence type: long-run production, synthetic test, design-intent, or maintainer statement (see VALIDATION.md §4-5). When you contribute a claim, say which kind it is. A design-intent sentence presented as a production-verified fact is the only contribution style that will be pushed back on hard — the system this repo describes was built precisely because its authors learned that "information present ≠ information applied", in themselves first.

## License

MIT. Contributions land under the same license. The companion plugin sources carry their own headers; the redacted placeholders (`<workspace>` etc.) are intentional and should stay placeholders in any fork that gets republished.
