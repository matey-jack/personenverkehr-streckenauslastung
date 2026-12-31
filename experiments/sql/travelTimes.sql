-- The travel times of long-distance hops within Germany, in full minutes, weighted by trip days.
create temp table days as select service_id, count(*) n from sd group by 1;
create temp table patterns as select trip_id, string_agg(sid, '>' order by pos) stops from ts group by 1;
create temp table times as
  select a, b, route_id, stops, (arr - dep) // 60 mins, sum(n)::int trip_days
  from hops join trips using (trip_id) join days using (service_id) join patterns using (trip_id)
  where ld and a like 'de:%' and b like 'de:%' group by all;

-- The fast end: how many trips are close to the 5 % quantile of their hop? Only hops with at least 200 trip days.
create temp table fast_end as
  select a, b, quantile_cont(mins, 0.05) fast from times group by all having sum(trip_days) >= 200;
select count(distinct (a, b)) hops, sum(trip_days) trip_days,
  round(100 * sum(trip_days) filter (mins <= 1.1 * fast + 1) / sum(trip_days), 1) pct_close,
  round(100 * sum(trip_days) filter (mins > 1.25 * fast + 1) / sum(trip_days), 1) pct_much_slower
from times join fast_end using (a, b);

-- Even trips of the same route with the same stops differ: those with more than 25 % and one minute.
select round(100 * sum(trip_days) filter (slowest > 1.25 * fastest + 1) / sum(trip_days), 1) pct_trip_days from (
  select min(mins) fastest, max(mins) slowest, sum(trip_days) trip_days from times group by a, b, route_id, stops
);

-- Two peaks: Stuttgart - Ulm.
select mins, count(*) trips from hops join trips using (trip_id), lateral (select (arr - dep) // 60 mins)
where ld and a = 'de:08111:6115' and b = 'de:08421:1008' group by 1 order by 1;

-- The speed as the crow flies of the 10 % quantile, both directions together: hops over 20 km with 5 trips or more.
create temp table speeds as
  select x.sname a, y.sname b, trips, secs / 60 mins,
    111.2 * sqrt(pow(x.lat - y.lat, 2) + pow((x.lon - y.lon) * cos(radians((x.lat + y.lat) / 2)), 2)) km
  from (
    select least(a, b) a, greatest(a, b) b, quantile_cont(arr - dep, 0.1) secs, count(*) trips
    from hops join trips using (trip_id) where ld and a like 'de:%' and b like 'de:%' group by all having trips >= 5
  ) h join stations x on x.sid = h.a join stations y on y.sid = h.b;
select count(*) hops, count(*) filter (km / mins * 60 > 140) over_140, count(*) filter (km / mins * 60 > 160) over_160
from speeds where km > 20;
select a, b, round(km)::int km, round(mins)::int mins, round(km / mins * 60)::int kmh, trips
from speeds where km > 20 and km / mins * 60 > 160 order by km / mins desc;

-- Bamberg - Erfurt in both directions, by the number of hops: 1 is non-stop, 2 is with a stop at Coburg.
select y.pos - x.pos hops, (y.a - x.d) // 60 mins, count(*) trips
from ts x join ts y on y.trip_id = x.trip_id and y.pos > x.pos join trips t on t.trip_id = x.trip_id
where ld and (x.sid, y.sid) in (('de:09461:20010', 'de:16051:8010101'), ('de:16051:8010101', 'de:09461:20010'))
group by all order by all;
