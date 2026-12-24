# Rebuilding the data

The site only reads the files in `public/data/`. These scripts make them. Nobody needs them to run or change the app itself.

Keep downloads in a folder outside the project (called WORK below); all of them together are about 500 MB.
The scripts write `.js` files into a folder of your choice (called OUT below), and the finishing steps turn those into the small files the site loads.

## New timetable (the common case)

The current one is valid from 5 Dec 2026 to 5 Dec 2027.

1. Download the newest feed from https://github.com/Vonter/bmrcl-gtfs and unzip it into `WORK/gtfs/`.
   For the city buses do the same with https://github.com/Vonter/bmtc-gtfs (ODbL), into `WORK/bmtc/`.
2. Bring `tools/data/last_trains.json` up to date: BMRCL's own first and last train at every end of a line, for each kind of day.
   The feed is copied from BMRCL's timetable by volunteers and leaves out some last trains. `build_net.py` puts them back from this file.
3. Copy `tools/data/ways.json`, `wikicoords.json` and `district.json` into `WORK/osm/`, and `pois.json` and `water.json` into `WORK/`.
4. Make an empty folder OUT.
5. Run these in this order. Each one adds to what the one before it wrote, so after a change run the rest again too.
   - `python build_net.py WORK OUT`: lines, timetable, fares, platforms, exits with their signs, places, district outline.
   - `python build_buses.py WORK OUT`: direct buses between places and stations, their stops, fares and roads.
   - `python build_walks.py WORK OUT`: the best exit for every place and bus stop, and the walking lines.
     It needs `WORK/ov/wide.parquet` (see below).
6. Finish, from the project folder and in this order:
   - `python3 tools/pack.py OUT public/data` turns the `.js` files into the ones the site loads.
   - `python3 tools/build_future.py` puts the planned stations on the future lines and adds dates and progress.
   - `python3 tools/build_exits.py public/data` moves exits that lie under an elevated station to its side.
7. Test it. The parts don't depend on each other and can run at the same time. Update the four dates in the file first, so each kind of day is covered.
   - `node tests/planner.mjs WORK/gtfs metro`: trains, changes, fares, boards, first and last trains, against a second, slower method and BMRCL's own times.
   - `node tests/planner.mjs WORK/gtfs doors`: whole trips from door to door, trying every station with every way of getting there.
   - `node tests/planner.mjs WORK/gtfs sense`: thousands of random trips at every hour, looking for silly answers such as a long auto ride where a train would do.
   - `node tests/planner.mjs WORK/gtfs by`: trips to be there by a time: do they arrive in time, and could you leave later?
   - `node tests/words.mjs` and `node tests/search.mjs`: every text and station name in Kannada and Hindi, and that search finds them.
   - `node tests/exits.mjs`: one letter is one exit, nothing ends under the tracks, foot bridges and walks start and end where they should.

   Each of them ends with an error (exit code 1) when something is wrong.
   Put `SEED=5` in front for other trips, `N=90` for how many `doors` tries, `SECS=25` for how long `sense` and `by` run.

Running steps 6 again with the same input gives the same files, byte for byte.

## When a new line opens

- Add it in `build_net.py`: lines that are not open yet are listed there with their target year.
- Where two lines meet, add the station to `CHANGE` in the same file: how the platforms lie from left to right, their floors,
  and how many seconds a change takes. The trip steps, the small picture and the 3D view of the change all come from that.
- Trains turn round behind the last station. `build_net.py` follows the real tracks there in `tools/data/ways.json` (`tail` in `net.json`),
  or goes straight on where the map has none; `src/scene/turns.js` decides which train comes back as which.
- Take it out of `build_future.py`. That file also holds the opening dates, the progress in percent and the pages they come from:
  check those now and then. The planned stations are in `tools/data/osm_planned.json` (OpenStreetMap, 23 Dec 2026).
- Names of new stations in Kannada and Hindi go into `src/i18n/kn.js` and `hi.js`; `node tests/words.mjs` says which are missing.

## The drawn map

`get_map.mjs` (how to run it is in the file) makes `map_shapes.json` from OpenStreetMap. Then:

- `python3 tools/build_map.py map_shapes.json - public/data` draws parks, lakes, campuses and area names (`map.bin`, `names.json`).
- `python3 tools/build_names.py public/data` adds Kannada and Hindi area names from the word list `tools/data/words_kn_hi.txt`. Always run it after the step before.

## The city (rarely)

