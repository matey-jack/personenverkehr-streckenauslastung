# Domain rethought

A fresh look at how to get from the published timetable to the network and the paths of the trips. This is a proposal to
discuss. Nothing here is decided or implemented, and [Domain.md](Domain.md) stays valid until it is.

Each insight says how sure it is: **measured** in our data, **argued** from how railways work, or **untested**. The
measurements come from ad-hoc scripts of 2026-12-30 that are not in the repository. If one of them becomes the basis of
a decision, it should get a step in the pipeline first.

## The idea in short

The timetable is the **evidence**. The network and the paths are our **explanation** of it. A good explanation

- accounts for every hop of every trip,
- contradicts nothing that we know, also not what *other* trains tell us, and
- invents as little track as possible.

Today, each hop is judged on its own: is it a line section, and which path has the closest travel time? I propose to
turn this around: first collect everything that is certain, then find the simplest explanation for the rest, and ask a
human where several explanations remain.

The problem is known in research. Annegret Liebers studied it together with the German railway company in her
dissertation [Analyzing Train Time Table Graphs](https://kops.uni-konstanz.de/entities/publication/76782ba2-7f5f-43cf-ab6d-197495809abc)
(2001): does an edge of the time table graph stand for real track, or do its trains pass other stations? Her version,
which looks at the structure of the graph, is NP-complete (no fast exact algorithm is known), and her heuristic gets
[80 % of the edges right](https://www.researchgate.net/publication/30012711_Analyzing_Train_Time_Table_Graphs). (I
only know the abstracts.) So the structure alone isn't enough. But we have more: times, coordinates and the other trains.

## Insights about travel time

### 1. Travel time is a sum of three parts, and only one of them is about the path

> travel time = **minimum running time** + **stop cost** + **slack**

- The *minimum running time* depends on the path and on the kind of train.
- The *stop cost* is what a stop adds: braking, standing and accelerating.
- The *slack* is everything else: reserves, waiting for other trains, construction sites. It is never negative.

Railway literature makes the same distinction, with "recovery time" and "scheduled waiting time" as kinds of slack. The
reserves alone are typically [3 to 7 %](https://www.nationalacademies.org/read/29463/chapter/3) of the running time.

As slack is never negative, **travel time is one-sided evidence**: a train that is too fast for a path has proven that it
didn't take it. A train that is slow has proven nothing. The current documents say this too, but the ranking of the
candidates doesn't follow it: the closest match treats "5 minutes slower" like "5 minutes faster".

### 2. Take the fastest path that isn't ruled out, not the closest match (measured)

This can be tested without knowing the truth, with a **hidden-stop test**: take a long-distance trip that stops at A, C
and B, hide the stop at C, and check whether the path found from A to B passes C.

Share of the trip days for which the path passes all hidden stops, on the regional network with 5 candidates:

| Rule for choosing | 1 hidden | 2 hidden | 1 hidden, better candidates | 2 hidden, better candidates |
|---|---|---|---|---|
| closest travel time (as now) | 80.5 % | 64.4 % | 84.5 % | 69.9 % |
| **fastest path that the hop isn't too fast for** | **84.8 %** | **71.2 %** | **85.5 %** | **73.2 %** |
| fastest path, ignoring the travel time of the hop | 84.6 % | 71.2 % | 85.7 % | 73.6 % |
| *for comparison: any of the 5 candidates passes them* | *94.5 %* | *85.0 %* | *96.0 %* | *89.8 %* |

- "Better candidates" are searched by an estimate for fast trains instead of the median times of regional trains. This
  helps nearly as much as the better rule.
- The third row shows that the travel time contributes almost nothing at present. So the limits for "too fast" are too
  generous to rule anything out, see the next two insights.
- 100 % is out of reach: trains go to Stuttgart between Mannheim and Ulm only *because* they stop there.
- I rebuilt the ranking for this test. It isn't a test of the pipeline, which paths these trips in the abstract network.

The rule behind it: **no detour without a reason.** A train leaves its fastest path to serve a stop, or because of a
closure. A slow train alone is no reason to assume a detour.

### 3. A stop costs more at high speed (measured)

Difference between trains that stop once between A and B and those that don't, by the average speed of the latter:

| km/h (as the crow flies) | 25–50 | 50–75 | 75–100 | 100–125 | 125–150 | over 150 |
|---|---|---|---|---|---|---|
| median stop cost in minutes | 0 | 1 | 2 | 2 | 4 | 3 |
| cases | 19 | 162 | 310 | 131 | 25 | 8 |

This is physics: braking from speed *v* and accelerating again loses about *v*/2*a* each time, for a deceleration or
acceleration *a*. So a fixed time per station can't be right for a tram and an ICE at once.

### 4. Only compare trains of the same kind (measured on one example)

`maxSaving` contains a third of the hop's travel time. It is needed because fast trains are compared with regional ones.
But it also hides real lines. Bamberg – Erfurt takes 40 to 41 minutes non-stop, and 54 to 57 with a stop at Coburg. No
single stop costs 14 minutes, so the non-stop trains bypass Coburg. The current limit allows almost 18 minutes.

So each line section needs a minimum running time per **train class**, at least one for long-distance and one for regional
trains. Within a class, the limits can be tight.

### 5. Fast trains tell about the track, medians mix things up (measured)

- For hops of long-distance trains in Germany, 79 % of the trip days are at most 10 % (plus a minute) slower than the
  fastest trains, but 7 % are more than 25 % slower. The fast end is well-defined, the slow end is not. So use a low
  quantile over all weeks instead of the median. A closure then doesn't distort the value for a line section.
- Two peaks in the travel times of a hop mean two paths. Stuttgart – Ulm has one at 43 minutes and one at 56 to 59, with
  few trips in between. The same route, with the same stops, is in both.
- Speed alone finds the high-speed lines. Of 417 long-distance hops of more than 20 km, 17 average more than 160 km/h as
  the crow flies, and all of these are on lines known for high speed, including Bamberg – Erfurt. A regional path can be
  excluded there without comparing any saving.

### 6. Travel times can't tell where two lines join (argued)

If the lines from A and from B join at a junction J and go on to C, we know the times A–C and B–C. Moving J by *x*
minutes towards C makes both branches longer and the common part shorter, and all times still fit. So only the
*difference* of the branches is known. The position has to come from outside: from coordinates, from a human, or from
another data source.

## Insights about evidence we don't use yet

### 7. Other trains testify (measured)

Two trains on the same track can't pass each other, except where one of them waits. So if a fast train overtakes a
regional train that never stands still for long, they weren't on the same track. Regional trains from Stuttgart to Ulm
or back, along the old line via Göppingen:

| Overtaken by | Regional runs | of them standing at least 4 minutes on the way |
|---|---|---|
| no long-distance train | 678 | 25 % |
| only fast ones (less than 49 minutes) | 1,970 | 28 % |
| only slow ones | 458 | **96 %** |
| both | 483 | 93 % |

So the fast trains take the high-speed line and the slow ones the old line. That is what we suspected from the travel
times, but now confirmed by independent evidence.

- An overtaking can **rule out** a path (nobody waited), or **support** one (somebody waited at the right time).
- If it supports one, it also tells **when the fast train passed**: while the other one was standing. That is just what
  the graphical timetables need.
- It also shows separate tracks: of the 2,488 regional runs overtaken between Augsburg and München-Pasing, 1 % stood that
  long. This line has [four tracks](https://en.wikipedia.org/wiki/Munich%E2%80%93Augsburg_railway).
- It is a second opinion, not a replacement. On a Tuesday, 18 to 28 % of the long-distance hop runs, depending on their
  length, overtake a regional train that runs all the way from A to B. Trains that share only a part of it would add more.
- It doesn't prove a path by itself where most regional trains wait anyway: between Hanau and Fulda, 79 % of those that
  are not overtaken stand as long. The time of the wait has to match.

In the same way, two trains in opposite directions that **meet between two stations** prove at least two tracks, or two
lines. On one Tuesday, this happens on 626 of 1,293 hops with enough traffic. The other 667 prove nothing: in a regular
timetable, trains may always meet in the same place.

### 8. The data already states some of the paths (measured)

- **Operational stops:** `stop_times` has stops where nobody may get on or off (`pickup_type` and `drop_off_type` are 1).
  Leaving out the first and last stops of trips, 1,321 long-distance trips have 2,107 of them, and 1,770 other trips
  1,954. Many have no standing time, so they simply say that the train *passes* here. Night train 43N names Mannheim,
  Mainz and Koblenz this way, and some trains of RE2 and RE42 name the stations of a diversion through Essen. The pipeline
  treats them like normal stops, so 17 stations only seem to be served by long-distance trains.
- **Standing time shows reversals:** a train that changes direction needs time. In Frankfurt Hbf, Stuttgart Hbf and
  Leipzig Hbf, at most 1 % of the long-distance trains passing through stand for 3 minutes or less. In the 42 other
  stations with many such trains, it is 14 to 100 %. So a short stop rules out a path that would need a reversal.
- **Train numbers:** the 8,402 trips of ICE and IC types have only 1,128 different numbers (`trip_short_name`). So we can
  join the trips of one train on different days, and see its usual path and the exceptions. But on 28 % of the days of a
  number, several trips have it. I haven't looked into the reasons.
- **Shapes:** every trip but 68 has a `shape_id`, but `filterRail` leaves out the table `shapes.txt`. The shape hardly ever
  differs between trips with the same stations, also not between fast and slow trips Stuttgart – Ulm. So it can't decide
  between paths. But if it follows the track, it is a candidate and gives us lengths. I couldn't check this, because the
  raw data isn't in the repository.
- **Platforms:** about half of the stops have a platform code, but some large stations have none, such as Hannover,
  Frankfurt and Hamburg. It might show which line a train comes from (untested).

## Insights about the network

### 9. "Too fast" means that there is a bypass somewhere, not that there is track from A to B (argued)

Today, a hop that is too fast for all hop chains becomes a line section from A to B. But the fast part may be anywhere in
between, and usually it begins and ends at a junction, not at a station. The line around Coburg, for example, is linked
with the town by [two connecting curves](https://en.wikipedia.org/wiki/Nuremberg%E2%80%93Erfurt_high-speed_railway).

So one **bypass** explains many hops: all those that are too fast by about the same time, over the same part of the
network. Look for the few bypasses that explain all of them, instead of making a new line section for each hop.

### 10. One network could be enough (untested)

The trial in [NetworkMerging.md](NetworkMerging.md), "Findings of a trial" found that pathing long-distance trips directly
in the full network leaves too many choices. I think the abstract network makes up for three weaknesses that can be fixed
directly:

- the ranking by the closest travel time (insight 2),
- regional travel times applied to long-distance trains (insights 3 and 4), and
- not knowing which lines long-distance trains use. A preference for line sections on which they *stop* does the same.

Then there would be no abstract line sections, no mapping, no replacement of paths and no second set of manual decisions.
The long-distance view would remain, as a pure view. The hidden-stop test can decide this before any code is thrown away.

### 11. There are two scales of doubt (measured, with a disappointing result)

With the current limits, 461 of 751 long-distance hops have several possible paths, or 51 % of the trip days. But for only
16 % of the trip days do the paths part and join again at least 40 km apart. The rest are choices *within* a city region,
such as Duisburg – Düsseldorf or Hanau – Frankfurt.

- **Corridor choices** ("via Göppingen or the high-speed line?") matter for the network view and for all passing times.
- **Hub choices** ("which way through Frankfurt?") matter only locally. They shouldn't hide the others in the reports.

I had hoped that all doubts would come down to a few dozen corridor choices, each to be decided once. That isn't so with
the current candidates: they have 614 different pairs of places where paths part and join. Many of these are absurd
detours, so it may look better with tighter limits. That has to be tried.

### 12. A path belongs to a train on a day (argued)

A closure moves a train to another path for some weeks. The line still exists, and the *usual* path of the train stays the
same. So these are three separate facts: the line, the period in which it is closed, and the diversion.

### 13. Most of the network doesn't have to be derived at all

It is public, see "Other data sources". With it, the question changes from "which line sections exist?" to "which of
them does this train use?". The first question then only remains as a check. Most insights above are about the second
question, so they are useful either way.

## Concepts

Names are proposals. The last column has the relation to the terms of today, and alternatives that I considered.

**What the timetable says**

| Term | Meaning | Today, and alternatives |
|---|---|---|
| **train** | What runs under one train number, over all days. It has a **usual path**, and **diversions** on some days. | New. Today, there are only trips and trip groups. |
| **passing** | A trip goes through a station without serving it. It is *declared* if the data says so (operational stops), else *estimated*. | Today, declared passings count as stops. |
| **witness** | A trip that stops at C on its way from A to B. It testifies that C is on a path from A to B. | "Hop chain that fills the hop". Alternative: testimony. |
| **encounter** | Two trips that must have met on their way: an **overtaking** or a **meeting** in opposite directions. | New. Alternative: conflict, but most encounters are none. |

**Time**

| Term | Meaning | Today, and alternatives |
|---|---|---|
| **train class** | Trains that are about equally fast on the same track. To start with: long-distance and regional. | New. Alternatives: pace, performance. |
| **minimum running time** | The least time that a train class needs for a line section without stopping. | Instead of the median. Established term. |
| **stop cost** | The time that a stop adds, including standing. It depends on the speed. | "Saving per station". |
| **slack** | What remains of the travel time of a hop. Never negative, and usually small. | "Fit" combines slack and errors of the estimate. |

**Infrastructure**

| Term | Meaning | Today, and alternatives |
|---|---|---|
| **witnessed section** | A line section between two stations that some trip serves one after the other, with no witness for a station in between. | "Elementary line section". |
| **bypass** | A line that avoids the stations of another one. We assume one only if hops can't be explained otherwise. | "New parallel section", "long-distance-only line section". Alternative: shortcut. |
| **declared section** | A line section from manual input or another data source. | As the origin "manual". |
| **corridor** | Two or more lines between the same two nodes, among which trains really choose: Stuttgart – Ulm. | New. |
| **track group** | Tracks of a line on which trains can't pass each other. Four-track lines and S-Bahn lines beside a main line have two. | New. It decides which encounters mean something. |
| **continuation** | A pair of line sections at a node that trains can run through without reversing. | "Directions connected at a junction". The standard RailTopoModel calls it [navigability](https://wiki.railtopomodel.org/wiki/Topological_network_structure). |

**Reasoning**

| Term | Meaning | Today, and alternatives |
|---|---|---|
| **ruled out** | Said of a candidate: the hop is too fast for it, an encounter contradicts it, or it needs a reversal that the train has no time for. | Only "too fast". |
| **explanation** | The path of a hop with its slack and the evidence for it. | "Path of a hop". Alternatives: account, reading. |
| **unexplained hop** | A hop with all candidates ruled out. Something is missing in the network. | "Too fast for all candidates". |
| **question** | What we ask a human: several explanations are left, or none. Asked once per corridor, not once per hop and route. | "Doubt". |

The separation into two layers, what the timetable links and what the track links, is common practice. The European
standard Transmodel separates service links from infrastructure links and
[projects one onto the other](https://transmodel-cen.eu/wp-content/uploads/2024/05/TUTORIAL_Part6_v2.2-1.pdf).

## Breaking down the task

Each step answers one question and has a result that can be checked on its own. The order is from certain to uncertain.

| Step | Question | Result | How to check it |
|---|---|---|---|
| 1. **Train runs** | What does the timetable say about each train? | Trips with stops and declared passings, joined to trains, with usual and unusual days | Look at single trains |
| 2. **Witnessed network** | Which stations are neighbours? | One network from *all* trips, regional and long-distance. No travel time is needed. | Neighbours that are far apart have few witnesses |
| 3. **Known network** | What do we know from elsewhere? | The same, plus junctions, bypasses and closures from manual input or other data | Mistakes in the input |
| 4. **Running times** | How fast can each train class run there? | Length and minimum running time per line section and train class | Average speeds are plausible |
| 5. **Candidates** | Which paths are possible at all? | For each hop, the candidates that are not ruled out | Hidden-stop test: the right path must be among them |
| 6. **Bypasses** | What is missing? | Few bypasses that explain the unexplained hops. Step 5 is then repeated once. | Compare with the high-speed lines that we know |
| 7. **Explanations** | Which path is the most likely? | One path per train and period, with evidence and certainty | Hidden-stop test, known paths |
| 8. **Contradictions** | Does the whole timetable fit together? | Overtakings where nobody waits, and other questions for the human | Their number falls over time |
| 9. **Passing times** | When does each train pass each station? | The operational timetable. Encounters give fixed points. | No two trains on the same track at once |

- Steps 2 to 4 are only about the **network**, steps 5 to 8 only about the **paths**. Step 6 is the only place where a path
  can add to the network.
- Steps 5 and 7 separate what is *impossible* from what is *unlikely*. Today, the fit does both.
- Step 2 no longer needs a decision per hop. What is a clear case today comes from witnesses, and what isn't moves to step 6.

## Manual hints that would help

In the order of their expected value:

1. **Known paths:** a list of trains and the stations that they really pass, such as "Fulda – Eisenach via Bebra". These
   are no input for the algorithm, but its tests. Many are already in [Todo.md](Todo.md), as "Done when".
2. **Junctions and bypasses.** There are not many high-speed lines, and insight 5 finds them. The format planned in
   [LongDistanceNetwork.md](LongDistanceNetwork.md), "Manually added junctions" can be simpler:
   - No list of hops to replace. Subnetworks are added in step 3, before any bypass is assumed. So the hops
     Leipzig – Erfurt and Halle – Erfurt are explained by the junction Planena, and nothing needs replacing.
   - Continuations by naming the **stem** and the **branches** of a fork: trains run between the stem and each branch, but
     not from branch to branch. Three forks make a triangle.
   - Lengths only as an option. Coordinates give a good first estimate, and we don't have to measure anything.
   ```json5
   {
     // The names of stations are declared with their IDs, as planned.
     junctions: { Planena: { at: "lat, lon", stem: "Erfurt", branches: ["Halle", "Leipzig"] } },
   }
   ```
3. **Track groups:** which lines or tracks only the S-Bahn uses. This keeps other trains out of the S-Bahn tunnels, and
   makes encounters there meaningless instead of misleading.
4. **Closures:** line, first and last day. Most can be suggested automatically, from line sections without trips in some
   weeks.
5. **Paths per corridor:** "between Stuttgart and Ulm, trains that take more than 48 minutes run via Göppingen". One row
   for all routes, all longer hops and both directions. It needs a travel time limit, which the format of today lacks.
6. **Missing lines** where our data has no witness, such as Ingolstadt – Kinding – Allersberg – Nürnberg.

## Measuring quality

Today, there is no number that says whether a change makes the result better. I would start with this, before any new
algorithm:

- **Hidden-stop test:** as above, also with the stops of RE trains hidden. It needs no manual work.
- **Known paths:** the share that is right. A small list, but it has the hard cases.
- **Contradictions:** the number of overtakings where nobody waits.
- **Slack:** the share of trip days with a large one. It should be rare, and concentrated in weeks with closures.
- **Bypasses:** their number, and how many hops each of them explains.

## Other data sources

I couldn't open these sources from my environment, except those on GitHub. What I say about the others is from search
results, so please check it before relying on it. Older links to DB's data often lead nowhere: its
[open data portal](https://data.deutschebahn.com/opendata) says that the data moved to Mobilithek and GovData in 2024.

| Source | What it has | To be checked |
|---|---|---|
| **`shapes.txt`** of our own data | A geometry for nearly every trip | Whether rail shapes follow the track or are straight lines between stops. This is the cheapest check of all. |
| **[Streckennetz der DB InfraGO](https://gdk.gdi-de.org/geonetwork/srv/api/records/55134453-193d-47ea-9b20-0f7016702c91)** (the operator of most German lines) | Axes of all lines, accurate to about 5 m, and [operational points](https://sg.geodatenzentrum.de/public/gdz/dokumentation/deu/streckedb.pdf) (stations, junctions and others) with their kilometre. Open data, CC BY 4.0. | Number of tracks and speed: [a mail of 2017](https://lists.openrailwaymap.org/archives/openrailwaymap/2017-May/000572.html) says that both are included. [Lines of other operators are not](https://gdz.bkg.bund.de/index.php/default/streckennetz-db-netz-ag-streckedb.html). |
| **[RINF](https://www.era.europa.eu/domains/registers/rinf_en)**, the EU's register of railway infrastructure | The closest to our model: operational points with type and position, and sections of line between them with length and national line number. Each track has a maximum speed, so tracks can be counted. The [queries of an open-source project](https://github.com/Matdata-eu/rinf-routebook/tree/main/packages/rinf-client/queries) show how to get all of this. There is also a [dump](https://zenodo.org/records/16413403/latest). | How complete Germany is. There is only [one maximum speed per track](https://github.com/Matdata-eu/rinf-routebook#known-data-gaps). |
| **OpenStreetMap** | Tracks with geometry and [`maxspeed`](https://wiki.openstreetmap.org/wiki/Key:maxspeed), the [number of tracks](https://wiki.openstreetmap.org/wiki/Key:passenger_lines) of a line, and [line numbers](https://wiki.openstreetmap.org/wiki/Tag:route%3Dtracks). It covers all operators and neighbouring countries. | How complete the number of tracks is. It has single tracks, so it takes work to get lines from it. The licence ODbL has conditions for derived databases. |
| **[pfaedle](https://github.com/ad-freiburg/pfaedle)**, a tool of the University of Freiburg | Finds the paths of GTFS trips in OpenStreetMap, also for rail. A quick way to get candidates and a second opinion. | Its default ignores the times of the timetable. An option compares them, but [penalizes faster and slower alike](https://github.com/ad-freiburg/pfaedle/blob/master/src/pfaedle/router/Weights.cpp), see insight 2. |

My recommendation is to try RINF first: it has the right level of detail, and its sections of line between operational
points are nearly our line sections and nodes, including the junctions that we would have to add by hand. The main work
would be to match its operational points with our stations, by position and name.

Such data doesn't replace the timetable. It has lines without passenger trains, and it doesn't know which path a train
takes. And even if we want to keep deriving the network from the timetable, it is the best way to check the result.

## What would change

| Today | Proposal |
|---|---|
| Two networks, then a mapping and a merge | One network with two train classes. The long-distance view stays. |
| Each hop: line section or not? | Witnesses first, then few bypasses for what is left |
| Closest travel time | Fastest path that isn't ruled out |
| Medians | Minimum running times per train class |
| Each hop on its own | Other trains and the whole trip count as evidence |
| Decisions per network, hop and route | Decisions per corridor |

What stays: the pre-processing, the stations and their IDs, line sections and lines, the idea of candidates and of "too
fast", the comparison week by week, and the way in which reports and manual decisions work together.

## Suggested next steps

Each of them is useful even if the rest of this proposal is rejected:

1. Look at `shapes.txt`, and at RINF for a known area such as Frankfurt – Mannheim. This decides how much of the network
   has to be derived at all.
2. Build the hidden-stop test and the list of known paths, and measure the current pipeline with them.
3. Treat operational stops as declared passings.
4. Change the ranking (increment 1a in [Todo.md](Todo.md)) to the fastest path that isn't ruled out, with travel times per
   train class, and measure again.
5. Compare one network with two, by the same measures. Then decide about the merging.

Open questions:

- Is a train that reverses, such as in Frankfurt Hbf, one path or two? For ruling out paths, two seem simpler.
- How fine should train classes be? An IC and an ICE differ on a high-speed line, but hardly elsewhere.
- Should line sections without witnesses, known only from another data source, be shown in the network?
