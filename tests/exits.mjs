// Are the exits right? One letter is one exit, nothing ends under the tracks, foot bridges start at the station and walks at the exit.
// node tests/exits.mjs
import fs from 'node:fs';
import { makePlanner } from '../src/core/planner.js';

const read = (f) => fs.readFileSync(new URL('../public/data/' + f, import.meta.url)),
  N = JSON.parse(read('net.json')),
  P = makePlanner(N, JSON.parse(read('buses.json')), {}),
  bad = [],
  far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// how far a point is from the tracks of a station
const track = (s, q) => {
  let d = 1e9;
  for (const l of Object.values(N.lines))
    if (l.st.includes(s))
      for (let i = 0; i < l.path.length - 3; i += 2) {
        const [ax, az, bx, bz] = l.path.slice(i, i + 4),
          u = Math.max(
            0,
            Math.min(1, ((q[0] - ax) * (bx - ax) + (q[1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)),
          );
        d = Math.min(d, far(q, [ax + (bx - ax) * u, az + (bz - az) * u]));
      }
  return d;
};
// new stations whose exits nobody has put on the map yet
const NONE = 'SGRC NSPL IIMB HIMU'.split(' ');
let exits = 0,
  bridges = 0;
for (const s of P.S) {
  const g = P.ways(s.i),
    say = (t) => bad.push(`${s.name}: ${t}`);
  exits += g.length;
  if (!g.length != NONE.includes(s.id)) say(g.length ? 'has exits now, take it off the list in this test' : 'has no exits');
  const letters = g.map((o) => o.l).filter(Boolean);
  if (new Set(letters).size != letters.length) say('a letter stands for two exits: ' + letters);
  for (const { l, ends } of g) {
    const name = l || 'without a letter';
    if (ends.length > 2) say(`exit ${name} comes down in ${ends.length} places`);
    if (ends.length == 2 && far([ends[0].x, ends[0].z], [ends[1].x, ends[1].z]) < 30)
      say(`exit ${name} is there twice, a few metres apart`);
    for (const e of ends) {
      const p = e.over?.p || [];
      if (far([e.x, e.z], [s.x, s.z]) > 260) say(`exit ${name} is far away`);
      if (!s.ug && !p.length && track(s.i, [e.x, e.z]) < 10.5) say(`exit ${name} is under the tracks`);
      if (!p.length) continue;
      bridges++;
      if (far(p[0], [s.x, s.z]) > 95) say(`the foot bridge of exit ${name} does not start at the station`);
      if (far(p.at(-1), [e.x, e.z]) > 2) say(`the foot bridge of exit ${name} does not end at the exit`);
      if (e.over.far && !e.over.r) say(`exit ${name} is across a road without a name`);
    }
  }
}
console.log(`${P.S.length} stations, ${exits} exits, ${bridges} ways over foot bridges, ${bad.length} wrong`);
bad.forEach((b) => console.log('  ' + b));
process.exitCode = bad.length ? 1 : 0;
