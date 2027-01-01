# Development

Notes on how we work on the code, in the whole repository. Each part adds its own:
[pipeline-old/readme-development.md](pipeline-old/readme-development.md) and [web/readme-development.md](web/readme-development.md).

## TypeScript

`domain/`, `pipeline/` and `web/` are npm workspaces: they share the `package-lock.json`, the `node_modules/` and the
configuration in the root folder, and all commands are run there. This needs a current [Node.js](https://nodejs.org/).

| Command          | What it does                                                               |
| ---------------- | -------------------------------------------------------------------------- |
| `npm ci`         | installs the dependencies                                                  |
| `npm run check`  | checks the types, the formatting and the lint rules                        |
| `npm run format` | fixes the formatting and the lint findings that can be fixed automatically |
| `npm test`       | runs the tests                                                             |

- `domain/` has neither code that needs Node.js nor code that needs a browser, so that both sides can use it. `pipeline/` and
  `web/` don't import from each other.
- Node.js runs the TypeScript files directly, without a build step. Hence imports have the extension `.ts`, and only
  syntax that can be erased is allowed (no `enum`, for example).
- `strict` is the default of the TypeScript version we use, so it is on without being set.
- Files have LF line endings, also on Windows (`.gitattributes`), because Biome checks them.

Run `npm run check` and `npm test` before committing. GitHub Actions runs both, and the build of the frontend, on every
pull request and every push to `main` (`.github/workflows/tests.yml`). When Claude Code finishes a turn in which
TypeScript code changed, a Stop hook (`.claude/hooks/npm-check.sh`) runs them too, without the build, and has Claude fix
any failure.

## Git: no merges

This project keeps a linear history: we don't do merges, and there are no merge commits.

- To bring a branch up to date with `main`, rebase it onto `main` instead of merging `main` into it:
  `git fetch origin && git rebase origin/main`
- After rebasing a branch that was already pushed, push it with `git push --force-with-lease`. 
  This refuses to overwrite commits on the remote that you haven't fetched yet. Only rewrite a branch that nobody else has commits on.
- Pull requests go into `main` by rebasing, not squashing and not with a merge commit.

This applies to Claude Code sessions as well.

## Dependency versions

- Libraries and tools: always the latest stable version. Dependabot (`.github/dependabot.yml`) opens weekly PRs. 
For the Kotlin code: one with all minor and patch updates, and a separate one for each major update. 
For the TypeScript code: one for each group of packages that belong together, including their major updates.
- GitHub Actions: also kept up to date by Dependabot, in one weekly PR.

## Which document has what

File names are in kebab-case, except `CLAUDE.md` and 
`README.md`.

- Domain knowledge, rules and algorithms are in the top-level documents, also if only one part implements them. The
  folders of the parts only have what concerns their implementation, and `web/` also has the spec of its pages.
- [domain-model.md](domain-model.md) stays short: no special cases, no parameter values.
- Each fact is in one document only. Others refer to it.
- `todo.md` has open work only. Finished items are deleted; rules that outlive them go to one of the other documents.
- File formats are described in the doc comments of the code that writes them, and the values of tunable parameters are only in the code: documents name the variable instead of repeating them.
- Code comments and documents refer to a section by the name of the document and the heading, for example: see
  `gtfs-data.md`, "Station names". `node checkDocs.mjs` finds references that lead nowhere, broken links,
  and names in `domain-model.md` that are not in the code. GitHub Actions runs it on every pull request and every push to
  `main`.

## Terms

- Specs, code, reports and commit messages use the same term for the same concept, as defined in [domain-model.md](domain-model.md).
  Each term has one meaning.
- A new concept gets its term in `domain-model.md` before it is used in code. To rename a term, change `domain-model.md`, all other
  documents and the code together, including file names, column names and the values in input files.
- A class or function whose name differs from the term is listed under "In code" there.
- GTFS terms are used only for what they mean in GTFS.

## Specs

- Robert writes specs and docs before the implementation, often in the present tense, even for things that are not
  implemented yet.
- A definition enters a spec when Robert asks for it, concisely; it may be labelled provisional.
