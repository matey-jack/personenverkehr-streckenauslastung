-- What the timetable says itself about the paths of trips.

-- Operational stops: nobody may get on or off, without the first and last stops of trips.
create temp table inner_stops as
  select ts.*, ld from ts join trips using (trip_id) where pos > 1
    and pos < (select max(pos) from ts z where z.trip_id = ts.trip_id);
select ld, count(distinct trip_id) trips, count(*) operational_stops, count(*) filter (a = d) without_standing
from inner_stops where op group by 1 order by 1;
select count(distinct sid) stations_only_operational from ts join trips using (trip_id)
where ld and op and sid not in (select sid from ts join trips using (trip_id) where ld and not op);

-- Reversals: the standing time of long-distance trips that go on, at stations with 450 or more such stops.
create temp table standing as
  select sname, d - a secs from ts join trips using (trip_id) join stations using (sid)
  where ld and trip_id || pos in (select trip_id || pos from hops) and pos > 1;
select sname, count(*) stops, round(quantile_cont(secs, 0.02) / 60, 1) minutes_2pct, round(median(secs) / 60, 1) median,
  round(100 * avg((secs <= 180)::int), 1) pct_up_to_3_minutes
from standing where sname not like '%Basel%' group by 1 having count(*) >= 450 order by pct_up_to_3_minutes limit 8;

-- Train numbers of the types High Speed and Long Distance: on how many days does a number belong to a single trip?
select count(distinct num) numbers, count(distinct trip_id) trips from trips where rt in (101, 102) and num is not null;
select count(*) number_days, round(100 * avg((trips = 1)::int), 1) pct_single_trip from (
  select num, day, count(distinct trip_id) trips from trips join sd using (service_id)
  where rt in (101, 102) and num is not null group by all
);
