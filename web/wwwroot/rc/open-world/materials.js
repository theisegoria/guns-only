import * as T from '../../vendor/three.module.js';
import {generateSurface, MATERIAL_SIZE} from './materials.mjs';
export function createSurfaceMaps(kind, {detailOnly = false} = {}) {
  const p = generateSurface(kind, MATERIAL_SIZE, detailOnly),
    make = (data, colorSpace) => {
      const t = new T.DataTexture(data, p.size, p.size, T.RGBAFormat, T.UnsignedByteType);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.minFilter = T.LinearMipmapLinearFilter;
      t.magFilter = T.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      if (colorSpace) t.colorSpace = colorSpace;
      t.needsUpdate = true;
      return t;
    };
  const map = make(p.albedo, T.SRGBColorSpace),
    roughnessMap = make(p.roughness),
    normalMap = make(p.normal);
  return {
    map,
    roughnessMap,
    normalMap,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    }
  };
}

// One cache per district collection. The district disposer owns the maps through
// the materials, and frees each shared texture once when the world is closed.
export function createDistrictFinish() {
  const maps = new Map();
  return (geometry, material) => {
    const kind = material.name.startsWith('stucco_') ? 'stucco' : material.name;
    if (kind !== 'asphalt' && kind !== 'stucco') return;
    if (material.map && material.map !== maps.get(kind)?.map) return;
    const road = kind === 'asphalt',
      scale = road ? 1.2 : 0.65,
      {position: p, normal: n} = geometry.attributes,
      uv = new Float32Array(2 * p.count);
    // Clipped district geometry is triangle soup. Project in district metres so
    // adjacent pieces meet cleanly, preserving the source vertex AO and tint.
    for (let i = 0; i < p.count; i += 3) {
      const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)),
        top = y >= x && y >= z;
      for (let j = i; j < i + 3; j++) {
        uv[2 * j] = (!top && x > z ? p.getZ(j) : p.getX(j)) * scale;
        uv[2 * j + 1] = (top ? p.getZ(j) : p.getY(j)) * scale;
      }
    }
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (material.map) return;
    if (!maps.has(kind)) maps.set(kind, createSurfaceMaps(kind, {detailOnly: true}));
    const {map, normalMap, roughnessMap} = maps.get(kind);
    Object.assign(material, {map, normalMap, roughnessMap});
    material.normalScale.setScalar(road ? 0.16 : 0.22);
    // Normalise the detail tile's 0.8 sRGB midpoint in linear light.
    material.color.multiplyScalar((road ? 0.84 : 1) / new T.Color(0xcccccc).r);
    material.needsUpdate = true;
  };
}
