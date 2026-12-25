import { splitBlock } from './city-format.js';

const BLOCK = 2000, // metres
  AT_ONCE = 3, // downloads
  PATIENCE = 30000, // milliseconds
  TRY_AGAIN = 10000;

/**
 * Fetches the detailed blocks of the city around the places that are looked at, and drops those not needed for the longest time.
 * Each block has four squares: build(square) turns one into something to draw, drop(result) takes it away again.
 */
export function makeCityLoader({ data, quality, fileUrl }, { build, drop }) {
  const known = new Set(data.base.blocks),
    blocks = new Map(), // name → { neededAt, squares, hasFailed }
    toBuild = [];
  let round = 0,
    downloads = 0,
    missing = 0; // blocks that are needed and not there yet

  const fetchBlock = async (name) => {
    const block = { neededAt: round, squares: [], hasFailed: false },
      stop = new AbortController(),
      timeout = setTimeout(() => stop.abort(), PATIENCE);
    blocks.set(name, block);
    downloads++;
    try {
      const response = await fetch(fileUrl(`city/${name}.bin`), { signal: stop.signal });
      if (!response.ok) throw new Error(response.status);
      for (const square of splitBlock(name, await response.arrayBuffer())) toBuild.push({ name, block, square });
    } catch {
      block.hasFailed = true; // no network: this part stays plain for now
      setTimeout(() => blocks.get(name) == block && blocks.delete(name), TRY_AGAIN);
    }
    clearTimeout(timeout);
    downloads--;
  };
  /** Asks for the blocks within some metres of a point, the closest first. Returns how many of them are still missing */
  const loadAround = (x, z, reach) => {
    const wanted = [],
      steps = Math.ceil(reach / BLOCK),
      [middleX, middleZ] = [Math.floor(x / BLOCK), Math.floor(z / BLOCK)],
      distance = (i, from) => Math.max(0, Math.abs((i + 0.5) * BLOCK - from) - BLOCK / 2);
    let coming = 0;
    for (let i = middleX - steps; i <= middleX + steps; i++)
      for (let j = middleZ - steps; j <= middleZ + steps; j++) {
        const away = Math.hypot(distance(i, x), distance(j, z)),
          name = `${i}_${j}`,
          block = blocks.get(name);
        if (away > reach || !known.has(name)) continue;
        if (block) {
          block.neededAt = round;
          if (block.squares.length < 4 && !block.hasFailed) coming++;
        } else wanted.push({ name, away });
      }
    wanted.sort((a, b) => a.away - b.away);
    for (const { name } of wanted.slice(0, Math.max(0, AT_ONCE - downloads))) fetchBlock(name);
    return coming + wanted.length;
  };
  // never one that is needed now, or it would be fetched again at once
  const dropOldest = () => {
    if (blocks.size <= quality.keptTiles) return;
    let oldest = null;
    for (const [name, { squares, neededAt }] of blocks)
      if (squares.length && neededAt < round && (!oldest || neededAt < oldest.neededAt)) oldest = { name, squares, neededAt };
    if (!oldest) return;
    oldest.squares.forEach(drop);
    blocks.delete(oldest.name);
  };
  const buildNext = () => {
    const { name, block, square } = toBuild.shift();
    if (blocks.get(name) == block) block.squares.push(build(square));
  };
  return {
    loadAround,
    isLoading: () => missing > 0,
    /** Builds what has arrived: one square, or as many as fit into 5 ms */
    build(canTakeTime) {
      if (!toBuild.length) return;
      const start = performance.now();
      do buildNext();
      while (toBuild.length && canTakeTime && performance.now() - start < 5);
    },
    /** places: { x, z, reach } */
    need(places) {
      round++;
      missing = places.reduce((sum, { x, z, reach }) => sum + loadAround(x, z, reach), 0);
      dropOldest();
    },
  };
}
