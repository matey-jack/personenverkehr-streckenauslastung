# Manual pathing

Placeholder: a feature for later, to be specified together with the long-distance trains, which need it more.

A second manual input file states which way specific trips take through the network, for the cases that the path
heuristic gets wrong. It doesn't change which line sections exist. That is decided before, see
[feature-hop-disambiguation.md](feature-ambiguous-line-section.md).

Ideas so far:

- One row per hop and, optionally, route. The route is given by its short name without the suffix of a variant ("RB61", not
  "RB61a"), because suffixes can change with new data. No agency is needed: routes with the same short name in the same
  region belong to one family, and in different regions the ends of the hop tell them apart.
- The way is either the direct line section of the hop or "via" one or more stations, meaning the shortest way through
  them. One station is nearly always enough: in the 132 cases of path ambiguity of 2026-12-28, it could pick out the way
  taken by the heuristic in 127.
- Station IDs and names are given and checked as in the input file for hop disambiguation.
- The cases to decide are found in the output file for hop disambiguation, with the reasons `path-ambiguity`, `detour` and
  `slow-trips`.
