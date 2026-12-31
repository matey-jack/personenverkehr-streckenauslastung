# Frontend

The web pages that show the railway network and the routes on it. So far, there is one page, the
network viewer, which is not complete yet.
What the pages do is in [Spec.md](Spec.md), the next steps are in [Todo.md](Todo.md).

## Technology

- **TypeScript**, built with **[Vite](https://vite.dev/)** into a static site.
- **[Preact](https://preactjs.com/)** with **[Signals](https://preactjs.com/guide/v10/signals/)** for HTML and SVG.

## Running

Run these commands in the root folder, after the setup in [../readme-development.md](../readme-development.md), "TypeScript".

| Command           | What it does                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `npm run dev`     | serves the site for development and prints its address                     |
| `npm run build`   | writes the site to `web/dist/`                                             |
| `npm run preview` | serves the built site                                                      |

The data files are in [public/](public/). They are fixed: no program in this repository writes them.

The rules for working on the frontend are in [ReadMeDevelopment.md](ReadMeDevelopment.md).
