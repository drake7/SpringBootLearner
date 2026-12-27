# FDE Notes

Study notes on forward deployed engineering: Python, concurrency, Linux, FastAPI, GraphQL, testing, AWS and governance.

Unofficial notes made while taking Krish Naik Academy's FDE course. They aren't course material.

## Run it

Needs Node.js 22.23.4 or newer.

    npm install
    npm start       # builds the site and opens it, with search
    npm run dev     # refreshes as you edit, without search

## Where things are

- `src/content/docs/chapters/` – the notes, one folder per chapter
- `src/data/chapters.json` – the topics shown on the home page
- `src/data/quiz-02.json` – quiz questions

## Publishing

A push to `main` builds and deploys the site to GitHub Pages. In the repository settings, under **Pages**, the source must be set to **GitHub Actions**.

`transcripts/` and `src/content/docs/classes/` are ignored by Git on purpose. They hold paid course content and other people's names. If they're on your computer, your local site links to them. The published site never does.
