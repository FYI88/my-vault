import assert from 'node:assert/strict';
import test from 'node:test';
import { zoomAt, clampPan, fitScale, clockTime } from '../src/viewer.mjs';

test('zooming keeps the point under the pointer in place', () => {
  const before = { scale: 0.5, x: 20, y: -10 };
  const after = zoomAt(before, 1.5, 120, 40);
  const photoPoint = (v) => [(120 - v.x) / v.scale, (40 - v.y) / v.scale];
  assert.deepEqual(photoPoint(after), photoPoint(before));
});

test('a photo cannot be dragged off the stage', () => {
  assert.equal(clampPan(900, 1000, 600), 200);
  assert.equal(clampPan(-900, 1000, 600), -200);
  assert.equal(clampPan(50, 400, 600), 0, 'a photo that fits stays centred');
});

test('photos shrink to fit but small ones are not blown up', () => {
  assert.equal(fitScale(4000, 1000, 1000, 800), 0.25);
  assert.equal(fitScale(120, 120, 1000, 800), 1);
  assert.equal(fitScale(0, 0, 1000, 800), 1);
});

test('clock times read naturally, including unknown lengths', () => {
  assert.deepEqual([0, 9.9, 75, 3725, NaN, Infinity].map(clockTime), ['0:00', '0:09', '1:15', '1:02:05', '0:00', '0:00']);
});
