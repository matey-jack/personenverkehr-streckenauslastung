# Development

Notes on how we work on the code, in the whole repository. Each part adds its own:
[pipeline/ReadMeDevelopment.md](pipeline/readme-development.md) and [web/ReadMeDevelopment.md](web/ReadMeDevelopment.md).

## Git: no merges

This project keeps a linear history: we don't do merges, and there are no merge commits.

- To bring a branch up to date with `main`, rebase it onto `main` instead of merging `main` into it:
  `git fetch origin && git rebase origin/main`
- After rebasing a branch that was already pushed, push it with `git push --force-with-lease`. This refuses to overwrite commits on the remote that you haven't fetched yet. Only rewrite a branch that nobody else has commits on.
- Pull requests go into `main` by rebasing (or squashing), not with a merge commit.

This applies to Claude Code sessions as well.

## Dependency versions

- Libraries and tools: always the latest stable version. Dependabot (`.github/dependabot.yml`) opens weekly PRs. 
For the pipeline: one with all minor and patch updates, and a separate one for each major update. 
For the frontend: one for each group of packages that belong together, including their major updates.
- GitHub Actions: also kept up to date by Dependabot, in one weekly PR.

## Which document has what

The documents are listed in [README.md](README.md), "Documents". File names are in kebab-case, except `CLAUDE.md` and 
`README.md`.

- Domain knowledge, rules and algorithms are in the top-level documents, also if only one part implements them. The
  folders of the two parts only have what concerns their implementation, and `web/` also has the spec of its pages.
- [domain-model.md](domain-model.md) stays short: no special cases, no parameter values.
- Each fact is in one document only. Others refer to it.
- `todo.md` has open work only. Finished items are deleted; rules that outlive them go to one of the other documents.
- File formats are described in the KDoc of the code that writes them, and the values of tunable parameters are only in the code: documents name the variable instead of repeating them.
- Code comments and documents refer to a section by the name of the document and the heading, for example: see
  `NetworkDerivation.md`, "Manual decisions". `node checkDocs.mjs` finds references that lead nowhere, broken links,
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

- A definition enters a spec when Robert asks for it, concisely; it may be labelled provisional.
