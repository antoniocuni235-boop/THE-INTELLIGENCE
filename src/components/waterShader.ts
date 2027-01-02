import * as THREE from 'three';

// Realistic water without simulating physics (Unity Shader Graph / Unreal
// Material Editor recipe, ported to Three.js):
// - two scrolling "normal" wave layers in different directions
// - Fresnel: transparent looking down, mirror of the sky at grazing angle
// - foam at the edges (depth-fade approximation via local position)
// One shared clock uniform: update uTime once per frame for every water.
export const waterClock = { value: 0 };

export function makeWaterMaterial(halfX: number, halfZ: number, deep = 0x0b5e7d, shallow = 0x35b6c9): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: waterClock,
      uHalf: { value: new THREE.Vector2(Math.max(0.1, halfX), Math.max(0.1, halfZ)) },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uSky: { value: new THREE.Color(0xcfeeff) },
    },
    vertexShader: `
      varying vec3 vWorld; varying vec3 vLocal; varying vec3 vNormalW;
      void main(){
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec2 uHalf;
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
      varying vec3 vWorld; varying vec3 vLocal; varying vec3 vNormalW;
      // two normal-wave layers scrolling in opposite directions
      vec2 waveNormal(vec2 p, float t){
        vec2 n1 = vec2(sin(p.x*2.1 + t*1.3) + sin(p.y*3.7 - t*0.9),
                       cos(p.y*2.6 - t*1.1) + cos(p.x*3.1 + t*0.7));
        vec2 n2 = vec2(sin(p.x*5.3 - t*1.9 + p.y*2.2),
                       cos(p.y*6.1 + t*1.6 - p.x*1.8));
        return n1*0.045 + n2*0.022;
      }
      void main(){
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec2 wn = waveNormal(vWorld.xz, uTime);
        vec3 n = normalize(vec3(wn.x, 1.0, wn.y));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        fresnel = mix(0.06, 1.0, fresnel);
        float sparkle = smoothstep(0.92, 1.0, sin(vWorld.x*14.0 + uTime*2.2) * sin(vWorld.z*17.0 - uTime*1.7));
        vec3 col = mix(uDeep, uShallow, 0.35 + wn.x*3.0);
        col = mix(col, uSky, fresnel*0.75);
        col += sparkle * 0.18;
        // foam where water touches the edge (depth-fade approximation)
        vec2 e = abs(vLocal.xz) / uHalf;
        float edge = max(e.x, e.y);
        float foamBand = smoothstep(0.80, 0.985, edge + sin(uTime*1.8 + vWorld.x*3.0 + vWorld.z*2.0)*0.02);
        col = mix(col, vec3(0.96,0.99,1.0), foamBand*0.55);
        float alpha = mix(0.78, 0.96, fresnel);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
}
