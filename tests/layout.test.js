import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spreadOverlapping } from '../js/layout.js';

const home = { lat: -32.13, lng: 115.99 };

test('leaves lone items where they are', () => {
  const out = spreadOverlapping([{ id: 'a', lat: 1, lng: 2 }]);
  assert.deepEqual(out, [{ id: 'a', lat: 1, lng: 2 }]);
});

test('spreads stacked items so no two share a spot', () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ id: String(i), ...home }));
  const out = spreadOverlapping(items, 45);
  const keys = new Set(out.map((i) => `${i.lat.toFixed(6)},${i.lng.toFixed(6)}`));
  assert.equal(keys.size, 20);
  // Every item stays within ~3 rings (150 m) of home.
  for (const i of out) {
    const dy = (i.lat - home.lat) * 111320;
    const dx = (i.lng - home.lng) * 111320 * Math.cos((home.lat * Math.PI) / 180);
    assert.ok(Math.hypot(dx, dy) <= 140, `too far: ${Math.hypot(dx, dy)}`);
    assert.ok(Math.hypot(dx, dy) >= 40, 'should not sit on top of home');
  }
});

test('does not mutate the input', () => {
  const items = [{ id: 'a', ...home }, { id: 'b', ...home }];
  spreadOverlapping(items);
  assert.equal(items[0].lat, home.lat);
});
