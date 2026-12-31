# DSA Daily

A 12-week coding interview course that runs on your own computer. It takes about an hour a day, in Java or Python.

## Start

Double-click `start.command`, or run:

```
python3 server.py --open
```

The site opens at http://localhost:4321. Keep the terminal window open while you use it.

You need:

- Python 3.9 or newer. On a Mac, `xcode-select --install` adds it. There are no packages to install.
- A Java JDK, version 11 or newer, only if you want to solve problems in Java.

The first time, macOS may block `start.command`. Use the terminal command above instead.

## Web version

A browser-only copy is at https://drake7.github.io/dsa-daily/. It keeps profiles and progress in your browser, and runs Python there. Java, Mac reminders and syncing with the laptop version aren't available on it.

GitHub Pages serves it from `docs/`. Rebuild that folder with `python3 tools/build_site.py`.

## What a week looks like

| Day | What you do |
| --- | --- |
| 1 | Pattern lesson with a visual, a worked example and a quick check, then one problem |
| 2 | One problem, and a review |
| 3 | Mixed recap, and up to three reviews |
| 4 | One problem, and a review or a short lesson on an idea it needs |
| 5 | One problem, and a review or a short lesson on an idea it needs |
| 6 | Timed mock interview on a problem you haven't seen, and a review |
| 7 | Mixed recap, and up to three reviews |

One new day opens per calendar day. If you miss a day, the plan waits for you. To open every problem at once, change the pace under Profile.

A correct answer that's too slow doesn't count as solved: 25 of the 60 problems are also run on a large input. You can count a slow answer for the day, and it comes back tomorrow.

After you solve a problem, you say what the best answer costs and rate how hard it was. The rating decides when the problem comes back. You never get more than three reviews a day.

## Reminders

Under Profile, choose a time and press **Turn on Mac notifications**. You can also run:

```
python3 reminders.py on      # or: off, test
```

This adds a small background job for your Mac user. It checks every 5 minutes and shows at most one notification per profile per day, and none on days you've finished.

## Your data

Profiles, code and progress are stored in `~/Library/Application Support/dsa-daily/dsa.db`, outside this repo, so they are never committed. Copy that file to back it up or move to another computer.

The site only accepts connections from this computer. It runs the code you type with your own user's permissions, with a time limit but no sandbox. Don't put it on the internet as it is, and don't paste in code you don't trust. Profile passwords keep people's progress separate. They don't encrypt the file.

## Company sets

The 20 company pages link to the public pages they're based on. All problems are original. They follow topics that candidates have reported and are not leaked questions. For about half of the companies, no interview reports have been checked yet, and those pages say so.

## Change it

- `content/approach.py`: the "How to approach a problem" chapter.
- `content/`: problems, lessons, speed checks, recap questions and companies. After editing, run `python3 tools/build_content.py`, which checks every answer and rebuilds `data/content.json`.
- `plan.py`: the 84-day plan and review timing.
- `runner.py`: runs Java and Python code against the tests.
- `web/`: the pages. `viz.js` holds the step-by-step pictures.

Tests:

```
python3 tests/test_api.py         # walks through all 84 days
python3 tests/test_solutions.py   # runs all 120 model answers, needs a JDK
python3 tests/test_speed.py       # checks that slow answers are caught, needs a JDK
node tests/test_web.js            # the 84 days again, on the web version
```

`web/vendor` contains CodeMirror 5 (MIT) and the Archivo, Public Sans and JetBrains Mono fonts (OFL), with their licences.
