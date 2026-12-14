import {ShaderChunk} from '../vendor/three.module.js';

const directionalLoop = '#pragma unroll_loop_start\n\tfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {';
const stockShadow = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const guard = 'defined( USE_SHADOWMAP ) && NUM_DIR_LIGHTS == 2 && NUM_DIR_LIGHT_SHADOWS == 2';
const flag = `
#if ${guard}
  // The zero-radiance near light supplies a second depth atlas for the same sun.
  bool rcPairedSun = all( equal( directionalLights[ 1 ].color, vec3( 0.0 ) ) )
    && dot( directionalLights[ 0 ].direction, directionalLights[ 1 ].direction ) > 0.99999;
#endif
`;
const sample = `
#if ${guard}
  if ( rcPairedSun ) {
    #if UNROLLED_LOOP_INDEX == 0
      if ( directLight.visible && receiveShadow ) {
        vec3 sc = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
        float edge = max( abs( sc.x - 0.5 ), abs( sc.y - 0.5 ) );
        float nearWeight = ( sc.z >= 0.0 && sc.z <= 1.0 ) ? 1.0 - smoothstep( 0.36, 0.48, edge ) : 0.0;
        float visibility = 1.0;
        if ( nearWeight < 1.0 ) {
          visibility = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        }
        if ( nearWeight > 0.0 ) {
          DirectionalLightShadow nearMap = directionalLightShadows[ 1 ];
          float nearVisibility = getShadow( directionalShadowMap[ 1 ], nearMap.shadowMapSize, nearMap.shadowBias, nearMap.shadowRadius, vDirectionalShadowCoord[ 1 ] );
          visibility = mix( visibility, nearVisibility, nearWeight );
        }
        directLight.color *= visibility;
      }
    #endif
  } else
#endif
  {
    ${stockShadow}
  }
`;

export function pairedSunShader(chunk) {
  if (!chunk.includes(directionalLoop) || !chunk.includes(stockShadow)) return null;
  return chunk.replace(directionalLoop, flag + directionalLoop).replace(stockShadow, sample);
}

export function installPairedSunShadows() {
  if (ShaderChunk.lights_fragment_begin.includes('bool rcPairedSun')) return true;
  // Patch only the RC page's Three instance. A vendor upgrade that moves the
  // directional loop leaves the stock two-light rig available.
  const chunk = pairedSunShader(ShaderChunk.lights_fragment_begin);
  if (!chunk) return false;
  ShaderChunk.lights_fragment_begin = chunk;
  return true;
}
