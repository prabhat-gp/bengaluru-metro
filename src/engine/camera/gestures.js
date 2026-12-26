import * as THREE from 'three';
import { clamp, wrapAngle } from '../math.js';

const MOVED = 5, // pixels: less is a tap
  TAP_TIME = 500,
  STILL = 90, // milliseconds without a move before letting go: the map stays where it is
  KEY_STEP = 70,
  WHEEL_LINE = 18; // pixels, for a wheel that counts in lines

/** Dragging, turning and zooming by hand: with a mouse, fingers, a wheel or keys */
export function listenToGestures(world) {
  const { canvas, screen, camera, rig, view, on } = world,
    { pointers } = rig,
    toGround = new THREE.Vector3();
  let moved = 0,
    movedAt = 0,
    pressedAt = 0;

  const groundAt = (x, y) => {
    toGround
      .set((x / screen.width) * 2 - 1, 1 - (y / screen.height) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position);
    const reach = -camera.position.y / toGround.y;
    return toGround.y < -0.01 && reach < view.d * 4
      ? { x: camera.position.x + toGround.x * reach, z: camera.position.z + toGround.z * reach }
      : null;
  };
  // towards a point on the screen, as maps do
  const zoom = (factor, x, y) => {
    if (rig.free) return rig.free.zoom(factor);
    rig.stopTour();
    rig.release();
    const point = !rig.following && x !== undefined && groundAt(x, y),
      before = view.d;
    rig.flight = null;
    view.d *= factor;
    rig.keepInBounds();
    if (point) {
      const share = view.d / before;
      view.x = point.x + (view.x - point.x) * share;
      view.z = point.z + (view.z - point.z) * share;
      rig.keepInBounds();
    }
    rig.poke();
  };

  const onDown = ({ pointerId, clientX, clientY }) => {
    pointers.set(pointerId, { x: clientX, y: clientY });
    try {
      canvas.setPointerCapture(pointerId);
    } catch {}
    if (pointers.size == 1) {
      moved = 0;
      pressedAt = performance.now();
    } else moved = Infinity;
    rig.slide = [0, 0];
    rig.poke();
  };
  const drag = (event, dx, dy) => {
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < MOVED) return false;
    if (rig.free) {
      rig.free.turn(dx, dy);
      return true;
    }
    rig.stopTour();
    rig.flight = null;
    rig.release();
    if (rig.following || event.buttons == 2 || event.shiftKey || event.ctrlKey || event.metaKey) rig.turn(dx, dy);
    else {
      rig.pan(dx, dy);
      rig.slide = [rig.slide[0] * 0.5 + dx * 0.5, rig.slide[1] * 0.5 + dy * 0.5];
    }
    movedAt = performance.now();
    return true;
  };
  const pinch = (pointer, before, dx, dy) => {
    const other = [...pointers.values()].find((q) => q != pointer),
      spread = ({ x, y }) => ({ angle: Math.atan2(y - other.y, x - other.x), size: Math.hypot(x - other.x, y - other.y) }),
      from = spread(before),
      to = spread(pointer),
      box = canvas.getBoundingClientRect();
    zoom(from.size / Math.max(to.size, 1), (pointer.x + other.x) / 2 - box.left, (pointer.y + other.y) / 2 - box.top);
    if (rig.free) return rig.free.turn(dx / 2, dy / 2);
    view.a += wrapAngle(to.angle - from.angle);
    if (!rig.following) rig.pan(dx / 2, 0);
    view.p += dy * 0.0022;
    rig.keepInBounds();
  };
  const onMove = (event) => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    const before = { ...pointer },
      dx = event.clientX - pointer.x,
      dy = event.clientY - pointer.y;
    if (pointers.size < 3) Object.assign(pointer, { x: event.clientX, y: event.clientY });
    if (pointers.size == 1 && !drag(event, dx, dy)) return;
    if (pointers.size == 2) pinch(pointer, before, dx, dy);
    rig.poke();
    on.move?.();
  };
  const onUp = ({ pointerId, type, button, clientX, clientY }) => {
    if (!pointers.delete(pointerId)) return;
    const now = performance.now();
    if (now - movedAt > STILL) rig.slide = [0, 0];
    if (!rig.free && !pointers.size && moved < MOVED && now - pressedAt < TAP_TIME && type == 'pointerup' && button == 0) {
      const box = canvas.getBoundingClientRect();
      rig.slide = [0, 0];
      on.pick?.(world.pickAt(clientX - box.left, clientY - box.top));
    }
    rig.poke();
  };
  const onWheel = (event) => {
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode == 1 ? WHEEL_LINE : 1);
    zoom(Math.exp(clamp(pixels, -90, 90) * (event.ctrlKey ? 0.0095 : 0.0021)), event.offsetX, event.offsetY);
    on.move?.();
  };
  const onDoubleClick = ({ offsetX, offsetY }) => {
    const point = groundAt(offsetX, offsetY);
    if (rig.free) return;
    if (point && !rig.following) rig.goTo({ ...point, d: view.d * 0.45 }, 700);
    rig.poke();
  };

  const keys = {
    ArrowLeft: () => rig.pan(KEY_STEP, 0),
    ArrowRight: () => rig.pan(-KEY_STEP, 0),
    ArrowUp: () => rig.pan(0, KEY_STEP),
    ArrowDown: () => rig.pan(0, -KEY_STEP),
    '+': () => zoom(0.8),
    '=': () => zoom(0.8),
    '-': () => zoom(1.25),
    q: () => rig.turn(30, 0),
    e: () => rig.turn(-30, 0),
    r: () => rig.turn(0, 30),
    f: () => rig.turn(0, -30),
  };
  const onKey = (event) => {
    const move = Object.hasOwn(keys, event.key) && keys[event.key];
    if (!move || rig.free || event.metaKey || event.ctrlKey) return; // on its own way the camera has other keys: ui/camera.js
    rig.stopTour();
    event.preventDefault();
    rig.flight = null;
    move();
    rig.poke();
    on.move?.();
  };

  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('keydown', onKey);
}
