# Frontend

The web pages that show the data written by the [pipeline](../pipeline/ReadMe.md). So far, there is one page, which
only shows how much data it has loaded.
What the pages will do is in [spec.md](spec.md), the next steps are in [todo.md](todo.md).
Everything below refers to this folder; run the commands in it.

## Technology

- **TypeScript**, built with **[Vite](https://vite.dev/)** into a static site.
- **[Preact](https://preactjs.com/)** with **[Signals](https://preactjs.com/guide/v10/signals/)** for HTML and SVG.
- **[Vitest](https://vitest.dev/)** for the tests, **[Biome](https://biomejs.dev/)** for formatting and linting.

## Running

This needs a current [Node.js](https://nodejs.org/). Install the dependencies with `npm ci` first.

| Command           | What it does                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `npm run dev`     | serves the site for development and prints its address                     |
| `npm run check`   | checks the types, the formatting and the lint rules                        |
| `npm run format`  | fixes the formatting and the lint findings that can be fixed automatically |
| `npm test`        | runs the tests                                                             |
| `npm run build`   | writes the site to `dist/`                                                 |
| `npm run preview` | serves the built site                                                      |

The data files come from [../pipeline/data/network/](../pipeline/data/network/), which is committed. So the frontend can
be worked on without running the pipeline.

The rules for working on the frontend are in [ReadMe-development.md](ReadMe-development.md).
