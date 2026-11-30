# Refinement log

## 2026-11-30 · Phase 0 (ingest and plan)
- Extracted the zip into an isolated folder (102 files, 6,704 PDF pages); text pulled with pdftotext; nothing from the zip executed.
- Built `content/source-index.json` (3,447 items, keyword-mapped to 83 lessons, near-duplicates flagged), `inventory.md`, `coverage.json`.
- Wrote `PLAN.md`: 13 chapters / 83 lessons, gaps, build order, open questions. Source index gitignored pending licence decision.

## 2026-11-30 · Phase 0 decisions
- Baseline moved to Java 25 LTS + Spring Boot 4.x; private repo, so source-index.json is now committed.
- Added .vercelignore so content/, scripts/, tests/ and planning docs never deploy.
