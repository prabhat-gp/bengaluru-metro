# Bengaluru Metro 3D

Plan a trip on Bengaluru's metro from door to door, and watch the trains move through a 3D city.

![A train on the Purple Line](docs/city.webp)

- **Trips from door to door:** the best way over one, two or more lines, with platforms, changes and fares.
- **The right exit:** which gate to take, what is near it, and which ones have a lift.
- **Ride along:** follow the train of your trip from the platform to the exit, through the tunnels too.
- **Stations:** the next and the last trains, for every direction.
- **Future lines:** what opens where, and when, up to 2033.
- **Explore the city:** fly, walk, drive an auto, follow a bus, or take the tour of the landmarks.
- In English, Kannada and Hindi, on laptops and phones. Once opened, it works without network.

![A trip with two changes](docs/trip.webp)

## Quick start

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5180.

| Command           | What it does                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`     | Starts the app and updates it while you edit                                                                         |
| `npm run build`   | Builds the site into `dist/`: plain files for any web server (the link on `404.html` goes to the root of the domain) |
| `npm run preview` | Shows the built site on http://127.0.0.1:5181                                                                        |
| `npm test`        | Tests the trips, exits, search, translations and the city                                                            |
| `npm run format`  | Formats all files                                                                                                    |
| `npm run check`   | Formatting, lint, tests and build: run it before you commit                                                          |

## Deploy

A merge to `main` puts the site on https://bangalore-metro.pages.dev: `.github/workflows/deploy.yml` runs the checks, builds the site and uploads it. A failed check stops it, and the site stays as it was. The repository needs two secrets, `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages, Edit) and `CLOUDFLARE_ACCOUNT_ID`.

## Structure

```
src/
  start.js       the opening film at once, then the rest
  main.js        starts the planner and a flat map first, then the 3D city
  app.js         clicks, keys and links
  state.js       what is open and chosen at the moment
  world.js       puts the 3D view together: engine, metro and city
  core/          loads the data and the city
  ui/            the panel, one file for each part of it
  engine/        what every city could share: picture, light, camera, houses, streets, traffic, shaders
  metro/         trains, stations, tunnels, and the planner of the trips
  i18n/          Kannada and Hindi; the English text is the key
  styles/        phone.css holds what is different on a phone
  sw.js          keeps the site for use without network
cities/bangalore/   what only this city has: landmarks, parks, vehicles, the tour
public/data/bangalore/   timetable, map, city, airport and the model of the trains
tests/
tools/           makes the files in public/data, and the trees and clouds
```

## Links

| Address                         | Opens                                                             |
| ------------------------------- | ----------------------------------------------------------------- |
| `#from=ETCT&to=p:Church Street` | A trip, from a station (by its code) to a place (`p:` and a name) |
| `#stations`, `#future`          | A tab                                                             |
| `?lang=kn`, `?lang=hi`          | A language                                                        |

## Good to know

- Trains follow the timetable, which is valid until 5 December 2027. BMRCL has no public live feed, so delays are not shown.
- Times on the road are averages for the hour. The location of a person stays on the device.
- Microsoft Clarity counts visits, only on the live address (`src/ui/visits.js`). All words on the page are masked.
- The 3D view measures itself and lowers its detail on slow devices. Without WebGL 2 the flat map stays, and everything else works.
- [tools/README.md](tools/README.md) says how to put in a new timetable or a line that opens.

## Sources

Map data © OpenStreetMap contributors and Overture Maps, under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
Timetable: BMRCL, through [bmrcl-gtfs](https://github.com/Vonter/bmrcl-gtfs). All sources and licences are in [tools/README.md](tools/README.md).
This project is not connected with BMRCL.
