import * as THREE from 'three';
import { clamp } from '../../engine/math.js';
import { floats } from '../../engine/geometry.js';
import { BROKEN, PLAIN, ROUTE, makeBands } from './bands.js';
import outsideVertex from '../shaders/outside.vert.glsl?raw';
import outsideFragment from '../shaders/outside.frag.glsl?raw';
import screenVertex from '../../engine/shaders/screen.vert.glsl?raw';
import veilFragment from '../shaders/veil.frag.glsl?raw';
import edgeFragment from '../shaders/district-edge.frag.glsl?raw';
import footFragment from '../shaders/path-on-foot.frag.glsl?raw';
import roadFragment from '../shaders/path-by-road.frag.glsl?raw';
import platformFragment from '../shaders/path-to-platform.frag.glsl?raw';
import beamVertex from '../shaders/beam.vert.glsl?raw';
import beamFragment from '../shaders/beam.frag.glsl?raw';
import ringVertex from '../shaders/exit-ring.vert.glsl?raw';
import ringFragment from '../shaders/exit-ring.frag.glsl?raw';
import markVertex from '../shaders/station-mark.vert.glsl?raw';
import markFragment from '../shaders/station-mark.frag.glsl?raw';

const LINE_HEIGHT = 12, // metres above the ground
  ROUTE_HEIGHT = 14,
  VEIL = 0.62, // how much of the city fades behind a route
  MOST_MARKS = 220,
  PLAN_DETAILS_FROM = 22000, // metres away: closer than this every station of the plans has its dot
  DARK = [0.07, 0.08, 0.11],
  // the way to and from the metro, and to another platform. step: metres between points, opacity: where something hides it
  PATHS = {
    walk: { fragment: footFragment, order: 42.1, width: 5.6, opacity: 0.5, step: 25 },
    road: { fragment: roadFragment, order: 41.9, width: 5, opacity: 0.5, step: 25 },
    cross: { fragment: platformFragment, order: 60, width: 9, opacity: 0.8, step: 2 },
  };

