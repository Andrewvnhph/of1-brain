// Seeded PRNG (mulberry32): same seed -> same wind / powers -> reproducible tests and replays.
(function (BB) {
  function create(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      next,
      range: (min, max) => min + (max - min) * next(),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
    };
  }
  BB.rng = { create };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
