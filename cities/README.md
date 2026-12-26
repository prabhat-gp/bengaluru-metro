# What belongs to one city

`src/engine/` draws any city. What is only so in Bangalore is in `cities/bangalore/`, and its data in `public/data/bangalore/`.

| File          | What it holds                                                                           |
| ------------- | --------------------------------------------------------------------------------------- |
| `city.json`   | Name, middle, metres in a degree, and the squares of 1 km it covers. Scripts use it too |
| `index.js`    | Titles, languages, shop signs, bus stops, credits. Loaded first, so without models      |
| `metro.js`    | Lines and stations as the planner and the map show them, and the future lines           |
| `sights.js`   | The tour: where the camera stands for each landmark                                     |
| `scene.js`    | What only the 3D view needs, loaded after the planner: the files below                  |
| `landmarks/`  | Landmarks, built from simple pieces                                                     |
| `airport/`    | Both terminals of the airport, its tower, plaza, jet bridges and planes                 |
| `build.json`  | For `tools/build_airport_town.py`: what to draw around the airport                      |
| `areas.js`    | Lawns, squares and parked vehicles around them                                          |
| `vehicles.js` | Buses, autos and cars, and how often each is seen                                       |
| `film/`       | The flight at the start of a visit: day, dusk and night, for wide and tall screens      |
| `pictures/`   | Where the film cannot play: its last view as a picture                                  |

Places are in metres from the middle of the city: x to the east, z to the south.
Nothing in this folder may import `src/core/city.js` or `src/core/city-scene.js`: they import this folder.
