# Development of the frontend

Notes on how we work on the TypeScript code, in addition to the project-wide ones in
[../readme-development.md](../readme-development.md). What the pages do is in [Spec.md](Spec.md), the open work in
[Todo.md](Todo.md).

## Design

The steps from the data to the drawing are pure functions, tested without a browser. Only the last one is Preact:

1. **Load and decode** (`src/data/`): fetch the map data and turn it into objects that refer to each other by index. This
   also projects the coordinates to kilometres (`src/geo/`) and finds the parallel line sections.
2. **Style and lay out** (`src/infrastructure/`): from a line section to its color, width and dashes, and with the
   current zoom to its position in pixels. The hit test uses the same positions.
3. **Draw** (`src/view/`).

The map is a canvas, because SVG is too slow for it: dragging all of Germany took about 60 ms per frame as SVG and 35 ms
on a canvas. Each movement draws everything in sight again. Most of that time is spent by the browser on filling pixels and
not in our code.

The state shared by the views is in `src/state.ts`, as Preact Signals. The state is kept minimal: whatever can be computed
from other state is a `computed`.

There are tests with a small map written by hand (`src/testing/smallMap.ts`), which has the special cases, and checks on
the committed data files (`src/data/committedFiles.test.ts`).

Before designing something new in the user interface, see [../good-examples.md](../good-examples.md) for what Robert likes.

## Things to watch out for in the data

- Names of operational points are not unique.
- Several operational points can have the same coordinates. A line section between two of them has no length on the map, so
  it can't be seen there. Line sections from them to the same neighbor lie exactly on top of each other, although they are
  not parallel line sections.

## Setup

- `public/` has only the data files, which are served in development and copied into the build. Other files, like the
  icon, are in `src/` and referred to by their path, so that Vite bundles them.
- The site is deployed to a subfolder, so `base` is `'./'`. Fetch the data files relative to `import.meta.env.BASE_URL`.

## Deployment

On every push to `main`, GitHub Actions builds the frontend and deploys it to GitHub Pages under `app/`, with a start page
that leads there (`../.github/workflows/pages.yml`).
