const test = require('node:test');
const assert = require('node:assert/strict');
const { run } = require('./playtest');

test('bot-vs-bot: every match ends, first-mover advantage stays fair', () => {
  const r = run(60);
  assert.equal(r.finished, r.matches, 'no stuck / endless match');
  const fw = Number(r.firstPlayerWinRate);
  assert.ok(fw > 0.3 && fw < 0.7, `first player win rate ${fw}`);
  assert.ok(Number(r.avgShots) < 150, `matches too long: ${r.avgShots} shots`);
  assert.ok(Number(r.avgHolePowers) > 0, 'hole powers should come up in play');
  assert.ok(Number(r.avgEvents) > 0, 'random events should happen');
  assert.ok(Number(r.avgPickups) >= 0.1, `power tokens should get picked up (${r.avgPickups})`);
  assert.ok(Number(r.avgSinks) > 0, 'sinkholes should matter');
  assert.ok(Number(r.avgLobs) > 0 && Number(r.avgLobHits) > 0, `lob shots should be used and land hits (${r.avgLobs} / ${r.avgLobHits})`);
});

test('v4 blast makes the follow-up shot after a hit harder (farther and missed more often)', () => {
  const { run } = require('./playtest');
  const on = run(80);
  const off = run(80, { blast: false });
  assert.equal(on.finished, 80);
  assert.ok(Number(on.followUpGap) > 2 * Number(off.followUpGap), `gap ${on.followUpGap} vs ${off.followUpGap}`);
  assert.ok(Number(on.followUpHitRate) < Number(off.followUpHitRate) - 0.1, `hit rate ${on.followUpHitRate} vs ${off.followUpHitRate}`);
  const fp = Number(on.firstPlayerWinRate);
  assert.ok(fp >= 0.3 && fp <= 0.7, `first player win rate ${fp}`);
});
