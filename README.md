# Bengaluru metro in 3D

Plan a trip on Bengaluru's metro from door to door, with the right platform, change and **exit**, and watch the trains move through a 3D city.

## Start it

```bash
npm install     # only the first time
npm run dev     # then open http://127.0.0.1:5180
```

`npm run build` makes the version for a web server in `dist/` (plain files, no server program needed). `npm run preview` shows it on http://127.0.0.1:5181.
The built version also opens without network once it has been open for about ten seconds, for example on an underground platform.

## What is where

```
index.html            the page
src/
  main.js             starts everything: first planner and flat map, then the 3D city
  app.js              the views, clicks, links and the clock
  core/               data.js loads the files, planner.js finds the trips
  ui/                 one file per part of the screen: trip, stations, future lines, search, time, ride, exits, sheet on phones ...
  scene/              the 3D city: ground, city, tracks, stations, trains, people, tunnels, landmarks, labels, light, camera
  flat/               the flat map, while the city loads and where 3D can't run
  i18n/               English is in the code; kn.js and hi.js hold Kannada and Hindi
  styles/             CSS; phone.css holds everything that is different on a phone, upright and sideways
  sw.js               lets the built version open without network
public/data/          timetable, map and city, in small files
tests/                planner, words and search tests; lab.html shows the 3D scene alone
tools/                scripts that make public/data (see tools/README.md)
```

## Links

A trip can be shared as a link: `#from=ETCT&to=p:Church Street`. Stations go by their code (`KGWA` is Majestic), places by `p:` and their name.
`#stations` and `#future` open those tabs, `?lang=kn` and `?lang=hi` the other languages.

## Light on every device

- The planner is on screen before the 3D code has loaded. Only the blocks of the city near the view are fetched.
- `src/scene/loop.js` measures each frame and turns down sharpness, shadows and detail in steps when a device can't keep up.
  It draws 30 pictures a second, 15 when nothing moves, and up to 60 while you drag if the device has room for that.
- `src/scene/warm.js` makes the graphics programs ready while the map stands still, so the first flight into the city doesn't stutter.
- Where WebGL 2 is missing, or a part of the 3D view can't run, the flat map stays and everything else works.

## Tests

```bash
node tests/planner.mjs GTFS_FOLDER metro    # also: doors, sense, by
node tests/exits.mjs                        # one letter is one exit, no exit under the tracks
node tests/words.mjs                        # nothing left to translate?
node tests/search.mjs                       # every station found by its name in all three languages
npx eslint .
```

GTFS_FOLDER is the unzipped timetable, see [tools/README.md](tools/README.md).

## Good to know

- Trains follow the timetable. BMRCL has no public live feed, so a delay is not shown.
- Times on the road are averages for the hour, not live traffic.
- The timetable is valid until 5 Dec 2027. [tools/README.md](tools/README.md) says how to put in a new one, and how to add a line that opens.
- Your location stays on the device.
- Not connected with BMRCL.
- The map data in `public/data` and `tools/data` comes from OpenStreetMap and Overture Maps (© OpenStreetMap contributors) and stays under their licence, ODbL 1.0.
  All sources and licences are in [tools/README.md](tools/README.md) and in the app under "About this app".
