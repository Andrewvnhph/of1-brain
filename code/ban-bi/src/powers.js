// Hole powers ("chức năng lỗ bi"). Data only; effects are applied by game.js.
(function (BB) {
  const LIST = [
    { code: 'FREE_MOVE', icon: '✥', name: 'Dời bi', desc: 'Dời bi tự do trong 1 bán kính để lấy góc bắn', kind: 'move' },
    { code: 'NO_WIND', icon: '🍃', name: 'Bỏ qua gió', desc: 'Cú bắn kế tiếp không bị gió tác động', kind: 'arm' },
    { code: 'SHIELD', icon: '🛡', name: 'Bất tử', desc: 'Đỡ 1 lần bị bắn trúng (không mất máu)', kind: 'instant' },
    { code: 'POWER_SHOT', icon: '💥', name: 'Bắn mạnh', desc: 'Cú bắn kế tiếp trúng gây 2 sát thương', kind: 'arm' },
    { code: 'HEAL', icon: '❤', name: 'Hồi máu', desc: '+1 máu (tối đa 3)', kind: 'instant' },
  ];
  const CODES = LIST.map((p) => p.code);
  const byCode = (code) => LIST.find((p) => p.code === code);
  const roll = (rng) => rng.pick(CODES);
  BB.powers = { LIST, CODES, byCode, roll };
})((globalThis.BanBi = globalThis.BanBi || {}));
if (typeof module !== 'undefined') module.exports = globalThis.BanBi;
