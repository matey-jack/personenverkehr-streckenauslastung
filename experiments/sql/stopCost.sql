-- What a stop costs, by speed: for stations A, M, B, the difference between the median time from A to B of the trips
-- that stop at M in between, and of those that go from A to B directly. Both need at least 20 trips.
create temp table two_hops as
  select trip_id, a, b m, dep, lead(b) over w b, lead(arr) over w arr
  from hops window w as (partition by trip_id order by pos);
create temp table stopping as
  select a, m, b, median(arr - dep) secs from two_hops where b is not null and a <> b
  group by all having count(*) >= 20;
create temp table direct as
  select a, b, median(arr - dep) secs from hops group by all having count(*) >= 20;
create temp table compared as
  select s.secs - d.secs cost, d.secs,
    111.2 * sqrt(pow(x.lat - y.lat, 2) + pow((x.lon - y.lon) * cos(radians(x.lat)), 2)) km1,
    111.2 * sqrt(pow(z.lat - y.lat, 2) + pow((z.lon - y.lon) * cos(radians(y.lat)), 2)) km2
  from stopping s join direct d on d.a = s.a and d.b = s.b
  join stations x on x.sid = s.a join stations y on y.sid = s.m join stations z on z.sid = s.b;
select (floor(kmh / 25) * 25)::int from_kmh, count(*) cases, round(quantile_cont(cost, 0.25))::int quartile1,
  round(median(cost))::int median_secs, round(quantile_cont(cost, 0.75))::int quartile3
from (
  select cost, 3600 * (km1 + km2) / secs kmh from compared
  where secs > 0 and km1 > 1 and km2 > 1 and km1 + km2 > 5 and cost between -300 and 900
) where kmh < 300 group by 1 order by 1;
