import test from 'node:test';
import assert from 'node:assert/strict';
import {HemisphereLight} from '../vendor/three.module.js';
import {createDistrictBounce} from './open-world/district-bounce.js';
import {districtBounds} from './open-world/district-zones.mjs';

test('district bounce fades across boundaries and keeps dark and elevated scenes clear', () => {
  const hemi = new HemisphereLight(0x000000, 0x000000), bounce = createDistrictBounce(hemi);
  const [xmin, zmin, xmax, zmax] = districtBounds('housing');
  const z = (zmin + zmax) / 2, x = (xmin + xmax) / 2;
  const outside = bounce.update([xmin - 9, 0, z], 1, 1);
  const border = bounce.update([xmin, 0, z], 1, 1);
  const inside = bounce.update([x, 0, z], 1, 1);
  assert.ok(outside === 0 && inside > border && border > 0);
  assert.ok(hemi.groundColor.r > hemi.color.r && hemi.color.r > 0);
  assert.equal(bounce.update([x, 6, z], 1, 1), 0);
  assert.equal(bounce.update([x, 0, z], 0, 1), 0);
  assert.equal(hemi.groundColor.getHex(), 0);
  assert.equal(hemi.color.getHex(), 0);
  assert.equal(hemi.intensity, 1);
});
