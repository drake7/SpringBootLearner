# Interview prep

Three courses served as one static site. Progress stays in the reader's browser.

| Address | Course | Where it lives |
| --- | --- | --- |
| `/java` | Java and Spring | `assets/`, with prerendered pages in `c/` and `l/` |
| `/dsa` | DSA Daily | `dsa/`. The site serves `dsa/docs/`. The laptop version still runs from `dsa/` ([README](dsa/README.md)) |
| `/fde` | FDE Notes | `fde/`, an Astro site ([README](fde/README.md)) |

`/approach` and `/finder` are short addresses for the "How to approach a problem" chapter and its pattern finder in the DSA course.

`/` is the shared home page and `/backup` moves progress between browsers.

## Build and preview

Needs Node 24.

    npm run setup      # installs what the FDE notes need
    npm run build      # builds everything into dist/
    npm run serve      # http://localhost:8080

- After changing Java lessons, run `npm run prerender` before building.
- After changing DSA content or `dsa/web/`, run `python3 dsa/tools/build_content.py` and `python3 dsa/tools/build_site.py`.

Vercel runs the same build (`vercel.json`). Only `dist/` is published.

## Test

    npm test                       # needs Playwright, and a build first
    node dsa/tests/test_web.js
    python3 dsa/tests/test_approach.py   # the approach chapter's examples, needs a JDK

## Moving progress from the old sites

`scripts/old-sites/export.html` is a page to add to the old `dsa-daily` repo's `docs/`. It exports DSA and FDE progress from drake7.github.io, ready to import at `/backup`.
