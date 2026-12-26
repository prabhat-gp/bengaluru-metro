import { CITY } from './city.js';

export const dataUrl = (name) => `${import.meta.env.BASE_URL}data/${CITY.id}/${name}?v=${import.meta.env.VITE_DATA}`;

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
  const [base, street, airport, map, roads, far, paths, train] = await Promise.all([
    get('base.json', 'json', 'low'),
    get('street.json', 'json', 'low'),
    CITY.hasAirport ? get('airport.json', 'json', 'low') : null,
    ...['map', 'roads', 'far', 'paths', 'train'].map((name) => get(`${name}.bin`, 'binary', 'low')),
  ]);
  return { base, street, airport, map, roads, far, paths, train };
}

export const loadNames = () => get('names.json', 'json');

export async function loadLater(target) {
  const [walks, busways] = await Promise.all([get('walks.bin'), get('busways.bin')]);
  Object.assign(target, { walks, busways });
}
