# Experiments

The scripts behind the numbers in [DomainRethought.md](../DomainRethought.md), "How it was measured", which also explains
the formulas and the results. They are here to be read, repeated and varied, but they are not part of the pipeline:

- Nothing in `pipeline/` or `web/` uses them, they have no tests, and GitHub Actions doesn't run them.
- They only read the committed files in `pipeline/data/`, and write nothing but `lab.db` in this folder.
- When an experiment becomes the basis of a decision, it is replaced by a step in the pipeline, see
  [pipeline/ReadMeDevelopment.md](../pipeline/ReadMeDevelopment.md), "Data exploration".

They need Node.js 22 or later. The first two commands are only needed once, or after a change of the timetable:

```bash
cd experiments
npm ci
node prepareData.mjs
node compareNetworks.mjs --list
node hiddenStops.mjs --network=shortestFirst
node runSql.mjs sql/overtaking.sql
```

Each takes a few seconds, except the hidden-stop test with about 15.

| File | What it does |
|---|---|
| `prepareData.mjs` | writes the pre-processed timetable to `lab.db`; describes its tables |
| `compareNetworks.mjs` | which hops become line sections, by five different rules |
| `hiddenStops.mjs` | the hidden-stop test: six rules for choosing a path, on three networks |
| `sql/stopCost.sql` | what a stop costs, by speed |
| `sql/overtaking.sql` | do overtaken regional trains wait? |
| `sql/overtakingCoverage.sql` | for how many hops can an overtaking tell something? |
| `sql/meetings.sql` | trains in opposite directions that meet between two stations |
| `sql/travelTimes.sql` | the spread of travel times, two peaks, high speeds, Bamberg – Erfurt |
| `sql/declared.sql` | operational stops, standing times and reversals, train numbers |
| `runSql.mjs` | runs one of the SQL files, or a single query on `lab.db` |
| `networks.mjs` | shared: the hops of all trips, and the rules that make a network from them |
| `graph.mjs` | shared: shortest paths, and the limits of `SavingLimits.kt` |
| `data.mjs` | shared: access to `lab.db`, to `network.json` and to the lists in the Kotlin code |

The code for two ideas that failed is not here: counting corridor choices, and comparing `shape_id`. Their formulas are
in the same section.
