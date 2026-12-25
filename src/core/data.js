export const dataUrl = (name) => `${import.meta.env.BASE_URL}data/${name}?v=${import.meta.env.VITE_DATA}`;

const get = async (name, type, priority = 'auto') => {
  const response = await fetch(dataUrl(name), { priority });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return type == 'json' ? response.json() : new Uint8Array(await response.arrayBuffer());
};

export async function loadFirst() {
  const [net, buses] = await Promise.all([get('net.json', 'json'), get('buses.json', 'json')]);
  return { net, buses };
}

export async function loadScene() {
  const [base, map, roads, far, train] = await Promise.all([
    get('base.json', 'json', 'low'),
    ...['map', 'roads', 'far', 'train'].map((name) => get(`${name}.bin`, 'binary', 'low')),
  ]);
  return { base, map, roads, far, train };
}

export const loadNames = () => get('names.json', 'json');

export async function loadLater(target) {
  const [walks, busways] = await Promise.all([get('walks.bin'), get('busways.bin')]);
  Object.assign(target, { walks, busways });
}
