# Development of the pipeline

Notes on how we work on the Kotlin code, in addition to the project-wide ones in [../ReadMeDevelopment.md](../readme-development.md). For what the pipeline does and how to run it, see [ReadMe.md](README.md).

## Dependency versions

- The ktlint version is set in `gradle/libs.versions.toml`, the one place where Dependabot can see it.
- JDK: the latest LTS release. Dependabot doesn't touch it; upgrade it by hand every few years, when a new LTS comes out (`jvmToolchain(...)` in `build.gradle.kts`, `java-version` in the workflows in `../.github/workflows/`, and the ReadMe).

## Where to find what

Each step of the pipeline is a file with a `main` function, registered in `build.gradle.kts`. It has only what is
particular to its output. What several steps share is in files of its own:

- `Preprocessing.kt`: the data pre-processing (see [../GtfsData.md](../gtfs-data.md), "Pre-processing"): stations, names (with the suffixes of route variants), the stops of each trip and the days it runs, as tables. New steps load the data through these tables, not from the raw `routes`, `stops` or `stop_times`.
- `RouteTypes.kt`: the type of a route (`RouteType`), which routes are regional or long-distance ones, and which agencies are left out.
- `Routes.kt`: loads the routes with their trips. What is regular (`regularTrips`), the main route spans, the primary one first, and the typical stop sequence.
- `TripLoading.kt`: loads single trips with their times, dates and stations, given which routes to load.
- `ReportFormats.kt`: helpers for writing CSV reports, and for reading CSV files.

Things to watch out for:

- Whether a route is regional is decided by `RouteType.isRegional` everywhere.
- The files in `data/` are committed. After changing a rule, run the steps that depend on it again and commit their output with the change.

## Data exploration

Questions about the data are answered with Kotlin code in the repository, not with throwaway scripts, so that everyone sees the same result: a step in the `pipeline` task group that writes a report to `data/reports/` and prints a short summary. A report is a CSV file. Each step gets a row in the task table of [ReadMe.md](README.md) and a test against `mini_gtfs`.

- Concepts are refined by comparing variants ("how would the rate change if…"). Make variants cheap to compare, with summary lines or a `-P` option, instead of hard-wiring one.
- Before validating a concept against the data, check what the data means by "the same station" and "how often": both changed the resulting route spans more than the definition itself did.
- For a quick SQL query that is not worth keeping, use the DuckDB JDBC driver that Gradle has downloaded. DuckDB 2 only accepts the lambda syntax `lambda x: ...`, not `x -> ...`.

## Checks

`./gradlew check` runs the tests plus static checks:
- [ktlint](https://pinterest.github.io/ktlint/) for formatting and style (configured in `../.editorconfig`). 
  * `./gradlew ktlintFormat` fixes most findings automatically. Two it can't fix: 
  * a condition mixing `&&` and `||` needs named sub-conditions or parentheses, and an argument list that doesn't fit 
    on one line needs every argument on its own line. 
  * It also wraps a line that is too long in awkward places, and may need a second run to finish; shorten such a line 
    by hand first, with a named value or a helper function.
- The Kotlin compiler treats all warnings as errors, with its extra checks (such as unused variables) switched on.

GitHub Actions runs `./gradlew check` on every pull request and every push to `main` (`../.github/workflows/tests.yml`). When Claude Code finishes a turn in which files of the pipeline changed, a Stop hook (`../.claude/hooks/gradle-check.sh`) runs it too and has Claude fix any failure.
