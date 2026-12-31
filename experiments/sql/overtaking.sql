-- Overtakings: a long-distance trip that goes from A to B without stopping, and a regional one that stops at both and
-- at three or more stations in between, on the same day. It is overtaken if it leaves A earlier and arrives in B later. It
-- waits if it stands for 240 s or more at one of the stations in between.
create temp table pairs(name varchar, a varchar, b varchar);
insert into pairs values
  ('Stuttgart - Ulm', 'de:08111:6115', 'de:08421:1008'),
  ('Göttingen - Hannover', 'de:03152:33817', 'de:03241:31'),
  ('Würzburg - Nürnberg', 'de:09663:177', 'de:09564:510'),
  ('Harburg - Hannover', 'de:02000:8000147', 'de:03241:31'),
  ('Augsburg - München-Pasing', 'de:09761:100', 'de:09162:10'),
  ('Ulm - Augsburg', 'de:08421:1008', 'de:09761:100'),
  ('Hanau - Fulda', 'de:06435:4503', 'de:06631:11049'),
  ('Mannheim - Frankfurt', 'de:08222:2417', 'de:06412:10');
insert into pairs select name, b, a from pairs;
create temp table fast as
  select distinct name, a, b, day, dep, arr, arr - dep < 49 * 60 below_49_minutes
  from hops join trips using (trip_id) join sd using (service_id) join pairs using (a, b) where ld;
create temp table regional_runs as
  select name, x.sid a, y.sid b, day, x.trip_id, x.d dep, y.a arr, (
    select max(z.d - z.a) from ts z where z.trip_id = x.trip_id and z.pos > x.pos and z.pos < y.pos
  ) >= 240 waits
  from pairs p join ts x on x.sid = p.a join ts y on y.sid = p.b and y.trip_id = x.trip_id and y.pos > x.pos + 3
  join trips on trips.trip_id = x.trip_id join sd using (service_id) where not ld;
create temp table overtaken as
  select *, exists (
    select 1 from fast f where f.a = r.a and f.b = r.b and f.day = r.day and f.dep >= r.dep and f.arr <= r.arr
      and below_49_minutes
  ) by_fast, exists (
    select 1 from fast f where f.a = r.a and f.b = r.b and f.day = r.day and f.dep >= r.dep and f.arr <= r.arr
      and not below_49_minutes
  ) by_slow
  from regional_runs r;

-- By pair of stations.
select name, count(*) regional_runs, count(*) filter (by_fast or by_slow) overtaken,
  round(100 * avg(waits::int) filter (by_fast or by_slow))::int pct_waits_if_overtaken,
  round(100 * avg(waits::int) filter (not by_fast and not by_slow))::int pct_waits_if_not
from overtaken group by 1 order by 1;

-- Stuttgart - Ulm, by the trains that overtake: those below 49 minutes, or the others.
select by_fast, by_slow, count(*) regional_runs, round(100 * avg(waits::int))::int pct_waits
from overtaken where name = 'Stuttgart - Ulm' group by all order by all;

-- Do all regional trips Stuttgart - Ulm run via Göppingen?
select count(distinct trip_id) trips, count(distinct trip_id) filter (exists (
  select 1 from ts join stations using (sid) where ts.trip_id = r.trip_id and sname like 'Göppingen%'
)) via_goeppingen from regional_runs r where name = 'Stuttgart - Ulm';
