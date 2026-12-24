# IFFar Cards

[![CI](https://github.com/Bi3lFuentes/iffar-cards/actions/workflows/ci.yml/badge.svg)](https://github.com/Bi3lFuentes/iffar-cards/actions/workflows/ci.yml)
[![Deploy](https://github.com/Bi3lFuentes/iffar-cards/actions/workflows/deploy.yml/badge.svg)](https://github.com/Bi3lFuentes/iffar-cards/actions/workflows/deploy.yml)

Offline-first study app (PWA) for a Brazilian public-service exam: spaced-repetition flashcards, a commented question bank, timed mock exams and per-topic statistics.

**[Open the app](https://bi3lfuentes.github.io/iffar-cards/)** · [Leia em português](docs/README.pt-BR.md)

> The interface and the study content are in Brazilian Portuguese, the language of the exam.

<p>
  <img src="docs/images/home.png" width="200" alt="Home screen with the daily queue and a calendar of days until the exam">
  <img src="docs/images/question.png" width="200" alt="A corrected question with its explanation">
  <img src="docs/images/answer-sheet.png" width="200" alt="Mock exam answer sheet, with answered, blank and flagged questions">
  <img src="docs/images/statistics.png" width="200" alt="Accuracy per topic, from worst to best">
</p>

## Features

- **Flashcards** scheduled with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs). Intervals are capped so that every card comes back before exam day.
- **Question bank** with 150 commented questions, filtered by subject and topic. The daily set favours past mistakes and weak topics.
- **Mock exams** in the real format: 50 questions, 3h30, minimum score per subject. The timer follows the clock, so it stays right if the app is closed.
- **Statistics** per topic, worst first, with one tap to practise the topic.
- **Import and export** as JSON or CSV, with a preview before anything is saved.
- **Fully offline** after the first visit. There is no backend and no tracking: study data never leaves the device.

## Tech stack

TypeScript, Vite, IndexedDB ([idb](https://github.com/jakearchibald/idb)), Workbox through [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa), Vitest and GitHub Actions. No UI framework.

## Getting started

Requires Node.js 22.18 or later.

```bash
git clone https://github.com/Bi3lFuentes/iffar-cards.git
cd iffar-cards
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the content and starts the dev server |
| `npm test` | Runs the unit tests |
| `npm run tipos` | Type-checks the project |
| `npm run build` | Builds the content and the production bundle into `dist/` |

## Project structure

```
conteudo/    Questions (YAML) and flashcards (JSON)
scripts/     Converts the content into public/dados.json
src/         Application code
testes/      Unit tests
docs/        Portuguese guide and images
```

Identifiers follow the domain language, Portuguese: `simulado` is a mock exam, `questão` a question, `revisão` a review, `assunto` a topic.

## Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Every push and pull request runs type-checking, tests and a build.

## Disclaimer

A personal study project, not affiliated with IFFar or Fundatec. The questions were written for practice and are not official.
