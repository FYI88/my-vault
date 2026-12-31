import assert from 'node:assert/strict';
import test from 'node:test';
import { makeStars } from '../src/sky.mjs';

test('the sky is the same every time, stays in bounds and stays small', () => {
  const stars = makeStars(300);
  assert.deepEqual(stars, makeStars(300));
  assert.ok(stars.every((s) => s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1 && s.radius < 1.7));
  const big = stars.filter((s) => s.cross).length;
  assert.ok(big > 0 && big < 45, 'only a few bright stars: ' + big);
});
