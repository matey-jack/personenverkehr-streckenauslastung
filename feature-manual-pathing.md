# Manual pathing

Placeholder: a feature for later, to be specified together with the long-distance trains, which need it more.

A second manual input file states which way specific trips take through the network, for the cases that the heuristic
gets wrong. It doesn't change which line sections exist. That is decided before, see
[feature-ambiguous-line-section.md](feature-ambiguous-line-section.md).

Ideas so far:

- One row per hop and, optionally, route. The route is given by its short name without the suffix of a variant ("RB61", not
  "RB61a"), because suffixes can change with new data. No agency is needed: routes with the same short name in the same
  region belong to one family, and in different regions the ends of the hop tell them apart.
- The way is either the direct line section of the hop or "via" one or more stations, meaning the shortest way through
  them. One station is nearly always enough: in the 132 cases of path ambiguity of 2026-12-28, it could pick out the way
  taken by the heuristic in 127.
- Station IDs and names are given and checked as in the input file for ambiguous line sections.
- The cases to decide are found in the output file for ambiguous line sections, with the reasons `ambiguous-pathing`,
  `no-slow-way`, `no-fast-way` and `no-matching-way`.
- If too many cases of `ambiguous-pathing` are reported, a column with an ambiguity score can be added, so that those that
  are only somewhat ambiguous can be filtered out.
- For now, trips always take the line section made from their hop. The heuristic could decide this as well, once there is a
  good definition of trains that are too slow for it.
