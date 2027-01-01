# Frontend

The web pages that show the railway infrastructure and the routes on it. So far, there is one page, the
infrastructure viewer.
What the pages do is in [Spec.md](Spec.md), the next steps are in [Todo.md](Todo.md).

## Technology

- **TypeScript**, built with **[Vite](https://vite.dev/)** into a static site.
- **[Preact](https://preactjs.com/)** with **[Signals](https://preactjs.com/guide/v10/signals/)** for HTML, and a
  canvas for the map.

## Running

Run these commands in the root folder, after the setup in [../readme-development.md](../readme-development.md), "TypeScript".

| Command           | What it does                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `npm run dev`     | serves the site for development and prints its address                     |
| `npm run build`   | writes the site to `web/dist/`                                             |
| `npm run preview` | serves the built site                                                      |

The data files are in [public/](public/). They are written by the [pipeline](../pipeline/README.md).

The rules for working on the frontend are in [readme-development.md](readme-development.md).
