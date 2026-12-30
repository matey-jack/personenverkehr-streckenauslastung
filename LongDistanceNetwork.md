# Long-distance network

The plan for bringing the long-distance trains into the network. So far, the pipeline derives the abstract network
(`./gradlew longDistanceNetwork`), and the frontend shows it. The open work is in [Todo.md](Todo.md). There is also
a report on the stations, see [GtfsData.md](GtfsData.md), "Long-distance stations".

It has two steps: first derive an abstract network from the long-distance trips only, then map it to the full network.
Manually added junctions make both more accurate.

I want to validate the abstract network before implementing the merge; thus the first version will not merge with the 
regional network. But it needs to be made to support this later.

## The abstract network

The purpose of this feature is two-fold:

- In the immediate term, it allows to see the long-distance network without doing the work of pathing it down to the
  smallest line sections.
- Later, it will be a first step in integrating long-distance routes and lines into the full network of all routes and
  lines. I hypothesize that doing this integration as a two-step process makes it easier to debug, because the result of
  the first step is very easy to audit.

What it does: basically build a network graph very similar to the regional one, using the same algorithms and
visualization rules. Only the meaning of the data is different. A line section in the long-distance graph can correspond
to an actual direct line section in the full network graph, but it could also correspond to (part of) a line of the full
graph, because it maps to a line with regional stops that all long-distance trains skip. This is why we call the lines
and line sections of the long-distance graph **abstract lines** and **abstract line sections**.

### Deriving it

A trial has shown that the existing code can derive the abstract network, see "Findings of the trial". Closures distort
the travel times, so we compare them week by week, see "Closures".

