// Writes the pre-processed timetable to lab.db, for all other experiments. It follows Preprocessing.kt, but keeps only
// what the experiments need. The tables:
// - stations(sid, sname, lat, lon): the coordinates are the mean of those of all stops of the station
// - ts(trip_id, pos, sid, a, d, op): the stops of each trip in order, with arrival and departure in seconds. Stops that
//   follow each other at the same station are merged. op: nobody may get on or off (an operational stop)
// - hops(trip_id, pos, a, dep, b, arr, pos2): each stop with the next one
// - trips(trip_id, service_id, route_id, num, rn, rt, ag, ld, regional): num is the train number, rn the name of the
//   route, rt its GTFS type, ag its agency. ld: a long-distance trip. regional: a trip of the regional network
// - sd(service_id, day): the days on which each service runs

import { rmSync } from 'node:fs'
import { DuckDBInstance } from '@duckdb/node-api'
import { kotlinStrings, LAB, path } from './data.mjs'

const parquet = (table) => `'${path(`pipeline/data/rail/${table}.parquet`)}'`
const sqlList = (strings) => strings.map((s) => `'${s.replaceAll("'", "''")}'`).join(', ')

const parts = kotlinStrings('Preprocessing.kt', 'stationParts')
const stationParts = parts.flatMap((part, i) => (i % 2 ? [] : [`('${part}', '${parts[i + 1]}')`])).join(', ')
const longDistanceAgencies = kotlinStrings('RouteTypes.kt', 'longDistanceAgencies')
const regionalRailwayAgencies = kotlinStrings('RouteTypes.kt', 'regionalRailwayAgencies')
const excludedAgencies = ['agenciesOnOwnTracks', 'agenciesNotRegional', 'foreignAgencies']
  .flatMap((name) => kotlinStrings('RouteTypes.kt', name))
  .concat(longDistanceAgencies)

rmSync(LAB, { force: true })
const instance = await DuckDBInstance.create(LAB)
const db = await instance.connect()

await db.run(`create table station_of as
  select stop_id, stop_name, coalesce(whole_id, own_id) station_id, stop_lat::double lat, stop_lon::double lon
  from (
    select *, coalesce(nullif(regexp_extract(parent, '^[a-z]{2}:[0-9]+:[0-9]+'), ''), parent) own_id
    from (select *, coalesce(nullif(parent_station, ''), stop_id) parent from ${parquet('stops')})
  ) left join (values ${stationParts}) x(own_id, whole_id) using (own_id)`)

await db.run(`create table stations as
  select station_id sid, min(case station_id
      when 'de:08111:6115' then 'Stuttgart Hbf'
      when 'de:09162:5' then 'München Ost'
      when 'de:09162:10' then 'München Pasing'
      else regexp_replace(regexp_replace(stop_name, '^S(\\+U)? ', ''), ',? ?Hauptbahnhof', ' Hbf') end) sname,
    avg(lat) lat, avg(lon) lon
  from station_of group by 1`)

await db.run(`create table ts as
  with stops as (
    select trip_id, stop_sequence q, station_id sid, arrival_secs a, departure_secs d,
      (pickup_type = '1' and drop_off_type = '1') op,
      lag(station_id) over (partition by trip_id order by stop_sequence) previous
    from ${parquet('stop_times')} join station_of using (stop_id)
  ), numbered as (
    select *, count(*) filter (sid is distinct from previous) over (partition by trip_id order by q) pos from stops
  )
  select trip_id, pos::int pos, any_value(sid) sid, first(a order by q) a, last(d order by q) d, bool_and(op) op
  from numbered group by 1, 2`)

await db.run(`create table sd as
  with weekly as (
    select service_id, days, unnest(generate_series(first_day, last_day, interval 1 day))::date as day
    from (
      select service_id, [monday, tuesday, wednesday, thursday, friday, saturday, sunday] as days,
        strptime(start_date, '%Y%m%d') as first_day, strptime(end_date, '%Y%m%d') as last_day
      from ${parquet('calendar')}
    )
  ), exceptions as (
    select service_id, strptime(date, '%Y%m%d')::date as day, exception_type::int x from ${parquet('calendar_dates')}
  )
  (select service_id, day from weekly where days[isodow(day)]::int = 1
   except select service_id, day from exceptions where x = 2)
  union select service_id, day from exceptions where x = 1`)

await db.run(`create table trips as
  select trip_id, service_id, route_id, trip_short_name num, route_short_name rn, route_type::int rt, agency_name ag,
    (rt between 101 and 103 or ag in (${sqlList(longDistanceAgencies)})) ld,
    not ld and ag not in (${sqlList(excludedAgencies)})
      and (rt in (106, 109) or (rt = 100 and ag in (${sqlList(regionalRailwayAgencies)}))) regional
  from ${parquet('trips')} join ${parquet('routes')} using (route_id) left join ${parquet('agency')} using (agency_id)`)

await db.run(`create table hops as
  select * from (
    select trip_id, pos, sid a, d dep, lead(sid) over w b, lead(a) over w arr, lead(pos) over w pos2
    from ts window w as (partition by trip_id order by pos)
  ) where b is not null`)

const counts = await db.runAndReadAll(`select (select count(*) from stations) stations, (select count(*) from ts) stops,
  (select count(*) from trips) trips, (select count(*) from trips where ld) long_distance,
  (select count(*) from trips where regional) regional, (select count(*) from sd) service_days`)
console.log(counts.getRowObjectsJson()[0])
db.closeSync()
