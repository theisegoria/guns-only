import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {followSun} from './visuals.js';
import {pairedSunShader} from './paired-sun-shadows.js';


test('the sun shadow frame moves only in whole shadow texels in light space (no swimming)', () => {
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -20, right: 20, top: 20, bottom: -20});
  sun.userData.dir = new T.Vector3(-0.65, 1, 0.45).normalize();
  const texel = 40 / 2048,
    d = sun.userData.dir,
    dir = new T.Vector3(-d.x, -d.y, -d.z),
    right = new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize(),
    up = new T.Vector3().crossVectors(right, dir).normalize();
  const frame = x => {
    followSun(sun, new T.Vector3(x, 0, 3));
    return [sun.target.position.dot(right) / texel, sun.target.position.dot(up) / texel];
  };
  for (const x of [0, 0.004, 0.5, 1.237])
    for (const v of frame(x)) assert.ok(Math.abs(v - Math.round(v)) < 1e-6, `${x}: ${v}`);
  const a = frame(0),
    b = frame(texel * 0.3);
  for (let k = 0; k < 2; k++)
    assert.ok(
      [0, 1].includes(Math.round(Math.abs(a[k] - b[k]))),
      'a sub-texel move keeps the frame or steps one whole texel, never a fraction'
    );
});

test('the close shadow light keeps its direction and stays within its depth range', () => {
  const light = new T.DirectionalLight();
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.1, far: 30});
  const dir = light.userData.dir = new T.Vector3(-0.74, 0.84, 1).normalize();
  const at = new T.Vector3(-1283.64, 0.1, -1174.9);
  followSun(light, at, 14);
  assert.ok(light.target.position.distanceTo(at) < 6.4 / 1024);
  const offset = light.position.clone().sub(light.target.position);
  assert.ok(Math.abs(offset.length() - 14) < 1e-9);
  assert.ok(offset.normalize().distanceTo(dir) < 1e-9);
});

test('paired sun keeps the stock direct-light path for other light rigs', () => {
  const shader = pairedSunShader(T.ShaderChunk.lights_fragment_begin);
  assert.ok(shader);
  assert.match(shader, /NUM_DIR_LIGHTS == 2 && NUM_DIR_LIGHT_SHADOWS == 2/);
  assert.match(shader, /equal\( directionalLights\[ 1 \].color, vec3\( 0.0 \) \)/);
  assert.match(shader, /mix\( visibility, nearVisibility, nearWeight \)/);
  assert.match(shader, /directionalShadowMap\[ i \]/);
  assert.equal(pairedSunShader('unknown Three shader'), null);
});
