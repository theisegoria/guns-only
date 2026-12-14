import * as T from '../../vendor/three.module.js';
import {districtBounds} from './district-zones.mjs';

// Two low-order diffuse terms represent the average colour of the nearby ground
// and walls. These are authored approximations, in linear light. The global HDR
// environment still handles specular reflections.
const regions = [
  {id: 'housing', colour: '#ffcba1', intensity: 0.52},
  {id: 'bx', colour: '#d5e3ff', intensity: 0.38},
  {id: 'school', colour: '#ffdbc3', intensity: 0.43}
].map(({id, colour, intensity}) => {
  const {r, g, b} = new T.Color(colour);
  return {bounds: districtBounds(id), colour: new T.Vector3(r, g, b), intensity};
});

export function createDistrictBounce(hemi) {
  const baseSky = hemi.color.clone(),
    baseGround = hemi.groundColor.clone(),
    colourSum = new T.Vector3();
  // Irradiance from l=0 and the world-Y term of l=1 is linear in the
  // surface normal. Combine it with the existing hemisphere light.
  const constant = 0.886227,
    vertical = -0.56 * 2 * 0.511664;
  const mixBounce = (out, base, gain) => out.setRGB(
    base.r + colourSum.x * gain,
    base.g + colourSum.y * gain,
    base.b + colourSum.z * gain
  );
  return {
    update([x, y, z], daylight, intensity) {
      let strength = 0;
      colourSum.set(0, 0, 0);
      const altitude = 1 - T.MathUtils.smoothstep(y, 2, 6);
      for (const {bounds: [xmin, zmin, xmax, zmax], colour, intensity: bounce} of regions) {
        const border = Math.min(x - xmin, xmax - x, z - zmin, zmax - z);
        const weight = daylight * altitude * bounce * T.MathUtils.smoothstep(border, -8, 6);
        if (!weight) continue;
        colourSum.addScaledVector(colour, weight);
        strength += weight;
      }
      hemi.intensity = intensity - strength * 0.48;
      mixBounce(hemi.color, baseSky, (constant + vertical) / hemi.intensity);
      mixBounce(hemi.groundColor, baseGround, (constant - vertical) / hemi.intensity);
      return strength;
    }
  };
}
