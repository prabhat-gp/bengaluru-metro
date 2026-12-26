# Data

These scripts make the files in `public/data/bangalore/`. You only need them for a new timetable, a line that opens, or a new map.

Below, WORK is a folder for downloads outside the project (about 500 MB in all), OUT is an empty folder for results, and DATA is `public/data/bangalore`.
Scripts that take `bangalore` as their first word read the measures of the city from `cities/bangalore/city.json`, and write into DATA themselves.
The scripts need Python with overturemaps, pyarrow, shapely, numpy, pillow, tifffile and imagecodecs.

## New timetable

The current one is valid from 5 December 2026 to 5 December 2027.

1. Unzip the newest feeds: [bmrcl-gtfs](https://github.com/Vonter/bmrcl-gtfs) (metro) into `WORK/gtfs/` and [bmtc-gtfs](https://github.com/Vonter/bmtc-gtfs) (city buses) into `WORK/bmtc/`.
2. Update `tools/data/last_trains.json` from [BMRCL's own timetable](https://www.bmrc.co.in/metro-timings/). The feed leaves out some last trains, and `build_net.py` puts them back from this file.
3. Copy `ways.json`, `wikicoords.json` and `district.json` from `tools/data/` into `WORK/osm/`, and `pois.json` and `water.json` into `WORK/`.
4. Run the scripts in this order. Each one adds to what the one before it wrote.

   ```bash
   python tools/build_net.py WORK OUT        # lines, timetable, fares, platforms, exits, places
   python tools/build_buses.py WORK OUT      # direct buses between places and stations
   python tools/build_walks.py WORK OUT      # the best exit for every place, and the way there (needs WORK/ov/wide.parquet, see below)
   python tools/pack.py OUT DATA             # turns the results into the small files of the site
   python tools/build_future.py              # future lines: stations, dates, progress
   python tools/build_exits.py DATA          # moves exits that lie under an elevated station to its side
   ```

5. Compare the result with the feed: `GTFS=WORK/gtfs npm test`. `ROUNDS=10` in front tries ten times as many trips, `SEED=5` other ones.

The same input always gives the same files, byte for byte.

## When a line opens

- **Lines:** `build_net.py` lists the lines that are open, and the others with their target year.
- **Changing trains:** add the station where two lines meet to `CHANGE` in `build_net.py`: the platforms and tracks from left to right, their floors, and the seconds a change takes. The steps of a trip, the picture of the platforms and the 3D view all come from that.
- **Turning tracks:** `build_net.py` follows the real tracks behind the last station in `tools/data/ways.json`, or goes straight on where the map has none.
- **Future lines:** take it out of `build_future.py`. This file also has the opening dates and the progress in percent, with the pages they come from.
- **Names:** add the stations to `src/i18n/kn.js` and `hi.js`. `npm test` says which ones are missing.

## Exits

Positions and wheelchair access come with the timetable, letters and signs from OpenStreetMap. `tools/data/exits.json` corrects both, for 44 stations, checked by hand in December 2026:

| Key     | Meaning                                                                                                                    |
| ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `drop`  | Exits to leave out: a letter, `""` for one without a letter, `"*"` for all, or a position                                  |
| `set`   | Changes to an exit that is in the right place: `[[letter or position, { "letter": "C", "sign": "Jogupalya", "shut": 1 }]]` |
| `exits` | Exits to add, with one or two `ends` where they reach the street                                                           |

An end has `p`, the way from the door of the station (latitude, longitude). `over` is the road that the foot bridge crosses, `far` marks the end across it, `lift` an end with a lift, and `down` how many pieces at the end of `p` are stairs (1 if not given).
`shut` marks a gate that is reported shut at times: the app says so, and only chooses it when it saves at least 15 m.

A letter needs a source: best the official sign in a photo, then the official floor plan, then two sources that agree. Without one, leave it out: the app then says where the exit is. After a change, run steps 3 to 5 above.

The best exit is the shortest walk along real streets, unless a sign names the place and that walk is at most 400 m longer.

Still open, best checked on the spot:

- No exits in any source: S.G. Palya, N.S. Palya, IIM Bilekahalli, Hulimavu.
- No letters: Beratena Agrahara, Kudlu Gate, Hebbagodi, Hosa Road, and the staircase of Chickpete on Arcot Srinivasachar Street.
- On a sign or plan, but not confirmed as open and left out: City Railway Station B, Banashankari C, Vijayanagar C, Goraguntepalya D, Peenya A.
- Reported shut at times: Trinity B, Banashankari B.
- After 10 pm some stations keep only one gate open. Which one is not published, so the app says that the gate may be shut.

## Map and city

Needed rarely. After a change to the city, run the last three commands of step 4 above.

The drawn map, and the names on it (TILES is an empty folder):

```bash
npm install --no-save @mapbox/vector-tile@3 pbf@5
node tools/get_map.mjs TILES
python tools/build_map.py TILES DATA
python tools/build_names.py DATA
```

Places and the signs of exits: `node tools/get_places.mjs WORK TILES` makes a new `pois.json` for `tools/data/`.

Buildings, roads and trees need these downloads. Each `overturemaps download` also takes `-f geoparquet`:

| What               | How                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Buildings          | `overturemaps download --bbox=77.445,12.80,77.785,13.078 --type=building -o WORK/ov/building.parquet` |
| Roads and paths    | the same with `--type=segment -o WORK/ov/segment.parquet`                                             |
| Signals, bus stops | `overturemaps download --bbox=77.31,12.64,77.86,13.27 --type=infrastructure -o WORK/ov/infra.parquet` |
| Lakes              | the same with `--type=water -o WORK/ov/wide_water.parquet`                                            |
| Wide roads         | the same with `--type=segment -o WORK/ov/wide.parquet`                                                |
| Airport            | `overturemaps download --bbox=77.66,13.175,77.74,13.225 --type=building -o WORK/ov/airport.parquet`   |
| Heights            | `python tools/get_heights.py bangalore WORK`                                                          |
| Green areas        | `python tools/get_satellite.py bangalore WORK`                                                        |

Then, after `build_net.py`:

```bash
python tools/build_city.py bangalore WORK        # houses, streets and trees, in about 3 minutes
python tools/build_shapes.py bangalore WORK      # the real outlines of houses that are not plain boxes
python tools/build_paths.py bangalore WORK       # footpaths
python tools/build_soil.py bangalore WORK        # green and bare ground
python tools/build_street.py bangalore WORK/ov/infra.parquet
python tools/build_airport.py bangalore WORK/ov/infra.parquet WORK/ov/airport.parquet
cp public/data/bangalore/airport.json WORK/airport_raw.json
python tools/build_airport_town.py bangalore WORK  # what stands around the airport
```

The last one reads two answers of the Overpass API of OpenStreetMap for the area around the airport, with `out geom`: `air_roads.json` (ways with `highway`) and `air_areas.json` (`building`, `landuse`, `natural`, `leisure`, `amenity=parking`).

`python tools/build_roads.py bangalore WORK` renews only the wide main roads. Results of slow steps stay in WORK as `shapes.pkl`, `streets.pkl` and `buses.npz`: delete them after downloading new data.

The heights in the current files are from GHSL. `get_heights.py` reads the newer and finer WSF 3D, so a new build changes the height of many houses.

## Trains, trees and clouds

They are computed once, so the app only has to draw them. Trains and trees need [Blender](https://www.blender.org) 4.5:

```bash
Blender --background --factory-startup --python tools/blender/train.py            # writes public/data/bangalore/train.bin
Blender --background --factory-startup --python tools/blender/trees.py -- FOLDER  # eight pictures
```

With `npm run dev` running, these pages draw one picture and set their title to "done". Save the canvas as WebP in `src/pictures/`:

- `/tools/blender/join-trees.html?/FOLDER` joins the eight pictures of the trees (`trees.webp`). FOLDER is inside the project for this.
- `/tools/clouds/clouds.html` computes the clouds, in some minutes (`clouds.webp`).

## Sources and licences

| Data                                  | Source                                                                                                          | Licence                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Metro timetable, fares, platforms     | BMRCL, through [bmrcl-gtfs](https://github.com/Vonter/bmrcl-gtfs)                                               | see there                          |
| City buses                            | BMTC, through [bmtc-gtfs](https://github.com/Vonter/bmtc-gtfs)                                                  | ODbL                               |
| Streets, places, exits, planned lines | [OpenStreetMap](https://www.openstreetmap.org/copyright), partly through [OpenFreeMap](https://openfreemap.org) | ODbL                               |
| Exit names and floor plans            | [Bengawalk](https://github.com/Vonter/bmrcl-station-app) by Diagram Chasing                                     | MIT (`data/bengawalk_LICENSE.txt`) |
| Buildings and roads                   | [Overture Maps](https://overturemaps.org), with Google Open Buildings and Microsoft building footprints         | ODbL, CC BY 4.0                    |
| Heights of buildings                  | European Commission JRC, GHSL; for a new build WSF 3D by the German Aerospace Center (DLR)                      | CC BY 4.0                          |
| Green areas                           | [Sentinel-2 cloudless](https://s2maps.eu) 2016/2017 by EOX                                                      | CC BY 4.0                          |
| Road speeds                           | TomTom Traffic Index 2025                                                                                       | figures only                       |
