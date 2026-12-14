import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import {createWorldSky} from './open-world/sky.js';
test('world sky survives asynchronous HDR background replacement by the polish renderer', () => {
  const scene = new T.Scene();
  scene.fog = new T.Fog('#ffffff', 1, 100);
  const sun = {},
    hemi = {},
    contactSun = {},
    sky = createWorldSky({scene, sun, hemi, contactSun});
  scene.background = new T.DataTexture(new Uint8Array(4), 1, 1);
  sky.update(0, [0, 0, 0], false);
  assert.ok(scene.background.isColor);
  const day = scene.background.clone(),
    dayAmbient = hemi.intensity;
  scene.background = new T.DataTexture(new Uint8Array(4), 1, 1);
  sky.update(600, [0, 0, 0], true);
  assert.ok(scene.background.isColor);
  assert.notEqual(scene.background.getHex(), day.getHex());
  assert.ok(hemi.intensity > 0);
  assert.ok(hemi.intensity < dayAmbient);
  sky.dispose();
  assert.equal(scene.children.length, 0);
});

test('both shadow lights track the same colour through dusk and return to daylight without drift', () => {
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(0xffe2bc),
    contactSun = new T.DirectionalLight(),
    hemi = new T.HemisphereLight(),
    noon = sun.color.clone();
  scene.fog = new T.Fog('#ffffff', 1, 100);
  contactSun.userData.dir = sun.userData.dir = new T.Vector3(-0.74, 0.84, 1).normalize();
  const sky = createWorldSky({scene, sun, contactSun, hemi});
  for (const time of [0, 270, 600, 930, 1200]) {
    sky.update(time, [0, 0, 0], false);
    assert.ok(sun.color.equals(contactSun.color));
    assert.ok(sun.intensity > 0 && contactSun.intensity > 0);
    if (time === 600) assert.ok(sun.color.b > sun.color.r);
  }
  assert.equal(sun.color.getHex(), noon.getHex());
  sky.dispose();
});

test('paired shadow maps use one sun with the combined daylight and night radiance', () => {
  const {scene, sun, hemi, contactSun} = {
    scene: new T.Scene(),
    sun: new T.DirectionalLight(),
    hemi: new T.HemisphereLight(),
    contactSun: new T.DirectionalLight()
  };
  scene.fog = new T.Fog('#ffffff', 1, 100);
  contactSun.userData.dir = sun.userData.dir = new T.Vector3(0, 1, 0);
  const dual = createWorldSky({scene, sun, hemi, contactSun});
  const paired = createWorldSky({scene, sun, hemi, contactSun, pairedSunShadows: true});
  for (const time of [0, 300, 600]) {
    dual.update(time, [0, 0, 0], false);
    const sum = sun.intensity + contactSun.intensity;
    paired.update(time, [0, 0, 0], false);
    assert.equal(sun.intensity, sum);
    assert.equal(contactSun.intensity, 0);
  }
  dual.dispose();
  paired.dispose();
});
