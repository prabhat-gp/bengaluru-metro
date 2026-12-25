# Data

These scripts make the files in `public/data/`. You only need them for a new timetable, a line that opens, or a new map.

Below, WORK is a folder for downloads outside the project (about 500 MB in all), and OUT is an empty folder for results.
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
   python tools/pack.py OUT public/data      # turns the results into the small files of the site
   python tools/build_future.py              # future lines: stations, dates, progress
   python tools/build_exits.py public/data   # moves exits that lie under an elevated station to its side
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
python tools/build_map.py TILES public/data
python tools/build_names.py public/data
```

Places and the signs of exits: `node tools/get_places.mjs WORK TILES` makes a new `pois.json` for `tools/data/`.

Buildings, roads and trees need these downloads:

| What        | How                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| Buildings   | `overturemaps download --bbox=77.445,12.80,77.785,13.078 -f geoparquet --type=building -o WORK/ov/b.parquet` |
| Roads       | the same with `--type=segment -o WORK/ov/s.parquet`                                                          |
| Wide roads  | `overturemaps download --bbox=77.31,12.64,77.86,13.27 -f geoparquet --type=segment -o WORK/ov/wide.parquet`  |
| Heights     | GHSL built-up height 2018, 100 m, tile R8_C26, unzipped into `WORK/ghsl/`                                    |
| Green areas | `node tools/get_satellite.mjs TILES`, then `python tools/build_ground.py TILES WORK`                         |

After `build_net.py`, `python tools/build_city.py WORK OUT` builds the city in about 3 minutes. `python tools/build_roads.py WORK OUT` renews only the wide main roads.

Results of slow steps stay in WORK as `shapes.pkl`, `streets.pkl` and `buses.npz`: delete them after downloading new data. `land.webp`, the colours of the land far away, was made once from Sentinel-2 pictures.

## Trains, trees and clouds

They are computed once, so the app only has to draw them. Trains and trees need [Blender](https://www.blender.org) 4.5:

```bash
Blender --background --factory-startup --python tools/blender/train.py            # writes public/data/train.bin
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
| Heights of buildings                  | European Commission JRC, GHSL                                                                                   | CC BY 4.0                          |
| Green areas                           | [Sentinel-2 cloudless](https://s2maps.eu) 2016/2017 by EOX                                                      | CC BY 4.0                          |
| Road speeds                           | TomTom Traffic Index 2025                                                                                       | figures only                       |
