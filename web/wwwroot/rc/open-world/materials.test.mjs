import test from 'node:test';
import assert from 'node:assert/strict';
import {SURFACE_NAMES, generateSurface} from './materials.mjs';
import * as T from '../../vendor/three.module.js';
import {createDistrictFinish, createSurfaceMaps} from './materials.js';
test('surface sets are finite, deterministic, periodic and distinct', () => {
  const all = [];
  for (const k of SURFACE_NAMES) {
    const a = generateSurface(k),
      b = generateSurface(k);
    assert.deepEqual(a.albedo, b.albedo);
    for (const data of [a.albedo, a.roughness, a.normal]) {
      assert.ok(data.every(Number.isFinite));
      for (let y = 0; y < 128; y++)
        assert.deepEqual(
          [...data.slice(y * 128 * 4, y * 128 * 4 + 4)],
          [...data.slice((y * 128 + 127) * 4, (y * 128 + 127) * 4 + 4)]
        );
      for (let x = 0; x < 128; x++)
        assert.deepEqual(
          [...data.slice(x * 4, x * 4 + 4)],
          [...data.slice((127 * 128 + x) * 4, (127 * 128 + x) * 4 + 4)]
        );
    }
    all.push(a.albedo.join(','));
  }
  assert.equal(new Set(all).size, SURFACE_NAMES.length);
});
test('normal maps are encoded upward and Three adapter sets PBR texture semantics', () => {
  const p = generateSurface('roof');
  for (let i = 0; i < p.normal.length; i += 4) {
    const n = Array.from(p.normal.slice(i, i + 3), v => (v / 255) * 2 - 1);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 0.04);
    assert.equal(p.normal[i + 3], 255);
  }
  const m = createSurfaceMaps('asphalt');
  assert.equal(m.map.wrapS, 1000);
  assert.equal(m.map.colorSpace, 'srgb');
  assert.equal(m.normalMap.image.width, 128);
  m.dispose();
});
test('toy-scale palette keeps road dark and architecture warm', () => {
  const sample = kind => {
    const p = generateSurface(kind);
    return [p.albedo[0], p.albedo[1], p.albedo[2]];
  };
  const asphalt = sample('asphalt'),
    stucco = sample('stucco'),
    roof = sample('roof');
  assert.ok(asphalt[0] < 100 && asphalt[1] < 110 && asphalt[2] < 120, 'asphalt should read as charcoal');
  assert.ok(stucco[0] > stucco[2] && stucco[1] > stucco[2], 'stucco should read warm');
  assert.ok(roof[0] > roof[2], 'roof should retain terracotta warmth');
  assert.ok(Math.max(...stucco) - Math.min(...stucco) > 18, 'stucco should not collapse to grey');
});

test('district detail preserves baked shading, reuses maps across tints and leaves paint alone', () => {
  const finish = createDistrictFinish();
  const triangle = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 1], 3));
    g.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, 0, 0, 0, 1, 1, 1], 3));
    g.computeVertexNormals();
    return g;
  };
  const wall = new T.MeshStandardMaterial({name: 'stucco_peach', color: '#fd9068'}),
    other = new T.MeshStandardMaterial({name: 'stucco_sage'}),
    g = triangle(),
    baked = g.attributes.color;
  finish(g, wall);
  finish(triangle(), other);
  assert.equal(g.attributes.color, baked);
  assert.ok(g.attributes.uv.getX(2) > 0 && g.attributes.uv.getY(1) > 0);
  assert.equal(wall.map, other.map);
  assert.equal(wall.normalMap.colorSpace, T.NoColorSpace);
  assert.equal(wall.roughnessMap.colorSpace, T.NoColorSpace);
  const tint = wall.color.clone();
  finish(triangle(), wall);
  assert.ok(tint.equals(wall.color));
  const painted = triangle(), map = new T.Texture();
  finish(painted, new T.MeshStandardMaterial({name: 'asphalt', map}));
  assert.equal(painted.attributes.uv, undefined);
});

test('indoor floor finishes share a tile with concrete and retain their authored gloss', () => {
  const finish = createDistrictFinish();
  const floor = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 1, 1, 0, 0], 3));
    g.computeVertexNormals();
    return g;
  };
  const concrete = new T.MeshStandardMaterial({name: 'concrete'}),
    polish = new T.MeshStandardMaterial({name: 'polish', roughness: 0.24}),
    vct = new T.MeshStandardMaterial({name: 'vct', roughness: 0.4});
  finish(floor(), concrete);
  finish(floor(), polish);
  finish(floor(), vct);
  assert.equal(polish.map, concrete.map);
  assert.equal(vct.normalMap, concrete.normalMap);
  assert.ok(polish.normalScale.x < concrete.normalScale.x);
  assert.equal(polish.roughness, 0.24);
  assert.equal(vct.roughness, 0.4);
});