| Step                                     | Command                                                                                                      | Source and licence                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Buildings                                | `overturemaps download --bbox=77.445,12.80,77.785,13.078 -f geoparquet --type=building -o WORK/ov/b.parquet` | Overture Maps, ODbL                                                                                         |
| Roads                                    | the same with `--type=segment -o WORK/ov/s.parquet`                                                          | Overture Maps, ODbL                                                                                         |
| Roads of the whole district              | `overturemaps download --bbox=77.31,12.64,77.86,13.27 -f geoparquet --type=segment -o WORK/ov/wide.parquet`  | Overture Maps, ODbL                                                                                         |
| Heights                                  | GHSL built-up height 2018, 100 m, tile R8_C26, unzipped into `WORK/ghsl/`                                    | European Commission JRC, CC BY 4.0                                                                          |
| Satellite, only to see where it is green | in an empty folder TILES: `node get_satellite.mjs`, then `python build_ground.py TILES WORK`                 | Sentinel-2 cloudless 2016/2017 by EOX, CC BY 4.0                                                            |
| Places and exit signs                    | `get_places.mjs` (how to run it is in the file) makes a new `pois.json`; copy it to `tools/data/`            | OpenStreetMap through OpenFreeMap, ODbL                                                                     |
| More exit names and floor plans          | read by hand into `tools/data/exits.json`                                                                    | Bengawalk by Diagram Chasing, github.com/Vonter/bmrcl-station-app, MIT (`tools/data/bengawalk_LICENSE.txt`) |
| Bake                                     | `python build_city.py WORK OUT`, after `build_net.py`, which leaves `WORK/net.json` for it                   |                                                                                                             |
| Only the main roads of the wide map      | `python build_roads.py WORK OUT` changes just that part of `base.js`, in a few seconds                       |                                                                                                             |

After any of these, finish with step 6 above.

Python needs: overturemaps, pyarrow, shapely, numpy, pillow, tifffile, imagecodecs.
The bake takes about 3 minutes the first time and about 2 afterwards, because it keeps `WORK/shapes.pkl`.
`build_walks.py` does the same with `WORK/streets.pkl`, and `build_buses.py` with `WORK/buses.npz`. Delete them after downloading new data.

## Exits

Exit positions and wheelchair access come with the timetable, letters and signs from OpenStreetMap. `tools/data/exits.json` corrects both, station by station.
After a change there: steps 3 to 7 above again. Corrections on openstreetmap.org reach the app through `get_places.mjs`.

The timetable marks every door and lift of a foot bridge as an exit of its own, and leaves out where the bridge comes down on the other side of the road.
`tools/data/exits.json` puts that right for 44 stations. It was checked by hand on 23 and 24 Dec 2026:

- `drop` lists the marks to leave out: a letter, `""` for one without a letter, `"*"` for all, or a position.
- `set` changes an exit that is in the right place: `[[letter or position, {"letter": "C", "sign": "Jogupalya", "shut": 1}]]`, with only the parts that change.
- `exits` is what is added.

`shut` marks a gate that is reported shut at times. The app then says "This gate may be shut", and the gate is only chosen when it saves at least 15 m (`SHUT` in `build_walks.py`).
An exit has one or two `ends`, the places where it reaches the street. `p` is the way there, from the door of the station (latitude, longitude);
`over` is the road the bridge goes over, `far` marks the end across it, `lift` an end with a lift, and `down` how many pieces at the end of `p` are stairs (1 if not said).
The 3D view draws the bridges from this, and the walks start at their ends. Leave the letter out when no source gives it: the app then says where the exit is.

How sure a letter is, best first: the official sign in a photo, the official floor plan, two sources that agree, one source. When sources disagree, no letter is shown.
Letters run clockwise around most stations, which helps to spot a wrong one. A lift to the street usually has a letter of its own.

Still to find out, best on the spot:

- No exits in any source: S.G. Palya, N.S. Palya, IIM Bilekahalli, Hulimavu (`tests/exits.mjs` lists them).
- On a sign or plan, but nobody confirms they are open, so the app leaves them out: City Railway Station B (temple side), Banashankari C (Taluk side), Vijayanagar C,
  Goraguntepalya D (Taj hotel side), Peenya A.
- No letters: Beratena Agrahara, Kudlu Gate, Hebbagodi, Hosa Road, and the staircase of Chickpete on Arcot Srinivasachar Street.
- Reported shut at times: Trinity B, Banashankari B.
- After 10 pm some stations keep only one gate open (BMRCL in 2018, passengers in November 2025). Which one is not published, so from 10 pm on the app says that the gate may be shut.

The best exit is the shortest walk along real streets, except when a sign names the place and that walk is not over 400 m longer.

## How a trip is chosen

`src/core/planner.js` compares every pair of stations near both ends, with walking, a direct city bus or an auto on either side, and takes
the one with the lowest cost in minutes: time, plus something for the price, walking, waiting and each change.
The metro does the travelling. A bus or an auto may only cover about the distance from the door to the nearest station (`need` and `T.max` in `trip()`),
so late in the evening the answer is the next train, not an auto across the city. When the nearest stations are so far away that the metro would not help, it says so (`none`).
Until 2 am the trains of the evening before are looked at as well.
The numbers to tune are together in that file, from `SPEED` on: road speed by the hour, auto fare, and what walking, a change or a rupee counts for.
Road speeds are yearly averages (TomTom Traffic Index 2025), not live traffic.
