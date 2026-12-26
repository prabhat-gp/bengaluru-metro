import { clamp } from '../../engine/math.js';

const EDGE = 6, // pixels between a sign and the edge of the screen
  TIP = 7, // the point at the bottom of a sign
  TIP_ROOM = 16; // it stays this far from the corners

export const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const place = (element, x, y) => (element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
const show = (element, isVisible) => (element.style.display = isVisible ? '' : 'none');

/** Signs that stay upright on the screen: exits, start and destination, the train of your trip, and where you are */
export function makeSigns(world, labelBox) {
  const { camera, view, rig, shown, on, screen, toScreen, pixelSize, drawnTrains } = world;
  const newElement = (className, html) => {
    const element = document.createElement('span');
    element.className = className;
    element.innerHTML = html;
    labelBox.append(element);
    return element;
  };

  let signs = [];
  // each { x, y, z, html, className, exitKey, below, maxDistance, givesWay }. below: its point is at the top.
  // givesWay: it also keeps clear of the signs before it in the list
  const setTags = (list) => {
    for (const { element } of signs) element.remove();
    signs = (list || []).map(({ html, className = '', exitKey, below, ...sign }) => {
      const element = newElement(`map-sign ${className}${below ? ' below' : ''}`, html);
      if (exitKey !== undefined) element.dataset.exit = exitKey;
      return {
        y: 5,
        maxDistance: Infinity,
        ...sign,
        element,
        isUsuallyBelow: Boolean(below),
        isBelow: Boolean(below),
        shift: 0,
        width: 0,
      };
    });
  };
  const drawSign = (sign, canMove) => {
    const at = toScreen(sign.x, sign.y, sign.z),
      isVisible = view.d < sign.maxDistance && at.isAhead && Math.abs(at.across) < 1.1 && Math.abs(at.up) < 1.2;
    if (isVisible != sign.isVisible) show(sign.element, (sign.isVisible = isVisible));
    if (!isVisible) return;
    if (!sign.width) {
      sign.width = sign.element.offsetWidth;
      sign.height = sign.element.offsetHeight;
    }
    const { element, width, height } = sign,
      half = width / 2,
      most = Math.max(0, half - TIP_ROOM),
      // shift: -1 to 1, how far it stands to the left or right of its place
      asideAt = (shift) =>
        clamp(Math.max(half + EDGE - at.x, Math.min(screen.width - half - EDGE - at.x, shift * most)), -most, most),
      topAt = (isBelow) => (isBelow ? at.y + TIP : at.y - height - TIP);
    if (canMove && on.avoid) {
      // where a button or the panel would cover the sign, it goes to the other side of its place, or to the left or right of it
      const usual = sign.isUsuallyBelow,
        choices = [0, -1, 1].flatMap((shift) => [usual, !usual].map((isBelow) => ({ shift, isBelow })));
      const isFree = ({ shift, isBelow }) => {
        const left = at.x + asideAt(shift) - half,
          top = topAt(isBelow);
        return !on.avoid([left, top, left + width, top + height]);
      };
      const before = sign.givesWay ? signs.slice(0, signs.indexOf(sign)).filter((other) => other.isVisible && other.box) : [];
      const isClear = ({ shift, isBelow }) => {
        const left = at.x + asideAt(shift) - half,
          top = topAt(isBelow);
        return !before.some(({ box }) => overlap(box, [left, top, left + width, top + height]));
      };
      const free = choices.filter(isFree),
        { shift, isBelow } = free.find(isClear) || free[0] || choices[0];
      if (isBelow != sign.isBelow) element.classList.toggle('below', (sign.isBelow = isBelow));
      sign.shift = shift;
    }
    const aside = asideAt(sign.shift),
      left = at.x + aside - half,
      top = topAt(sign.isBelow);
    if (aside != sign.aside) element.style.setProperty('--shift', `${-(sign.aside = aside).toFixed(1)}px`);
    sign.box = [left - 4, top - 1, left + width + 4, top + height + TIP + 4];
    place(element, left, top);
  };
  const boxes = () => signs.filter((sign) => sign.isVisible).map((sign) => sign.box);

  let yourTrain = null; // { element, width, isVisible, box }
  const drawYourTrain = (isBelow, name) => {
    const train =
      !isBelow &&
      !rig.following &&
      shown.tripRuns.size > 0 &&
      view.d > 900 &&
      drawnTrains.find((q) => q.canBePicked && shown.tripRuns.has(q.train.run));
    let isVisible = false;
    if (train) {
      yourTrain ??= { element: newElement('map-sign my-train', ''), isVisible: true };
      if (!yourTrain.width) {
        yourTrain.element.textContent = name;
        yourTrain.width = yourTrain.element.offsetWidth;
      }
      const { x, y, isAhead } = toScreen(train.x, 13, train.z),
        half = yourTrain.width / 2 + 4,
        isOnScreen = isAhead && x > half && x < screen.width - half && y > 4 && y < screen.height - 50;
      yourTrain.box = [x - half, y + 18, x + half, y + 52];
      // not over the exit, the start or the destination
      isVisible =
        isOnScreen && !on.avoid?.([x - half, y - 12, x + half, y + 50]) && !boxes().some((box) => overlap(yourTrain.box, box));
      place(yourTrain.element, x, y);
    }
    if (yourTrain && isVisible != yourTrain.isVisible) show(yourTrain.element, (yourTrain.isVisible = isVisible));
  };

  let me = null; // { element, position }
  // position: { x, z, r }, with r how many metres it may be off, or null
  const showMe = (position) => {
    if (position) me ??= { element: newElement('my-position', '<i></i>') };
    if (me) me.position = position;
  };
  const drawMe = (isBelow) => {
    if (!me) return;
    const { element, position } = me,
      at = position && toScreen(position.x, 1, position.z),
      isVisible = Boolean(at) && !isBelow && at.isAhead;
    show(element, isVisible);
    if (!isVisible) return;
    place(element, at.x, at.y);
    const away = Math.hypot(position.x - camera.position.x, camera.position.y, position.z - camera.position.z),
      width = (2 * position.r) / (pixelSize.value * away),
      circle = element.firstChild;
    circle.style.width = `${Math.min(3000, width).toFixed()}px`;
    circle.style.height = `${Math.min(3000, width * Math.sin(view.p)).toFixed()}px`;
    show(circle, width > 26);
  };

  return {
    setTags,
    showMe,
    /** What the names on the map have to leave free */
    boxes: () => (yourTrain?.isVisible ? [yourTrain.box, ...boxes()] : boxes()),
    rename() {
      if (yourTrain) yourTrain.width = 0;
    },
    draw(canMove, isBelow, yourTrainName) {
      for (const sign of signs) drawSign(sign, canMove);
      drawYourTrain(isBelow, yourTrainName);
      drawMe(isBelow);
    },
  };
}
