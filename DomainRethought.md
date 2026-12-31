# Domain rethought

A fresh look at how to get from the published timetable to the network and the paths of the trips. This is a proposal to
discuss. Nothing here is decided or implemented, and [Domain.md](Domain.md) stays valid until it is.

Each insight says how sure it is: **measured** in our data, **argued** from how railways work, or **untested**. The
formulas are in "How it was measured" at the end, and the scripts in [experiments/](experiments/ReadMe.md). If one of
the measurements becomes the basis of a decision, it should get a step in the pipeline first.

## The idea in short

The timetable is the **evidence**. The network and the paths are our **explanation** of it. A good explanation

- accounts for every hop of every trip,
- contradicts nothing that we know, also not what *other* trains tell us, and
- invents as little track as possible.

Today, each hop is judged on its own: is it a line section, and which path has the closest travel time? I propose to
turn this around: explain the hops one after the other, from the shortest to the longest, each by what is already known.
Only a hop that is too fast for every such explanation adds a line section. A human is asked where several explanations
remain.

The problem is known in research. Annegret Liebers studied it together with the German railway company in her
dissertation [Analyzing Train Time Table
Graphs](https://kops.uni-konstanz.de/entities/publication/76782ba2-7f5f-43cf-ab6d-197495809abc) (2001): does an edge of
the time table graph stand for real track, or do its trains pass other stations? Her version, which looks at the
structure of the graph, is NP-complete (no fast exact algorithm is known), and her heuristic gets [80 % of the edges
right](https://www.researchgate.net/publication/30012711_Analyzing_Train_Time_Table_Graphs). (I only know the
abstracts.) So the structure alone isn't enough. But we have more: times, coordinates and the other trains.

## Insights about travel time

### 1. Travel time is a sum of three parts, and only one of them is about the path

> travel time = **minimum running time** + **stop cost** + **slack**

- The *minimum running time* depends on the path and on the kind of train.
- The *stop cost* is what a stop adds: braking, standing and accelerating.
- The *slack* is everything else: reserves, waiting for other trains, construction sites. It is never negative.

Railway literature makes the same distinction, with "recovery time" and "scheduled waiting time" as kinds of slack. The
reserves alone are typically [3 to 7 %](https://www.nationalacademies.org/read/29463/chapter/3) of the running time.

As slack is never negative, **travel time is one-sided evidence**: a train that is too fast for a path has proven that
it didn't take it. A train that is slow has proven nothing. The current documents say this too, but the ranking of the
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
- The network matters more than the rule: with the one built below, the share rises to 91.4 % and 81.8 %, see "Which
  hops are line sections?".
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

So each line section needs a minimum running time per **train class**, at least one for long-distance and one for
regional trains. Within a class, the limits can be tight.

### 5. Fast trains tell about the track, medians mix things up (measured)

- For hops of long-distance trains in Germany, 79 % of the trip days are at most 10 % (plus a minute) slower than the
  fastest trains, but 7 % are more than 25 % slower. The fast end is well-defined, the slow end is not. So use a low
  quantile over all weeks instead of the median. A closure then doesn't distort the value for a line section.
- Two peaks in the travel times of a hop mean two paths. Stuttgart – Ulm has one at 43 minutes and one at 56 to 59, with
  few trips in between. The same route, with the same stops, is in both.
- Speed alone finds high-speed lines. Of 417 long-distance hops of more than 20 km, 17 average more than 160 km/h as
  the crow flies. 16 of these are on lines known for high speed, including Bamberg – Erfurt. A regional path can be
  excluded there without comparing any saving.
- The 17th is an error in the data: three night train trips take 24 minutes for the 104 km from Singen to Offenburg,
  others 66 or 92. So a single fast trip proves nothing. It takes several, and a check for impossible speeds.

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
- It also shows separate tracks: of the 2,488 regional runs overtaken between Augsburg and München-Pasing, 1 % stood
  that long. This line has [four tracks](https://en.wikipedia.org/wiki/Munich%E2%80%93Augsburg_railway).
- It is a second opinion, not a replacement. On a Tuesday, 18 to 28 % of the long-distance hop runs, depending on their
  length, overtake a regional train that runs all the way from A to B. Trains that share only a part of it would add
  more.
- It doesn't prove a path by itself where most regional trains wait anyway: between Hanau and Fulda, 79 % of those that
  are not overtaken stand as long. The time of the wait has to match.

In the same way, two trains in opposite directions that **meet between two stations** prove at least two tracks, or two
lines. On one Tuesday, this happens on 626 of 1,293 hops with enough traffic. The other 667 prove nothing: in a regular
timetable, trains may always meet in the same place.

### 8. The data already states some of the paths (measured)

- **Operational stops:** `stop_times` has stops where nobody may get on or off (`pickup_type` and `drop_off_type` are
  1). Leaving out the first and last stops of trips, 1,321 long-distance trips have 2,107 of them, and 1,770 other trips
  1,954. Many have no standing time, so they simply say that the train *passes* here. Night train 43N names Mannheim,
  Mainz and Koblenz this way, and some trains of RE2 and RE42 name the stations of a diversion through Essen. The
  pipeline treats them like normal stops, so 17 stations only seem to be served by long-distance trains.
- **Standing time shows reversals:** a train that changes direction needs time. In Frankfurt Hbf, Stuttgart Hbf and
  Leipzig Hbf, at most 1 % of the long-distance trains passing through stand for 3 minutes or less. In the 42 other
  stations with many such trains, it is 14 to 100 %. So a short stop rules out a path that would need a reversal.
- **Train numbers:** the 8,402 trips of ICE and IC types have only 1,128 different numbers (`trip_short_name`). So we
  can join the trips of one train on different days, and see its usual path and the exceptions. But on 28 % of the days
  of a number, several trips have it. I haven't looked into the reasons.
- **Shapes:** every trip but 68 has a `shape_id`, but `filterRail` leaves out the table `shapes.txt`. The shape hardly
  ever differs between trips with the same stations, also not between fast and slow trips Stuttgart – Ulm. So it can't
  decide between paths. But if it follows the track, it is a candidate and gives us lengths. I couldn't check this,
  because the raw data isn't in the repository.
- **Platforms:** about half of the stops have a platform code, but some large stations have none, such as Hannover,
  Frankfurt and Hamburg. It might show which line a train comes from (untested).

## Insights about the network

### 9. "Too fast" means that there is a bypass somewhere, not that there is track from A to B (argued)

Today, a hop that is too fast for all hop chains becomes a line section from A to B. But the fast part may be anywhere
in between, and usually it begins and ends at a junction, not at a station. The line around Coburg, for example, is
linked with the town by [two connecting
curves](https://en.wikipedia.org/wiki/Nuremberg%E2%80%93Erfurt_high-speed_railway).

So one **bypass** explains many hops: all those that are too fast by about the same time, over the same part of the
network. Look for the few bypasses that explain all of them, instead of making a new line section for each hop.

### 10. One network could be enough (first test is promising)

The trial in [NetworkMerging.md](NetworkMerging.md), "Findings of a trial" found that pathing long-distance trips
directly in the full network leaves too many choices. I think the abstract network makes up for three weaknesses that
can be fixed directly:

- the ranking by the closest travel time (insight 2),
- regional travel times applied to long-distance trains (insights 3 and 4), and
- not knowing which lines long-distance trains use. A preference for line sections on which they *stop* does the same.

Then there would be no abstract line sections, no mapping, no replacement of paths and no second set of manual
decisions. The long-distance view would remain, as a pure view. See "Which hops are line sections?" for a first test.

### 11. There are two scales of doubt (measured, with a disappointing result)

With the current limits, 461 of 751 long-distance hops have several possible paths, or 51 % of the trip days. But for
only 16 % of the trip days do the paths part and join again at least 40 km apart. The rest are choices *within* a city
region, such as Duisburg – Düsseldorf or Hanau – Frankfurt.

- **Corridor choices** ("via Göppingen or the high-speed line?") matter for the network view and for all passing times.
- **Hub choices** ("which way through Frankfurt?") matter only locally. They shouldn't hide the others in the reports.

I had hoped that all doubts would come down to a few dozen corridor choices, each to be decided once. That isn't so with
the current candidates: they have 614 different pairs of places where paths part and join. Many of these are absurd
detours, so it may look better with tighter limits. That has to be tried.

### 12. A path belongs to a train on a day (argued)

A closure moves a train to another path for some weeks. The line still exists, and the *usual* path of the train stays
the same. So these are three separate facts: the line, the period in which it is closed, and the diversion.

### 13. Most of the network doesn't have to be derived at all

It is public, see "Other data sources". With it, the question changes from "which line sections exist?" to "which of
them does this train use?". The first question then only remains as a check. Most insights above are about the second
question, so they are useful either way.

## Which hops are line sections?

This was the weakest part of the first version of this proposal, so it has a section of its own.

### Witnesses alone can't tell (measured)

A hop from A to B can be two things: a line section without stations, or a **skipping hop** of a train that passes them.
I had proposed to decide this by witnesses alone, without travel times: it is a line section if no single trip stops
somewhere between A and B. That is wrong in both directions:

- **It keeps fake line sections.** Some hops skip a whole region, and no single trip stops all along the way. Without a
  witness, there are 42 hops of 20 km or more within Germany. A path put together from other hops explains 20 of them.
  The longest is Koblenz – München Ost with 382 km. Kassel – Erfurt and Hamburg-Harburg – Osnabrück are others.
- **It loses most bypasses.** A single slow train on the old line is enough to refute one. Kassel – Fulda,
  Halle – Erfurt and Göttingen – Hannover all disappear. Of 16 hops on high-speed lines that I checked, 4 remain.
- **The bypasses that it keeps look just like the fakes.** Fulda – Würzburg has no witness either.

The mistake is to take *no witness* as evidence for a line section. It is only a lack of evidence against one. The real
evidence is that the hop is **too fast for every other path**, and such a path may use the hops of several trips. The
abstract network does this in a roundabout way: when its line sections are mapped to regional paths, the fakes are
explained.

### From the shortest hop to the longest (measured)

[NetworkMerging.md](NetworkMerging.md), "Why we still derive two networks" mentions an idea that wasn't tried. I tried
it, with *all* trips in one network:

> Take the hops from the fastest to the slowest. For each, find the fastest path through the line sections that exist so
> far. If the hop is too fast for it, or if there is no path, the hop becomes a line section. Else the path explains it.

| Rule | Line sections | of 20 km or more, in Germany | of these, explained by the others | only long-distance, in Germany | High-speed hops that are a line section |
|---|---|---|---|---|---|
| no witness (my first proposal) | 7,232 | 42 | 20 | 22 | 4 of 16 |
| no witness, except those that the hop is too fast for | 7,276 | 53 | 25 | 32 | 10 of 16 |
| shortest first, medians | 7,207 | 31 | 1 | 15 | 9 of 16 |
| **shortest first, fast times** | 7,197 | 28 | 0 | 12 | 8 of 16 |
| **the same, limits for each line section** | 7,207 | 33 | 5 | 17 | 13 of 16 |

The second row is close to what the pipeline does now, but not the same. In the last column, more isn't always better:
some of the 16 hops are rightly explained by others, such as Stuttgart – Ulm via Wendlingen and Merklingen.

What I see in the fourth row:

- **Only 12 long-distance-only line sections in Germany remain, and I recognize all of them as real track:**
  Göttingen – Kassel, Kassel – Fulda, Fulda – Würzburg, Halle – Erfurt, Coburg – Erfurt, Siegburg – Montabaur,
  Montabaur – Limburg Süd, Limburg Süd – Frankfurt Flughafen, and Flensburg – Flensburg [Grenze]. The other three use
  connecting curves: Göttingen – Hildesheim ([Hildesheim loop](https://en.wikipedia.org/wiki/Hildesheim_loop)), and
  Stuttgart – Bruchsal and Vaihingen – Mannheim ([Rollenberg
  junction](https://en.wikipedia.org/wiki/Bruchsal_Rollenberg_junction)).
- It needs no abstract network, no manual input and no decisions per hop.
- It agrees with today's regional network: 6,867 of the 6,953 line sections there are found. Many of the 86 others are
  short ones beside a line with more stops, such as Bochum – Dortmund and Frankfurt Hbf – Frankfurt Süd. There the
  S-Bahn has tracks of its own, but the hop isn't fast enough to prove it. That is a question for track groups.

And the remaining errors have **one common cause**. Five of the 16 high-speed hops are explained by a path that partly
uses an old line: Göttingen – Hannover, Stuttgart – Mannheim, Bamberg – Erfurt, Leipzig – Erfurt and
[Wiesbaden – Limburg Süd](https://en.wikipedia.org/wiki/Breckenheim%E2%80%93Wiesbaden_railway). Each path has a line
section where only long-distance trains run, so nothing can be saved there. But the limits only look at the path as a
whole. Göttingen – Hannover takes 32 minutes, and Göttingen – Hildesheim alone 27. This would leave 5 minutes for the
other 34 km.

If the limits only apply to the other line sections (last row), four of the five are right. Leipzig – Erfurt still runs
via Halle, because its real path joins the line from Halle at a junction (Planena) that the network doesn't have. And
there is a new error: Siegburg – Frankfurt Flughafen becomes a line section, though it is explained by the stops
Montabaur and Limburg. I allowed 90 s per stop, which is too little for a train at 300 km/h. That is insight 3 again. I
didn't tune this any further, as 16 cases are too few for that.

### Paths are better, too (measured)

The hidden-stop test with 5 candidates by travel time, on different networks:

| Network | Closest time (as now) | Fastest, not too fast | Fastest, ignoring the time | *Any candidate* |
|---|---|---|---|---|
| regional network of today | 80.5 / 64.4 % | 84.8 / 71.2 % | 84.6 / 71.2 % | *94.5 / 85.0 %* |
| shortest first, fast times | 79.4 / 61.3 % | 89.3 / 77.9 % | 90.5 / 78.9 % | *98.4 / 92.3 %* |
| the same, limits for each line section | 80.4 / 62.5 % | 90.3 / 78.7 % | **91.4 / 81.8 %** | *98.4 / 91.5 %* |
| for comparison: the second row without the line sections that only long-distance trains use | 75.9 / 55.3 % | 84.7 / 70.4 % | 85.1 / 71.9 % | *96.0 / 88.2 %* |

The first number is for 1 hidden stop, the second for 2. The last row shows that the gain comes from the high-speed
lines.

### What this doesn't show

- **It isn't a comparison with the current plan.** That is a merged network which doesn't exist yet, and I haven't put
  the abstract network through the same test.
- The network is built from the same trips as those that are tested. So it knows that some bypasses begin and end at the
  hidden stops, which may be part of the gain.
- I chose the 16 high-speed hops from memory, and the rule in the last row *after* seeing the errors.
- "Of these, explained by the others" is almost zero by construction for "shortest first". The list of the 12 line
  sections is the better evidence.
- Ignoring the travel time is still the best rule for paths. So the limits also rule out some right paths, while they
  let wrong ones pass. "Too fast" is the next thing to improve.
- A wrong short line section can attract longer hops. I didn't look for examples.

## Concepts

Names are proposals. The last column has the relation to the terms of today, and alternatives that I considered.

**What the timetable says**

| Term | Meaning | Today, and alternatives |
|---|---|---|
| **train** | What runs under one train number, over all days. It has a **usual path**, and **diversions** on some days. | New. Today, there are only trips and trip groups. |
| **passing** | A trip goes through a station without serving it. It is *declared* if the data says so (operational stops), else *estimated*. | Today, declared passings count as stops. |
| **witness** | A trip that stops at C on its way from A to B. It testifies that C is on *a* path from A to B, but not that other trains take this one. | "Hop chain that fills the hop". Alternative: testimony. |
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
| **line section** | A hop that is too fast for every path made of shorter hops, or a declared section. | As today, but with a reason for each. Before, I proposed "witnessed section", which was wrong, see "Which hops are line sections?". |
| **skipping hop** | A hop that is explained by a path with stations in between. Taken for a line section, it would be a fake one. | "Hop with a path of its own". Liebers calls such edges shortcuts. |
| **bypass** | A line that avoids the stations of another one. We assume one only if hops can't be explained otherwise. | "New parallel section", "long-distance-only line section". |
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

### Three unknowns that depend on each other

An earlier version of this section had nine steps in a row, and said that some are "only about the network" and others
"only about the paths". That was wrong. The task has three unknowns, and each needs the others:

| Unknown | What we need to find it |
|---|---|
| **Network:** which line sections exist | the *paths*: a line section is missing where no path explains a hop. And the *running times*, to see that. |
| **Paths:** which line sections a trip uses | the *network*, to have candidates, and the *running times*, to rule some out. |
| **Running times:** how fast each train class can run on each line section | the *paths*: only they tell which trains ran there. |

This is a circle. No order of steps can solve one unknown and then go on to the next. So every solution has to **cut the
circle somewhere**. Where to cut is the strategic decision, and most details follow from it.

### Where to cut

| Cut | What it means | For | Against |
|---|---|---|---|
| **A. Declare the network** | It comes from another data source. Only paths and running times remain. | Has junctions, lengths, and maybe tracks and speeds. | Stations must be matched. We don't know yet how complete the data is. |
| **B. Shortest hop first** | A hop only depends on shorter ones, which are already explained. So all three unknowns grow together. | One pass, and a reason for each line section. Tested above. | An error in a short hop is passed on. Can't find junctions between stations. |
| **C. Two networks** (the current plan) | First the network of the regional trains, whose hops are short. Long-distance trains get their own, then both are merged. | The train classes never mix. | Two derivations and a mapping, each with its own doubts and decisions. |
| **D. Repeat until nothing changes** | Start with a guess, and improve each unknown with the others. | Can correct early errors. | Can also confirm them. It is hard to see why something is in the result. |

My recommendation is **B, and A wherever we have data**: declared line sections simply exist before the first hop is
explained. So we don't have to choose between A and B at the start. C remains as the baseline to compare with. D only
happens through the human: an answer becomes declared input, and the pass starts again from the beginning.

### The steps with this cut

| Step | Question | Result | Decides about | How to check it |
|---|---|---|---|---|
| 1. **Evidence** | What does the timetable say? | The hops with their trains, days and travel times, declared passings, and errors in the data | none of the three | Look at single trains; no impossible speeds |
| 2. **Known network** | What do we know from elsewhere? | Junctions, declared line sections and continuations, closures, known paths | network, some paths | Mistakes in the input |
| 3. **Explaining the hops** | What is the simplest explanation of each hop, from the shortest to the longest? | For each hop a path, or a new line section. For each line section, the running times per train class. | **all three** | Hidden-stop test, list of the bypasses, high-speed hops |
| 4. **Whole trains** | Do the explanations fit together? | Contradictions: overtakings where nobody waits, reversals without the time for them, unusual paths of a train | none, but it can refute any of them | Their number falls over time |
| 5. **Questions** | What can only a human decide? | Few questions, each for a whole corridor. The answers go into step 2, and step 3 starts again. | what step 2 decides | Number of questions |
| 6. **Passing times** | When does each train pass each station? | The operational timetable. Encounters give fixed points. | none, it only uses them | No two trains on the same track at once |

Step 3 is the core. It is one step on purpose: within it, each hop goes through the same four questions, which can be
tested on their own.

1. **Candidates:** which paths are there through the line sections so far?
2. **Ruling out:** which of them is the hop too fast for, or excluded by other evidence?
3. **Choice:** which is the most likely of the rest? If none is left, the hop becomes a line section.
4. **Learning:** what does the hop tell about the running times on its path?

What I still can't explain well:

- **Learning** is the least clear part. In my test, a line section keeps the time of the hop that made it. How a long
  hop should improve the times of the line sections on its path is open.
- Step 3 explains hops, but **some evidence is about whole trips**, such as a reversal or the usual path of a train. It
  comes only in step 4, though it could already rule out candidates in step 3.
- A **closure** changes which line sections exist on a day. The test ignores this and takes all weeks together.
- A bypass often begins and ends at a junction, see insight 9. This cut only finds hops between stations, so the
  junctions must be declared, or found in another way.

## Manual hints that would help

In the order of their expected value:

1. **Known paths:** a list of trains and the stations that they really pass, such as "Fulda – Eisenach via Bebra". These
   are no input for the algorithm, but its tests. Many are already in [Todo.md](Todo.md), as "Done when".
2. **Junctions and bypasses.** There are not many high-speed lines, and insight 5 finds them. The format planned in
   [LongDistanceNetwork.md](LongDistanceNetwork.md), "Manually added junctions" can be simpler:
   - No list of hops to replace. Subnetworks are added in step 2, before any hop is explained. So the hops
     Leipzig – Erfurt and Halle – Erfurt are explained by the junction Planena, and nothing needs replacing.
   - Continuations by naming the **stem** and the **branches** of a fork: trains run between the stem and each branch,
     but not from branch to branch. Three forks make a triangle.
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
| Each hop is compared with single trips that fill it | From the shortest hop to the longest, each is compared with paths made of all shorter hops |
| Closest travel time | Fastest path that isn't ruled out |
| Limits for the path as a whole | Limits for each line section, by who runs there |
| Medians | Minimum running times per train class |
| Each hop on its own | Other trains and the whole trip count as evidence |
| Decisions per network, hop and route | Decisions per corridor |

What stays: the pre-processing, the stations and their IDs, line sections and lines, the idea of candidates and of "too
fast", the comparison week by week, and the way in which reports and manual decisions work together.

## Suggested next steps

Each of them is useful even if the rest of this proposal is rejected:

1. Decide where to cut the circle, see "For the strategy session".
2. Look at `shapes.txt`, and at RINF for a known area such as Frankfurt – Mannheim. This decides how much of the network
   has to be derived at all.
3. Put the abstract network and its paths through the hidden-stop test, and make the list of known paths. Without this,
   we can't say whether one network is better than the current plan.
4. Treat operational stops as declared passings.
5. Change the ranking (increment 1a in [Todo.md](Todo.md)) to the fastest path that isn't ruled out, with travel times
   per train class, and measure again.

Open questions:

- Is a train that reverses, such as in Frankfurt Hbf, one path or two? For ruling out paths, two seem simpler.
- How fine should train classes be? An IC and an ICE differ on a high-speed line, but hardly elsewhere.
- Should line sections without witnesses, known only from another data source, be shown in the network?

## For the strategy session

This is meant as the start for a new session, in which a strategist and a coding agent work together.

### Why strategy fell behind the details

I measured what was easy to measure, and put the insights next to each other as if they were equally important. For none
of them, I wrote down **which decision depends on it**. The breakdown into steps came last and was never tested. One
look at the data would have shown that witnesses alone can't work. So strategy needs the same treatment as the details:
a claim that can fail, a test, and a number.

### Scoreboard

Every experiment should report the same few numbers. So far:

| Measure | Pipeline today | Best result so far |
|---|---|---|
| Hidden stops found, 1 / 2 hidden | not measured. Its ranking on the regional network: 80.5 / 64.4 % | 91.4 / 81.8 % |
| High-speed hops explained by an old line (of 16) | not measured | 1 |
| Superfluous long line sections | not measured | 1 known, the others not checked on a map |
| Known paths that are right | no list yet | no list yet |
| Contradictions, questions to a human | not measured | not measured |

The empty cells matter most: **we don't know yet how good the current pipeline is.**

### Questions, those first that decide about others

| Question | What to try | What would decide it |
|---|---|---|
| 1. Where do we cut the circle? | Paths of the abstract network in the hidden-stop test | B, if it finds clearly more hidden stops than C and needs fewer manual decisions |
| 2. How much do we have to derive? | RINF or OpenStreetMap for one area, such as Frankfurt – Mannheim | Declare the network, if nearly all of our line sections there can be matched automatically |
| 3. Which errors matter? | Ask what the timetable pages need | A wrong corridor shows a train on the wrong page. A wrong way through a hub may not matter at all. This decides what we measure. |
| 4. What does "too fast" mean? | A model of the running time per line section and train class, instead of limits for savings. Cases: Göttingen – Hannover, Bamberg – Erfurt, Siegburg – Frankfurt | Better in the hidden-stop test than ignoring the travel time |
| 5. What do we explain: a hop, a trip or a train? | Join the days of a train by its number, and look how often its path changes | Trains, if this answers more questions than it raises |
| 6. How much can we ask a human? | Count the questions per corridor after step 4 | Robert decides what is acceptable per new timetable |

### How to split the work

- The **strategist** owns the three unknowns, the cut, the scoreboard and the order of the questions. It reads documents
  and results, but no code, and it writes down each decision with its reason in this document.
- The **coding agent** gets one question at a time. *Before* the experiment, both the expected result and what follows
  from either result are written down.
- The coding agent returns the numbers, **the list of the worst cases, and whatever surprised it**. The strategist
  should read these lists, not only the averages. Most of what I corrected in this version showed up in single cases:
  Singen – Offenburg with 260 km/h, Kassel – Fulda without a line section, and Göttingen – Hannover via Hildesheim.
- Regularly, the strategist asks: *what would show that the whole approach is wrong?* For cut B, it could be many wrong
  short line sections, or closures that hide the fast trains for all weeks of the data.

## How it was measured

The scripts are in [experiments/](experiments/ReadMe.md). All of them use the timetable of 2026-11-09, with services
from 2026-10-24 to 2026-12-12, pre-processed like in the pipeline.

### Common definitions

- **Trips:** long-distance ones as in the pipeline: route types 101 to 103, and the `longDistanceAgencies`. *Regional*
  means the trips of the regional network in the tests of networks, but all others in the SQL files.
- **Hop:** two stops in a row, after merging stops at the same station. Its travel time is
  `t = arrival at B − departure at A`.
- **Trip days:** each trip counts as often as it runs.
- **Distance** as the crow flies, with coordinates in radians: `6371 km · √((Δlon · cos(mean lat))² + Δlat²)`. The SQL
  files use `111.2 km · √((Δlon · cos lat)² + Δlat²)` in degrees. The coordinates of a station are the mean of those of
  its stops.
- **In Germany:** the IDs of both stations begin with `de:`.

For a path: `p` is the sum of the travel times of its line sections, and `n` the number of stations in between. The
comparison is that of [NetworkDerivation.md](NetworkDerivation.md), "Comparing a hop with a path", with the values in
`SavingLimits.kt`. In one line each, for the saving `s = p − t` in seconds:

```text
limit(share, perStation, fixed) = min(share · t + perStation · n, p / 2) + fixed

too fast      s > limit(0.33, 180, 90)
rather fast   s > limit(0.15, 120, 60)
fits          s ≥ min(30 · n, p / 2) − 90
rather slow   −s ≤ 0.33 · p + 90
too slow      otherwise
```

The time without stops that the pipeline estimates for a path is `e = max(p / 2, p − 90 · n)`.

### The hidden-stop test

`hiddenStops.mjs`, for insight 2 and "Paths are better, too".

- **Cases:** all runs of 3 or 4 stops in a row of long-distance trips: A, one or two hidden stops, and B. A and B are in
  Germany, all stations are in today's regional network, and none is repeated. With 1 hidden stop, these are 8,307
  different cases with 312,729 trip days, with 2 hidden stops 9,707 with 269,240.
- **Travel time of the hidden hop:** `t = sum of the travel times of the hops − 90 s · hidden stops`. The standing times
  at the hidden stops are left out. The 90 s stand for braking and accelerating.
- **Candidates:** the 5 cheapest paths that pass no station twice (Yen's algorithm), by one of two costs of a line
  section between stations where long-distance trains stop. It takes `secs`, is `km` long and passes `m` stations:

  ```text
  by travel time            secs
  by time of a fast train   max(km / 160 km/h, min(secs − 75 s · (m + 1), km / 80 km/h))     ("better candidates")
  ```

- **Rules:** each chooses one candidate.

  ```text
  closest travel time (as now)   least |e − t| among those that fit. If none fits, among the rather fast and rather slow
                                 ones. If there are none either, the first candidate.
  fastest, not too fast          least e among those that aren't too fast. If there are none, among all.
  shortest, not too fast         the same with the least km
  fastest, ignoring the time     least p
  shortest, ignoring the time    least km
  any candidate                  right if any candidate is right: the upper bound for every rule
  ```

- **Result:** a case is right if the chosen path passes all hidden stations. The share is by trip days.

All results in %, for 1 and 2 hidden stops:

| Network and rule | by travel time, 1 | 2 | by time of a fast train, 1 | 2 |
|---|---|---|---|---|
| **Regional network of today:** closest | 80.5 | 64.4 | 84.5 | 69.9 |
| fastest, not too fast | 84.8 | 71.2 | 85.5 | 73.2 |
| shortest, not too fast | 81.4 | 65.1 | 80.8 | 66.8 |
| fastest, ignoring the time | 84.6 | 71.2 | 85.7 | 73.6 |
| shortest, ignoring the time | 81.2 | 65.1 | 80.5 | 66.6 |
| any candidate | 94.5 | 85.0 | 96.0 | 89.8 |
| **Shortest first, fast times:** closest | 79.4 | 61.3 | 81.1 | 65.0 |
| fastest, not too fast | 89.3 | 77.9 | 89.1 | 77.8 |
| shortest, not too fast | 85.1 | 70.7 | 85.4 | 72.7 |
| fastest, ignoring the time | 90.5 | 78.9 | 90.0 | 78.6 |
| shortest, ignoring the time | 85.1 | 70.7 | 85.4 | 72.7 |
| any candidate | 98.4 | 92.3 | 98.8 | 94.9 |
| **The same, limits for each line section:** closest | 80.4 | 62.5 | 81.4 | 66.1 |
| fastest, not too fast | 90.3 | 78.7 | 90.3 | 79.2 |
| shortest, not too fast | 85.9 | 71.6 | 86.2 | 73.6 |
| fastest, ignoring the time | 91.4 | 81.8 | 90.9 | 82.2 |
| shortest, ignoring the time | 85.9 | 71.6 | 86.2 | 73.6 |
| any candidate | 98.4 | 91.5 | 98.7 | 93.5 |

The assumed 90 s hardly matter: with 45 s and 180 s, the closest travel time finds 80.2 % and 81.1 % on the regional
network, and the fastest path that isn't too fast 84.8 % in both cases (1 hidden stop, candidates by travel time).

### Networks from hops

`compareNetworks.mjs`, for "Which hops are line sections?".

- **Hops:** those of all long-distance and regional trips, both directions together, that run on at least 10 dates:
  9,413.
- **Times of a hop**, weighted by trip days: `fast` is the 10 % quantile, `median` the median.
- **No witness:** no trip stops at A and B and at least one station in between.
- **No witness, except those that the hop is too fast for:** the same, but a witness only counts if the hop isn't *too
  fast* for it. Here `t = fast`, and `p` is the median time of the witnesses with the same `n`, including their stops.
- **Shortest first:** sort the hops by `fast`, then by distance. For each, take the path with the least sum of `max(secs
  / 2, secs − 90 s)` over its line sections, with `secs = median` or `secs = fast`. The hop becomes a line section if it
  is *too fast* for this path, or if there is none.
- **Limits for each line section:** let `F` be the line sections of the path that only long-distance trains use, `f`
  their number and `P` the sum of their times. The hop is *too fast* for the path if

  ```text
  all line sections are in F:   t < P − 90 s · n − 90 s
  otherwise:                    the hop is too fast with t' = max(0, t − (P − 90 s · f)) and p' = p − P, and the same n
  ```

- **Explained by the others:** the hop isn't *too fast* for the fastest path in the finished network without the hop
  itself, by the limits for the whole path.

What becomes of the 16 hops on high-speed lines. "Section" means that the hop is a line section, "filled" that a witness
refutes it. Else it is the path that explains it:

| Hop | Minutes | No witness | No witness, timed | Shortest first, fast times | Limits for each line section |
|---|---|---|---|---|---|
| Göttingen – Hannover | 32 | filled | filled | **via Hildesheim, 52 min** | section |
| Göttingen – Kassel | 18 | filled | section | section | section |
| Kassel – Fulda | 30 | filled | section | section | section |
| Fulda – Würzburg | 32 | section | section | section | section |
| Stuttgart – Mannheim | 37 | filled | section | **old line to Vaihingen, 57 min** | section |
| Stuttgart – Karlsruhe | 37 | filled | filled | via Bruchsal, 45 min | via Bruchsal, 45 min |
| Stuttgart – Ulm | 42 | filled | filled | via Merklingen, 52 min | via Merklingen, 52 min |
| Siegburg – Montabaur | 20 | section | section | section | section |
| Montabaur – Limburg Süd | 9 | section | section | section | section |
| Limburg Süd – Frankfurt Flughafen | 18 | filled | section | section | section |
| Siegburg – Frankfurt Flughafen | 38 | filled | filled | via Montabaur, 47 min | **section** |
| Halle – Erfurt | 27 | filled | section | section | section |
| Leipzig – Erfurt | 38 | filled | section | **via Halle, 55 min** | **via Halle, 55 min** |
| Bamberg – Erfurt | 40 | filled | filled | **old line to Coburg, 65 min** | section |
| Ingolstadt – Nürnberg | 33 | filled | filled | section | section |
| Wiesbaden – Limburg Süd | 19 | section | section | **via Rüsselsheim, 41 min** | section |

Errors of the last two columns are in bold. The travel times of the paths include the stops of regional trains.

### Stop cost

`sql/stopCost.sql`, for insight 3. For three stations A, M, B, and all trips of any kind:

```text
stop cost = median(arrival at B − departure at A | trips with the stops A, M, B in a row)
          − median(arrival at B − departure at A | trips with the hop A–B)
speed     = (km(A, M) + km(M, B)) / the second median
```

Only if both groups have 20 trips or more, both distances are over 1 km and 5 km together, and the cost is between −300
s and 900 s. In seconds:

| km/h | 25–50 | 50–75 | 75–100 | 100–125 | 125–150 | over 150 |
|---|---|---|---|---|---|---|
| lower quartile | −120 | 0 | 60 | 120 | 120 | 90 |
| **median** | 0 | 60 | 120 | 120 | 240 | 180 |
| upper quartile | 30 | 120 | 120 | 180 | 360 | 450 |

The two groups may be different kinds of trains, so this is a rough measure.

### Travel times and speeds

`sql/travelTimes.sql`, for insights 4 and 5. Long-distance hops in Germany, in full minutes `m`:

- **The fast end:** `fastest` is the 5 % quantile of `m` for a hop in one direction, counted once for each combination
  of route, stops and minutes. Of the 497 hops with 200 trip days or more, 79.3 % of the 323,026 trip days have `m ≤ 1.1
  · fastest + 1`, and 6.8 % have `m > 1.25 · fastest + 1`.
- **The same route with the same stops:** for 8.9 % of the trip days, the slowest trip takes more than 1.25 times the
  fastest one plus a minute.
- **Speed:** `km / (10 % quantile of the travel time)`, both directions together, for hops over 20 km with 5 trips or
  more: 417 hops, 40 above 140 km/h, 17 above 160 km/h.
- **Bamberg – Erfurt:** 84 trips non-stop, 80 of them in 40 or 41 minutes, the others in up to 48. 12 trips with a stop
  at Coburg, 9 of them in 54 to 57 minutes, the others in up to 65. `maxSaving` for 40 minutes and one station is 0.33 ·
  40 + 3 + 1.5 = 17.7 minutes.

### Overtakings and meetings

`sql/overtaking.sql`, for insight 7. *F* is a long-distance trip with a hop from A to B, and *R* a regional trip on the
same day that stops at A, at B and at three stations or more in between.

```text
R is overtaken by F   if departure of F at A ≥ departure of R at A, and arrival of F at B ≤ arrival of R at B
R waits               if it stands for 240 s or more at one of the stations in between
```

For Stuttgart – Ulm, "fast" means that F takes less than 49 minutes. All 153 regional trips there run via Göppingen.
Other pairs of stations, both directions together:

| A – B | Regional runs | overtaken | of these waiting | of the others waiting |
|---|---|---|---|---|
| Augsburg – München-Pasing | 5,875 | 2,488 | 1 % | 0 % |
| Göttingen – Hannover | 1,955 | 1,626 | 24 % | 8 % |
| Hanau – Fulda | 2,324 | 68 | 100 % | 79 % |
| Hamburg-Harburg – Hannover | 420 | 29 | 97 % | 85 % |
| Mannheim – Frankfurt | 3,321 | 1,991 | 11 % | 2 % |
| Stuttgart – Ulm | 3,589 | 2,911 | 50 % | 25 % |
| Ulm – Augsburg | 1,947 | 1,290 | 97 % | 60 % |
| Würzburg – Nürnberg | 2,681 | 1,403 | 49 % | 0 % |

**How often it helps** (`sql/overtakingCoverage.sql`): the share of the long-distance hop runs on Tuesday, 2026-11-17,
that overtake a regional trip with one station or more in between that left A less than two hours earlier. It is 18 %
for hops below 10 minutes, 28 % for 10 to 20, 27 % for 20 to 40, and 22 % above.

**Meetings** (`sql/meetings.sql`), on the same day, without the S-Bahn Berlin and Hamburg: two runs in opposite
directions over the same hop meet between the stations if `min(arrivals) − max(departures) ≥ 120 s`. Only hops with a
median of 5 minutes or more, 15 runs or more in one direction, and 15 pairs or more where the second departs between 15
minutes before the first departs and 15 minutes after it arrives.

### What the data declares

`sql/declared.sql`, for insight 8.

- **Operational stops:** `pickup_type` and `drop_off_type` are 1 for all stops of the trip at this station, without the
  first and last stops of trips. Without standing time: 1,157 of the 2,107 long-distance ones, and 1,592 of the 1,954
  others.
- **Reversals:** the share of the stops with `departure − arrival ≤ 180 s`, for long-distance trips that have a stop
  before and after, at the 45 stations with 450 such stops or more, without Basel. It is 0 % in Stuttgart Hbf, 0.1 % in
  Frankfurt Hbf and 0.8 % in Leipzig Hbf. The next is Berlin Hbf with 14.1 %.
- **Train numbers:** route types 101 and 102. On 71.7 % of the 46,723 pairs of a number and a day, there is a single
  trip.

### Two ideas that failed

Their code isn't in the repository.

- **Shapes:** the number of different `shape_id` for the same route type and sequence of stations. For the types 101 and
  102, only 6 of 2,525 sequences have more than one.
- **Corridor choices** (insight 11): for each of the 751 long-distance hops, in both directions together, take the 8
  fastest candidates in the regional network, without those that the median time is *too fast* or *too slow* for. None
  is left for 31 hops, one for 259, and several for 461. Compare each candidate with the first one: where do they part,
  and where do they join again for the last time? This gives 614 different pairs of places. Pairs that are at least 15,
  25 and 40 km apart concern 34, 25 and 16 % of the trip days.
