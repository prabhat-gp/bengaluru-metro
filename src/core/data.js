/* Loads the data files. The first ones are needed before anything can be asked; the scene needs a few more; lines for walks and buses come last. */
export const file = (name) => `${import.meta.env.BASE_URL}data/${name}?v=${import.meta.env.VITE_DATA}`;

const get = async (name, how) => {
  const r = await fetch(file(name));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return how == 'json' ? r.json() : new Uint8Array(await r.arrayBuffer());
};

export async function loadFirst() {
  const [net, buses] = await Promise.all([get('net.json', 'json'), get('buses.json', 'json')]);
  return { net, buses };
}

export async function loadScene() {
  const [base, map, roads, far] = await Promise.all([get('base.json', 'json'), get('map.bin'), get('roads.bin'), get('far.bin')]);
  return { base, map, roads, far, landUrl: file('land.webp') };
}

// areas, lakes and parks with their names in Kannada and Hindi: for the lists and for the map
export const loadNames = () => get('names.json', 'json');

// later: the object the planner looks into for the shapes of walks and bus rides
export async function loadLater(later) {
  const [walks, busways] = await Promise.all([get('walks.bin'), get('busways.bin')]);
  Object.assign(later, { walks, busways });
}
