-- Meetings between two stations: two trips in opposite directions over the same hop that are both on their way for at
-- least 120 s at the same time. On Tuesday 2026-11-17, without the S-Bahn Berlin and Hamburg. Only hops with a median of
-- 300 s or more, 15 or more runs from A to B, and 15 or more pairs of runs that are near each other in time.
create temp table runs as
  select distinct a, b, dep, arr from hops join trips using (trip_id) join sd using (service_id)
  where day = '2026-11-17' and ag not in ('S-Bahn Berlin GmbH', 'S-Bahn Hamburg');
create temp table meetings as
  select x.a, x.b, count(*) near, count(*) filter (least(x.arr, y.arr) - greatest(x.dep, y.dep) >= 120) meetings
  from runs x join runs y on y.a = x.b and y.b = x.a
  where x.a < x.b and y.dep between x.dep - 900 and x.arr + 900 group by all;
create temp table hop_stats as select a, b, count(*) runs, median(arr - dep) secs from runs group by all;
select meetings > 0 trips_meet, count(*) hops
from meetings join hop_stats using (a, b) where secs >= 300 and runs >= 15 and near >= 15 group by 1 order by 1;