- The input are the trips of all long-distance routes, as determined by the `RouteType` class.
- As in the regional network, whether a hop gets a line section and which path a trip takes are separate decisions.
  Trains will often have alternative paths through the network, so the travel times are important here: there might be a
  path A-B-C-D and additionally a direct line section A-D with no stations in between. (There might be junctions, but we
  can't derive them from the data.) Very long hops usually need no line section of their own, but have several possible
  paths, so we need to save which one is taken.
- Trips take the line section of their hop, as in the regional network, although this is less certain for long-distance
  trains. Clearly slower trips are reported as `ambiguous-pathing`.
- Manual decisions have the same format as those of the regional network (see
  [NetworkDerivation.md](NetworkDerivation.md), "Manual decisions"), but are in input files of their own. Shared files
  would be ambiguous:
  - A line section means something else in each network. Of the 213 hops that both have, 106 are line sections only in the
    abstract one, so a regional `no-section` could remove a correct abstract line section.
  - The via stations of a regional decision are often not in the abstract network.
  - A route that changes from regional to InterCity also gets another name, so the rows for this route would no longer
    match anyway.
  - With separate files, neither network has to know which decisions belong to the other to warn about unused ones.
- The output is separate from that of the regional network, both the reports with the warnings and the JSON files.
  The files have the same names, in the subfolder `long-distance/`.
- We can already integrate the input data for junctions (see "Manually added junctions") and use it for line sections
  that have no regional stops in between. (Maybe we can also extend it to "import" or map some selected regional-only
  stations into the long-distance network when those stations are junctions for long-distance trains. That would be
  great!)

### Closures

The seven weeks of our data have long closures, which affect the network derivation in two ways:

- **Travel times:** Ingolstadt – Nürnberg takes about 30 minutes until 1 November and 65 afterwards, so its median is 66.
  Non-stop trips München – Nürnberg then seem to run via Augsburg: 550 of 553 trip days. With only the dates until
  1 November, 424 of 471 run via Ingolstadt. A lower quantile instead of the median is no solution: it corrects some of
  these trips, but sends others on wrong paths, for example München – Augsburg via München Ostbahnhof.
- **Frequency:** main lines look rare. Aschaffenburg – Würzburg has trains only until 8 November (then they run via Fulda),
  and Duisburg – Essen has few before that day.

Decision: compare the trips of a hop only with trips in the same week, both for the line sections and for the paths of the
trips, see [NetworkDerivation.md](NetworkDerivation.md), "Comparing week by week". The regional network doesn't do this
so far. `./gradlew longDistanceSections -PbyWeek=false` shows the result without it.

Findings:

- 426 of the 553 trip days München – Nürnberg now run via Ingolstadt, instead of 3.
- All 17 new parallel sections are still found, and there is one more: Bielefeld – Hamm. It is wrong, so it gets a manual
  decision, see "Manual decisions". The non-stop trains take 27 minutes in all weeks, but from 2 November those stopping
  at Gütersloh take 43 instead of 33. So a closure can also slow down only the trains that stop.
- Travel times still differ within a week, for example by direction, see "Manual decisions".

### Showing it

- The frontend should be able to use almost the same implementation as for the regional network graph.
- A top-left burger menu switches between the regional and the long-distance network. (A future version could also
  offer jumping from any station in the long-distance graph to a regional graph with all the routes stopping at that
  station.)
- There is no selection of hub stations. Instead, a switch chooses between only Germany, which is the default, and the
  entire network, see "Detail decisions". Stations have no on-click action.
- Each station is shown, as in the regional network, also if there are several in the same city.
- A sidebar lists the shown routes. Clicking one highlights it.
- Most routes are named only by a number in the data. For DB Fernverkehr, we put "ICE" in front of these numbers for
  route type 101 and "IC" for 102: "ICE 42", "IC 35a".
- Routes of other agencies that are named only by a number, or only "IC" or "ICE" with or without a suffix, get the
  acronym of their agency instead, so that they don't look like those of DB Fernverkehr: "SBB 3", "ÖBB ICE". All other
  names are shown as they are.
- The sidebar has three categories: "InterCity" and "ICE" are the routes that get "IC" or "ICE" in front of their
  number, "Others" are all the rest. In the first two, the list leaves out "IC" and "ICE".

Optional feature that could be one after the merging of the networks:
- Lines could be visually differentiated between mixed lines (with regional traffic), and pure high-speed lines (no 
  regional stops). But the reality is complicated: some high-speed lines are almost pure and carry little regional 
  traffic which is itself high-speed, while some very mixed lines have a lot of regional stops and still long-distance 
  trains at 200 or even 230 km/h.

### Detail decisions

- **Which hops are too rare to become a line section?** Two options:
  - the 10-date rule, as in the regional network.
  - a stricter one: only hops with a minimal number of trips per day on a minimal number of days. (First suggestion: at
    least 6 trips each on at least 3 days per month of the timetable period.)

  Finding: stricter rules leave out main lines that were closed for some weeks, and then no path explains the travel time
  of many trips. Within Germany:

  | Rule for a line section | Line sections | Trip days on hops without a matching path |
  |---|---|---|
  | 10-date rule | 331 | 0.3 % |
  | regular | 310 | 1.6 % |
  | 1 trip on 3 dates of each month | 282 | 3.4 % |
  | 2 trips on 3 dates of each month | 262 | 11 % |
  | 6 trips on 3 dates of each month | 175 | 25 % |

  Decision: keep the 10-date rule in the pipeline, and let the frontend show only the line sections that the routes
  shown use.

  As in the regional network, a route uses the line sections in its regular coverage and on the paths of its main route
  spans. So a few line sections are never drawn, mostly diversions, such as Oldenburg – Leer via Westerstede-Ocholt.

- **What to do with the network abroad?**

  Decision: the pipeline prepares the full network, and the frontend shows either only Germany (the default) or the
  entire network, because the entire international network might easily be overwhelming. There is no selection of single
  countries. For Germany:
  - Only the main route spans whose path has at least one line section with both ends in Germany are shown, and only the
    routes with such a route span. The list still names their real end stations, also those abroad. Route spans that
    only cross the border are left out, such as Konstanz – Zürich.
  - The regular coverage of a route doesn't count for this. So routes without a main route span are left out. For the
    routes shown, their regular coverage is shown as well.
  - Of all this, only the line sections with at least one end in Germany are shown. So a route that crosses the border
    is drawn up to the first station abroad, also when it is highlighted. If it comes back to Germany, the part in
    between is missing.
  - The European Sleeper ("DRF") is left out as a special case. The path of its main route span (Bruxelles – Milano) has
    a single line section in Germany, but its regular coverage has many others all over the country. Without it, 5 line
    sections are gone that no other route uses, all of them with few trips: three long ones, Köln – Aarau,
    Berlin Gesundbrunnen – Deventer and Hamburg-Harburg – Liège, as well as Aachen – Verviers and
    Berlin Gesundbrunnen – Hamburg-Harburg.
    A general rule was no alternative: leaving out the line sections across the border that are only in the regular
    coverage of a route would remove just two of these, Berlin Gesundbrunnen – Deventer and Hamburg-Harburg – Liège.
  - A station is in Germany if its ID starts with `de:` or is a UIC number with the country code 80, as some border
    points like "Kehl(Gr)" have. Basel Bad Bf counts as German, too, although it has a Swiss ID. (The numbers for Germany
    in this document only count the IDs with `de:`.)

  The data quality abroad will be lower: I don't plan to add manual decisions for other countries. There will also be no
  graphical timetables for the foreign lines later.

  Finding: 348 of the 701 abstract line sections are entirely abroad, and so are 16,572 of the 67,103 trip days.

### Findings of the trial

`./gradlew longDistanceSections` applies the network derivation of the regional network to the long-distance trips,
week by week and without manual decisions, and compares the result with the regional network. The numbers here and in the
sections above are of 2026-12-30. With the manual decisions below, the abstract network has 698 line sections.

**From hops to line sections.** "Germany" means that both ends have a German station ID, "border" that one has. The last
column says which rows are in which of the three reports, see below. The terms are defined in [Domain.md](Domain.md),
"Derivation terms".

| | All | Germany | Border | Abroad | Report |
|---|---|---|---|---|---|
| Hops, unfiltered | 1,242 | 760 | 48 | 434 | |
| − left out by the 10-date rule | 296 | 237 | 16 | 43 | H |
| = hops that can become a line section | 946 | 523 | 32 | 391 | |
| − elementary line sections | 683 | 315 | 22 | 346 | S |
| = remaining hops that could be pathed or be new parallel sections | 263 | 208 | 10 | 45 | |
| – new parallel sections | 18 | 16 | 0 | 2 | S, P |
| – no line section, so they are pathed | 245 | 192 | 10 | 43 | H |
| – – of them clear: trips fit a hop chain | 145 | 109 | 4 | 32 | H |
| – – of them doubtful (`rather-fast`, `rather-slow` or `slow-hop`) | 100 | 83 | 6 | 11 | H |
| **Abstract line sections:** elementary and new parallel ones | **701** | **331** | **22** | **348** | S |

Only the 263 remaining hops are decided by the travel time. The 683 elementary line sections are there without any
comparison. If one of them is wrong, only a warning of the trip pathing or a manual decision can tell.

The reports, whose columns are described in `LongDistanceSections.kt`:

- **S:** [long-distance_sections.csv](pipeline/data/reports/long-distance_sections.csv) has the abstract line sections
  with an end in Germany, one row each: 331 + 22 = 353 rows.
- **P:** [long-distance_new_parallel_sections.csv](pipeline/data/reports/long-distance_new_parallel_sections.csv) has the
  new parallel sections, also those abroad. It has one row for each hop chain, that is for each sequence of stops of the
  trips that stop in between: 22 rows for 18 sections, because Stuttgart – Mannheim has four of them, and Frankfurt
  Flughafen – Hanau two. The columns `direct_line_…` are about only the trips that prove the section. `fit_of_all_trips`
  is about the median of all direct trips, so it can be `FITS`: from Vaihingen (E) to Mannheim trains take 26 minutes,
  too fast for the 42 minutes via Heidelberg, but 39 minutes in the other direction. The last four columns are about the
  weeks: on which dates the trips run that prove the section, and what the hop chain takes in the same weeks.
- **H:** [long-distance_hops.csv](pipeline/data/reports/long-distance_hops.csv) has the hops with an end in Germany that
  are no line section. These are the 192 + 10 pathed ones, and also the 237 + 16 left out by the 10-date rule, because
  their trips still need a path: 455 hops. It has one row for each path that some of the trips take, so 723 rows.

**Paths of the trips,** within Germany, in trip days on hops (363,480 in total, before the 10-date rule):

- 66 % run on the line section of their hop and fit no other path, and 25 % have one clear path.
- 3.6 % run on the line section of their hop, but fit another path as well. Before the comparison week by week, these were
  2.6 %, and a third of them were also clearly slower than the line section, half of them on Stuttgart – Ulm.
- 5 % are ambiguous, and for 0.3 % no path explains the travel time.
- A wrong path can also look possible. Frankfurt Flughafen – Wiesbaden is sent via Limburg Süd: this takes a manual
  decision.

**Duplicates:** about 5 % of the runs over a hop are in the data more than once, mostly night trains with through coaches,
published as a trip of each railway company.

### Manual decisions

These were taken by looking at the "new parallel sections" CSV and at the travel times. They are the first rows of the
input files in `pipeline/data/manual/long-distance/`.

In `line-section-decisions.csv`:

| Hop | Decision | Reason |
|---|---|---|
| Vaihingen (E) – Mannheim | `section` | A real line, different from the detours via Wiesloch-Walldorf or Heidelberg. |
| Stuttgart – Mannheim | `no-section` | It always takes the line via Vaihingen (E). I suppose that the one train that stops in Vaihingen and is much slower than the normal direct hop simply is a very slow train. |
| Frankfurt Flughafen – Hanau | `no-section` | It goes via Frankfurt Süd. I don't know why the stopping trips are so much slower, but there simply is no other direct line in the real world. |
| Bielefeld – Hamm | `no-section` | It is on the line via Gütersloh. It only becomes a line section because a closure slows down the trains stopping there, see "Closures". |

All the other 15 new parallel lines seem correct to me. (I have a hunch that some of the doubtful rejected cases might be
actual parallel lines... at least partially up to certain junctions that we'll add in a later step.)

In `pathing-decisions.csv`:

| Hop | Routes | Via | Reason |
|---|---|---|---|
| Stuttgart – Mannheim | all | Vaihingen (E) | Otherwise, about 1,000 of the 3,434 trip days run via Bruchsal and Heidelberg: in some weeks, most trips from Vaihingen (E) to Mannheim are slow ones, so this path seems to take too long. |
| Frankfurt Flughafen – Hanau | all | Frankfurt Süd | Otherwise, most trips run via Frankfurt Hbf, only about 95 of the 310 trip days via Frankfurt Süd. |
| Stuttgart – Ulm | 42 and 62 | Göppingen | See below. |

**Stuttgart – Ulm** has trips with this hop going via the direct line and others going via Göppingen without stopping
there. The travel times tell them apart: about half of the trip days take 40 to 46 minutes, nearly all others 50 or more,
with a peak at 56. Most routes are clearly on one side: 11, 47 and 60a are fast, 42 and 62a slow. But the hop is a line
section, so without a decision, all trips take it. 
TODO: some trips on route 42 seem to be taking the faster direct line. Try if the heuristic actually routes them better! 
If not, we'll wait for the manual junctions or the regional network merger before trying to fix this.

The faster trips Stuttgart – Mannheim are still reported as `manual-too-fast`, until the junctions give this line better
travel times. Vaihingen (E) – Mannheim is `manual-redundant` for now.


### First examples for junctions

- There are three line sections from each of three different stations in Frankfurt to Mannheim. They all use the same 
  line for most of the way, joining at two different junctions in and near Frankfurt.
- The common section for the lines Vaihingen(E) to Mannheim and Heidelberg; as well as the common section for the line 
  from Mannheim to Karlsruhe and Vaihingen(E). (In both cases most trips don't stop at Vaihingen, but come/go directly 
  from/to Stuttgart.)
- Leipzig/Halle to Erfurt and Halle/Erfurt to Leipzig, although for the latter two, the shared section is very short.


## Mapping it to the full network

We take abstract line sections and map them to lines (or paths of several lines) of the regional network.

Again, this is driven by the travel-time heuristic, this time with an added bonus for long-distance trains, which have a
higher top speed in addition to having fewer stops. An abstract line section that fits no path through the regional
network becomes a new line section there.

Most parts of the rail network observe the rule "all direct trains between two stops A and B take the same path, only
with different stops". And for many of the remaining cases, the possible paths can be told apart by naming a station on
one of them. (If the trip doesn't stop there, name the station in parentheses or explicitly "non-stop via X".) There are
only very few direct high-speed lines with no station in between, and we can refer to those by saying "via NBS".

Finding: the trial also searched paths through the regional network, with its unchanged rules. 4 of the 331 abstract line
sections within Germany are left out here, because one end is not in the regional network (such as Limburg Süd), and so
are 6 of the 523 hops:

| | Total | Line section there as well | One clear path | Ambiguous | Too fast for all paths |
|---|---|---|---|---|---|
| Abstract line sections | 327 | 33 | 215 | 66 | 13 |
| All hops, including those 327 | 517 | 33 | 292 | 168 | 24 |

- This supports the two steps: mapping abstract line sections leaves far fewer doubtful cases than mapping all hops.
- The 13 are nearly all on high-speed lines, so they are a good start for the manually added junctions. The exception is
  Hamburg Dammtor – Altona, because the regional network leaves out the S-Bahn Hamburg.

Open questions:

- Define the algorithm for this mapping.
- Can the same file format as for the manual decisions about pathing be used?

## Manually added junctions

This section describes an optimization to make the network graph more accurate. It replaces the automatically derived
line sections with more precise ones, which matters in the timetables when direct hops partially run over existing
lines.

In the GTFS-derived data, lines always branch off at stations, which is an acceptable approximation for regional lines
where the distance from the station to the actual physical junction is not large. On long-distance lines this causes
large inaccuracies, because the distances and thus errors are so much bigger.

Since all line sections in our derived network originate from a hop in the GTFS timetable, all junctions that we add
will replace at least two hop-based line sections with at least one junction and three new ones. For example, hops
Leipzig–Erfurt and Halle–Erfurt are replaced with the new junction Planena and the sections Halle–Planena,
Leipzig–Planena, and Planena–Erfurt.

All new sections inserted this way need a length property, since we don't have travel time information to estimate the
position of the junction. In the general case, there can be more hops that are replaced together by several junctions,
including existing stations, and more than two sections. The Mannheim-Stuttgart line is a good example of this.

An important case is also that a hop like Aschaffenburg to Würzburg or Karlsruhe to Mannheim is replaced by turning an
existing station on a regional line into a junction station and connecting it with a new junction on a "direct line". This
allows the pathing algorithm to use the combination of regional and direct line instead of having to guess whether the
hop defines its own line section or not.

Nobody stops at a junction, so passing it saves no time. So when we compare a hop with a path (see
[NetworkDerivation.md](NetworkDerivation.md), "Comparing a hop with a path"), a junction that is no station doesn't count
as a station in between.

Data format:
- a separate json5 file for each subnetwork which includes the following parts.
- declaration of GTFS stations to connect to: station ID plus a short name to be used in the remainder of the file.
  This can be any station of the GTFS data, also if no long-distance train stops there, as needed for Karlsruhe to
  Mannheim.
- declaration of new junctions: a name and geo-coordinates. The name must be globally unique among junctions (across all
  the json5 files), so that the program can use `Abzweig $name` as an ID that will automatically be different from any
  station names.
- list of hops that are to be replaced or re-routed via the new junctions. This data will also be accessed by the
  network-derivation algorithm, automatically taking the hint that this hop is to be routed via the declared subnetwork.
  The list also tells which directions are connected at a junction without a station: a path can only go from one line
  section to another there if one of these hops does. So at Planena, no path goes from Halle to Leipzig.
- finally list of new sections with their length in km.
