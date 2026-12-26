// Deterministic seeded PRNG utilities (SplitMix32 + Mulberry32)

export function hashSeed(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (Math.floor(input) >>> 0) || 0x9e3779b9;
  }
  const str = String(input ?? '1');
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export function createRng(seedInput = 1) {
  let state = hashSeed(seedInput);

  function nextUint32() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  function next() {
    return nextUint32() / 4294967296;
  }

  function range(min, max) {
    return min + (max - min) * next();
  }

  function int(min, maxInclusive) {
    return Math.floor(next() * (maxInclusive - min + 1)) + min;
  }

  function chance(probability) {
    return next() < probability;
  }

  function pick(array) {
    if (!array || array.length === 0) return undefined;
    return array[Math.floor(next() * array.length)];
  }

  function shuffle(array) {
    const copy = array.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function fork(salt = 1) {
    return createRng((nextUint32() ^ hashSeed(salt)) >>> 0);
  }

  return {
    next,
    nextUint32,
    range,
    int,
    chance,
    pick,
    shuffle,
    fork,
  };
}

export function tileHash(x, y, salt = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
