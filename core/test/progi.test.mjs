import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bumpOf, bumpShape, bumpHeight, calmNodes } from '../../progi.js';
test('próg: rodzaj z mapy, wymiary typowe, materiał z opisu', () => {
  const b = bumpOf({ traffic_calming: 'bump' }); assert.equal(b.len, 0.9); assert.equal(b.stuff, 'rubber'); assert.equal(bumpOf({ traffic_calming: 'hump', surface: 'asphalt' }).stuff, 'tar'); assert.equal(bumpOf({ traffic_calming: 'table' }).stuff, 'block');
  assert.equal(bumpOf({ traffic_calming: 'island' }), null); assert.equal(bumpOf({}), null); assert.equal(bumpOf({ traffic_calming: 'table' }, 12).len, 12); assert.equal(bumpOf({ traffic_calming: 'bump', direction: 'forward' }).side, 1); assert.equal(bumpOf({ traffic_calming: 'bump', direction: 'both' }).side, 0);
});
test('próg: wysokość rośnie od zera i mieści się pod wstęgą trasy, a bryła w jezdni', () => {
  for (const kind of ['bump', 'hump', 'table', 'cushion']) {
    const b = bumpOf({ traffic_calming: kind }); assert.ok(Math.abs(bumpHeight(b, 0)) < 1e-9 && Math.abs(bumpHeight(b, b.len / 2) - b.h) < 1e-9 && bumpHeight(b, b.len + 1) === 0);
    const P = bumpShape(b, { half: 3, lanes: 2, zebra: kind === 'table' }).flatMap((q) => q.p); assert.ok(P.length > 12); for (const [s, x, y] of P) assert.ok(Math.abs(x) <= 3 && Math.abs(s) <= b.len / 2 + 1e-9 && y >= 0 && y < 0.13 && [s, x, y].every(Number.isFinite), kind);
  }
  const half = bumpShape(bumpOf({ traffic_calming: 'bump', direction: 'forward' }), { half: 3 }); assert.ok(half.flatMap((q) => q.p).every(([, x]) => x > -0.2));
});
test('progi: ten sam węzeł z dwóch źródeł liczy się raz', () => {
  const n = (id, t) => ({ type: 'node', id, tags: t }); assert.equal(calmNodes([n(1, { traffic_calming: 'table', highway: 'crossing' }), n(2, { highway: 'crossing' })], [n(1, { traffic_calming: 'table' }), n(3, { traffic_calming: 'hump' })]).length, 2);
});
import { createBumpRide, groundAt } from '../../progi.js';
import { testStep } from '../../testride.js';
test('przejazd przez próg: przód w górę, potem tył, na końcu spokój', () => {
  const b = { x: 0, z: 0, u: [0, -1], half: 3, b: bumpOf({ traffic_calming: 'table' }) }, r = createBumpRide(); assert.equal(groundAt([b], 0, 0), 0.1); assert.equal(groundAt([b], 4, 0), 0); let up = 0, down = 0, top = 0, sway = 0, o;
  for (let z = 15, i = 0; i < 400; i++, z -= 7 / 60) { o = r.step({ bumps: [b], x: 0, z, dir: [0, -1], dt: 1 / 60 }); if (o.pitch > 0.03 && !up) up = z; if (o.pitch < -0.03 && !down) down = z; top = Math.max(top, o.y); sway = Math.max(sway, Math.abs(o.sway)); }
  assert.ok(up > 2 && down < 0 && up > down); assert.ok(Math.abs(top - 0.1) < 0.01 && sway > 0.005 && sway <= 0.05); assert.ok(o.y === 0 && o.pitch === 0 && Math.abs(o.sway) < 1e-3);
});
test('jazda próbna zwalnia przed progiem', () => { let v = 0, at = 0, min = 99; for (let i = 0; i < 1200; i++) { v = testStep(v, 0.05, { at, bumps: [250] }); at += v * 0.05; if (Math.abs(at - 250) < 3) min = Math.min(min, v); } assert.ok(min < 7 && min > 4 && v > 10); });