/** What is drawn on top of the city: lines, the route, the way on foot, station marks, the exit to take, the edge of the district */
export function makeOverlay(world) {
  const { network, planner, lineColours, camera, scene, view, quality, shown, pixelSize, softness } = world,
    { makeMaterial, addMesh, groundPaint, onGround, tracks, plannedTracks, pointAt, toPairs, platforms } = world,
    bands = makeBands(world);

  const thin = (list) => list.filter((_, i) => i % 3 == 0 || i == list.length - 1),
    lines = Object.entries(tracks).map(([line, { ends, points, softPoints }]) => {
      const between = (list) => thin(list.slice(ends[0], ends[1] + 1));
      return bands.add(between(points), { colour: lineColours[line], height: LINE_HEIGHT, farPoints: between(softPoints) });
    }),
    futureLines = plannedTracks.map(({ points, softPoints }, index) =>
      bands.add(thin(points), { colour: network.fut[index].c, height: LINE_HEIGHT, order: 39, farPoints: thin(softPoints) }),
    );
  const isFutureShown = (index) => network.fut[index].year <= shown.futureYear;
  // legs: [line, index of the first station, index of the last one]
  const setRoute = (legs) => {
    shown.route.forEach(bands.remove);
    shown.routeLines = new Set((legs || []).map(([line]) => line));
    shown.route = (legs || []).map(([line, first, last]) => {
      const track = tracks[line],
        [from, to] = [track.stationAt[first], track.stationAt[last]],
        pieces = Math.max(2, Math.ceil(Math.abs(to - from) / 30)),
        points = [],
        farPoints = [];
      for (let i = 0; i <= pieces; i++) {
        const { x, z, index, share } = pointAt(track, from + ((to - from) * i) / pieces, {}),
          [a, b] = [track.softPoints[index], track.softPoints[index + 1]];
        points.push([x, z]);
        farPoints.push([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
      }
      return bands.add(points, { colour: lineColours[line], height: ROUTE_HEIGHT, kind: ROUTE, order: 41, farPoints });
    });
  };
  // over the city. Of the lines, over the ones that are not chosen
  const uVeil = { value: 0 },
    veil = addMesh(
      new THREE.PlaneGeometry(2, 2),
      makeMaterial(screenVertex, veilFragment, groundPaint, { uOpacity: uVeil }),
      40.5,
    );
  let veilShare = 0;
  const drawVeil = (share, dt) => {
    const hasChoice = shown.route.length > 0 || shown.futureLine !== null,
      isWanted = hasChoice || shown.isPlan;
    if (isWanted) veil.renderOrder = hasChoice ? 40.5 : 38.5;
    veilShare += ((isWanted ? 1 : 0) - veilShare) * Math.min(1, dt * 6);
    uVeil.value = VEIL * veilShare * share;
    world.hasVeil = veil.visible = uVeil.value > 0.004;
    shown.isFocused = isWanted && share > 0.3;
  };
  // share: 0 close by, where the tracks themselves are to be seen, to 1 far away
  const drawLines = (share) => {
    const opacity = Math.min(1, share * 3.2),
      hasChoice = shown.route.length > 0 || shown.futureLine !== null;
    for (const line of lines) line.draw(1.2 + 3.2 * share, opacity * (hasChoice ? 0.5 : 1), share > 0);
    for (const leg of shown.route) leg.draw(2 + 4.8 * share, opacity, share > 0);
    futureLines.forEach((line, index) => {
      const isChosen = shown.futureLine == index;
      line.mesh.renderOrder = isChosen ? 41 : 39;
      line.draw(isChosen ? 6 : 4.4, hasChoice && !isChosen ? 0.5 : 1, isFutureShown(index));
    });
  };

  const roundCorners = (points) =>
    points.flatMap(([x, z], i) => {
      const [nextX, nextZ] = points[(i + 1) % points.length];
      return [
        [x * 0.75 + nextX * 0.25, z * 0.75 + nextZ * 0.25],
        [x * 0.25 + nextX * 0.75, z * 0.25 + nextZ * 0.75],
      ];
    });
  const district = (() => {
    const points = toPairs(network.district),
      [first, last] = [points[0], points.at(-1)];
    if (first[0] == last[0] && first[1] == last[1]) points.pop();
    return roundCorners(roundCorners(points));
  })();
  const districtEdge = bands.add([...district, district[0]], { height: 2, order: 38, fragment: edgeFragment }),
    uOutside = { value: 0 },
    outside = (() => {
      const far = 350000,
        corners = [
          [-far, -far],
          [far, -far],
          [far, far],
          [-far, far],
        ],
        toVectors = (points) => points.map(([x, z]) => new THREE.Vector2(x, z)),
        geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        floats(
          [...corners, ...district].flatMap(([x, z]) => [x, 0, z]),
          3,
        ),
      );
      geometry.setIndex(THREE.ShapeUtils.triangulateShape(toVectors(corners), [toVectors(district)]).flat());
      return addMesh(geometry, makeMaterial(outsideVertex, outsideFragment, onGround, { uOpacity: uOutside }), 3);
    })();
  const drawDistrict = () => {
    const share = clamp((view.d - 11000) / 14000);
    districtEdge.draw(6, share, share > 0);
    uOutside.value = share;
    outside.visible = share > 0;
  };

  const uDotSpacing = { value: 10 };
  let paths = [];
  const inSteps = (points, step) => {
    const height = (point) => point[2] ?? 0.5,
      result = [[points[0][0], points[0][1], height(points[0])]];
    points.slice(1).forEach((to, i) => {
      const from = points[i],
        steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step)),
        between = (a, b, share) => a + (b - a) * share;
      for (let k = 1; k <= steps; k++) {
        const share = k / steps;
        result.push([between(from[0], to[0], share), between(from[1], to[1], share), between(height(from), height(to), share)]);
      }
    });
    return result;
  };
  // list: { mode, points, rough, isHideable }. rough: the road is not known, so it is drawn in pieces.
  // isHideable: gone, not faint, where something is in front of it
  const setWalks = (list) => {
    paths.forEach(bands.remove);
    paths = (list || [])
      .filter(({ points }) => points?.length > 1)
      .flatMap(({ mode, points, rough, isHideable }) => {
        const { fragment, order, width, opacity, step } = PATHS[mode] ?? PATHS.road,
          stepped = inSteps(points, step);
        // in front of everything where it is in the open, faint where something hides it
        return (isHideable ? [true] : [false, true]).map((isInOpen) => {
          const kind = rough ? BROKEN : PLAIN,
            path = bands.add(stepped, { kind, order: order + (isInOpen ? 0.1 : 0), fragment, uniforms: { uDotSpacing } });
          path.mesh.material.depthTest = isInOpen;
          if (mode == 'cross') path.mesh.layers.enable(1);
          path.draw(width, isInOpen ? 1 : opacity);
          return path;
        });
      });
  };

  const uFoot = { value: new THREE.Vector3() },
    uRadius = { value: 1 },
    uHeight = { value: 40 },
    beam = [
      addMesh(
        new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0),
        makeMaterial(beamVertex, beamFragment, { ...groundPaint, side: THREE.FrontSide }, { uFoot, uRadius, uHeight }),
        44,
      ),
      addMesh(
        new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        makeMaterial(ringVertex, ringFragment, groundPaint, { uFoot, uRadius }),
        42,
      ),
    ];
  const drawExit = () => {
    const { exit } = shown,
      isVisible = Boolean(exit) && view.d < 5000,
      size = Math.max(1, view.d / 420);
    for (const mesh of beam) mesh.visible = isVisible;
    if (!isVisible) return;
    uFoot.value.set(exit.x, 0, exit.z);
    uRadius.value = 4.6 * size;
    uHeight.value = 95 * size;
  };

  const markGeometry = new THREE.BufferGeometry(),
    numbers = (size) => new THREE.BufferAttribute(new Float32Array(MOST_MARKS * size), size).setUsage(THREE.DynamicDrawUsage),
    [markPlaces, markLooks] = [numbers(3), numbers(4)],
    uPixelRatio = { value: 1 };
  markGeometry.setAttribute('position', markPlaces);
  markGeometry.setAttribute('aMark', markLooks);
  const marks = new THREE.Points(markGeometry, makeMaterial(markVertex, markFragment, { ...groundPaint }, { uPixelRatio }));
  marks.frustumCulled = false;
  marks.renderOrder = 43;
  scene.add(marks);

  // colours of the rings, as seen on the screen
  const ringColours = Object.fromEntries(
    Object.entries(lineColours).map(([line, hex]) => [
      line,
      [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) * 0.86),
    ]),
  );
  // on the line, also where the line is drawn with round corners
  const farPlaces = planner.stations.map(({ i, lines: stationLines }) => {
    const places = stationLines.map((line) => {
      const { stationAt, softPoints } = tracks[line],
        { index, share } = pointAt(tracks[line], stationAt[i], {});
      return softPoints[share > 0.5 ? index + 1 : index];
    });
    return [0, 1].map((axis) => places.reduce((sum, place) => sum + place[axis], 0) / places.length);
  });
  /** Where a station is drawn at the moment: [x, z] */
  const shownPlace = (station) => {
    const [{ x, z }] = platforms[station],
      [farX, farZ] = farPlaces[station];
    return [x + (farX - x) * softness.value, z + (farZ - z) * softness.value];
  };
  const plannedPlaces = plannedTracks.map(({ points, softPoints, stops }) =>
    stops.map(({ piece }) => [...points[piece], ...softPoints[piece]]),
  );
  /** The same for a station that is not built yet */
  const shownPlannedPlace = (line, station) => {
    const [x, z, farX, farZ] = plannedPlaces[line][station];
    return [x + (farX - x) * softness.value, z + (farZ - z) * softness.value];
  };
  // on the map of the plans only the ends and the stations where lines meet have a dot, until it is close. With one line chosen: only its own
  const isLeftOutOfPlan = (isKey) => shown.isPlan && (shown.futureLine !== null || (!isKey && view.d > PLAN_DETAILS_FROM));
  const isLineEnd = ({ i, lines: ids }) => ids.some((id) => [network.lines[id].st[0], network.lines[id].st.at(-1)].includes(i));
  const markSize = (isMarked, isInterchange) => {
    if (isMarked) return 7.5;
    if (isInterchange) return 6.4;
    return view.d > 40000 ? 2.9 : view.d > 22000 ? 3.3 : view.d > 12000 ? 3.9 : 4.6;
  };
  const drawMarks = (share) => {
    let count = 0;
    const add = (x, z, radius, colour) => {
      if (count == MOST_MARKS) return;
      markPlaces.array.set([x, LINE_HEIGHT, z], count * 3);
      markLooks.array.set([...colour, radius], count * 4);
      count++;
    };
    if (share > 0) {
      const reach = Math.max(4200, view.d * 2.4);
      for (const station of planner.stations) {
        const { i, lines: stationLines } = station,
          [x, z] = shownPlace(i),
          isLeftOut = shown.only ? !shown.only.has(i) : isLeftOutOfPlan(stationLines.length > 1 || isLineEnd(station));
        if (isLeftOut || Math.hypot(x - camera.position.x, z - camera.position.z) > reach) continue;
        const isMarked = shown.marked.has(i),
          isInterchange = stationLines.length > 1,
          colour = isMarked || isInterchange ? DARK : ringColours[stationLines[0]];
        add(x, z, markSize(isMarked, isInterchange) * (0.5 + share * 0.5), colour);
      }
      network.fut.forEach(({ st, k }, index) => {
        if (!isFutureShown(index)) return;
        st.forEach((_, station) => {
          const { isKey, isDouble } = plannedTracks[index].stops[station];
          if (shown.futureLine === index || !(isDouble || isLeftOutOfPlan(isKey)))
            add(...shownPlannedPlace(index, station), 3.8, ringColours[k]);
        });
      });
    }
    markGeometry.setDrawRange(0, count);
    marks.visible = count > 0;
    markPlaces.needsUpdate = markLooks.needsUpdate = true;
    uPixelRatio.value = quality.pixelRatio;
  };

  const draw = (dt) => {
    const share = clamp((view.d - 1100) / 2400);
    drawVeil(share, dt);
    drawLines(share);
    drawDistrict();
    if (paths.length) uDotSpacing.value = 17 * 2 ** Math.round(Math.log2(Math.max(0.2, pixelSize.value * view.d)));
    drawExit();
    drawMarks(share);
  };
  Object.assign(world, { district, isFutureShown, isLeftOutOfPlan, shownPlace, shownPlannedPlace });
  return { draw, setRoute, setWalks };
}
