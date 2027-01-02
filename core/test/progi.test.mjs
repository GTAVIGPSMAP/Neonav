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
