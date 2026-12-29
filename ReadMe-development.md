# Development

Notes on how we work on the code, in the whole repository. Each part adds its own: [pipeline/ReadMe-development.md](pipeline/ReadMe-development.md) and
[web/ReadMe-development.md](web/ReadMe-development.md).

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

- [Domain.md](Domain.md): all terms and the process. It stays short: no special cases, no parameter values.
- [spec.md](spec.md), [pipeline/spec.md](pipeline/spec.md), [web/spec.md](web/spec.md): aim, rules and algorithms. A
  rule that both parts need is in the first one.
- `todo.md`: open work only. Finished items are deleted; rules that outlive them go to a spec.
- [network-warnings.md](network-warnings.md): all warnings of the network derivation, and which file each goes to.
- [pipeline/gtfs_findings.md](pipeline/gtfs_findings.md): facts about the data set. [glossary-and-world-facts.md](glossary-and-world-facts.md): facts about the railway world.
- [pipeline/hub_stations.md](pipeline/hub_stations.md): why we have the hub stations page.
- File formats are described in the KDoc of the code that writes them, and the values of tunable parameters are only in the code: documents name the variable instead of repeating them.
- Code comments refer to sections of these documents by heading: search for a heading before renaming it.

## Terms

- Specs, code, reports and commit messages use the same term for the same concept, as defined in [Domain.md](Domain.md).
  Each term has one meaning.
- A new concept gets its term in `Domain.md` before it is used in code. To rename a term, change `Domain.md`, all other
  documents and the code together, including file names, column names and the values in input files.
- A class or function whose name differs from the term is listed under "In code" there.
- GTFS terms are used only for what they mean in GTFS.

## Specs

- A definition enters a spec when Robert asks for it, concisely; it may be labelled provisional.
