-- For how many long-distance hops could an overtaking tell something? On Tuesday 2026-11-17, within Germany: the share
-- of the hop runs from A to B that overtake a regional trip stopping at A, B and at least one station in between, which
-- left A less than two hours earlier.
create temp table today as select trip_id, ld from trips join sd using (service_id) where day = '2026-11-17';
create temp table fast as
  select a, b, dep, arr from hops join today using (trip_id) where ld and a like 'de:%' and b like 'de:%';
create temp table ends as select distinct a, b from fast;
create temp table regional_runs as
  select x.sid a, y.sid b, x.d dep, y.a arr
  from ts x join today t on t.trip_id = x.trip_id and not t.ld
  join ts y on y.trip_id = x.trip_id and y.pos > x.pos + 1 join ends on ends.a = x.sid and ends.b = y.sid;
select case when arr - dep < 600 then '1: below 10 min' when arr - dep < 1200 then '2: 10-20 min'
    when arr - dep < 2400 then '3: 20-40 min' else '4: over 40 min' end hop, count(*) hop_runs,
  round(100 * avg(overtakes::int))::int pct_overtaking, round(100 * avg(any_regional::int))::int pct_with_any_regional
from (
  select *, exists (
    select 1 from regional_runs r
    where r.a = f.a and r.b = f.b and f.dep between r.dep and r.dep + 7199 and f.arr <= r.arr
  ) overtakes, exists (select 1 from regional_runs r where r.a = f.a and r.b = f.b) any_regional
  from fast f
) group by 1 order by 1;
