// The drawing style: flat print colour, cel shadow filled with nib hatching, an ember rim and an ink line.
// Works on rigid, skinned and cloth meshes alike.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false; // colours go to the page exactly as written

export const INK = 0x120d16, PAPER = 0xf2ead9, EMBER = 0xd8461c;
export const shared = { uPx: { value: 1 }, uTime: { value: 0 } };

export const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
`;

const SKINNED_VERTEX = (body) => `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN; varying vec3 vO; varying float vDepth; varying vec3 vView;
  uniform float uW; uniform vec2 uView;
  void main(){
    vO = position;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      objectNormal = mat3(instanceMatrix) * objectNormal;
    #endif
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
    vDepth = -mv.z; vView = -mv.xyz;
    vN = normalize(normalMatrix * objectNormal);
    gl_Position = projectionMatrix * mv;
    ${body}
  }`;

export function ink(tint, {
  shade = 0, angle = 0.95, gap = 4.6, fog = PAPER, far = 90, line = INK, side = THREE.FrontSide,
  rim = 0, rimColour = EMBER, inside = null, stubble = false, grain = 0,
} = {}) {
  return new THREE.ShaderMaterial({
    side,
    uniforms: {
      uPx: shared.uPx, uW: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) },
      uTint: { value: new THREE.Color(tint) }, uLine: { value: new THREE.Color(line) }, uFog: { value: new THREE.Color(fog) },
      uRimColour: { value: new THREE.Color(rimColour) }, uInside: { value: new THREE.Color(inside ?? tint) },
      uShade: { value: shade }, uAngle: { value: angle }, uGap: { value: gap }, uFar: { value: far },
      uRim: { value: rim }, uStubble: { value: stubble ? 1 : 0 }, uGrain: { value: grain },
    },
    vertexShader: SKINNED_VERTEX(''),
    fragmentShader: `
      uniform vec3 uTint, uLine, uFog, uRimColour, uInside;
      uniform float uShade, uAngle, uGap, uFar, uPx, uRim, uStubble, uGrain;
      varying vec3 vN; varying vec3 vO; varying float vDepth; varying vec3 vView;
      ${NOISE}
      float strokes(vec2 c, float angle, float gap, float amount){
        float along = c.x * sin(angle) - c.y * cos(angle);
        float run = (c.x * cos(angle) + c.y * sin(angle)) / gap + noise(vec2(along * .035, 3.0)) * .9;
        float wave = abs(fract(run) - .5) * 2.0;
        float reach = amount + (noise(vec2(along * .1, floor(run) * 7.3)) - .5) * .5 * step(.02, amount);
        return (1.0 - smoothstep(reach - .16, reach + .16, wave)) * step(.05, reach);
      }
      void main(){
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec2 c = gl_FragCoord.xy / uPx;
        float light = dot(n, normalize(vec3(-.5, .72, .48)));
        vec3 base = gl_FrontFacing ? uTint : uInside;
        vec3 col = base * (light > .55 ? 1.14 : light > -.05 ? 1.0 : .66);
        float dark = clamp((.18 - light) * 1.15 + uShade, 0.0, 1.0);
        float mark = strokes(c, uAngle, uGap, dark);
        if (dark > .55) mark = max(mark, strokes(c, uAngle + 1.25, uGap * 1.2, (dark - .55) * 1.3));
        // worn surfaces carry short broken strokes even in the light
        if (uGrain > 0.0) mark = max(mark, strokes(c, 1.56, 7.0, uGrain) * step(.66, noise(vO.xy * 2.3 + vO.z * 1.7)));
        if (uStubble > 0.0) mark = max(mark, step(.77, hash(floor(c * .62))) * step(vO.y, 1.588) * .75);
        col = mix(col, uLine, clamp(mark, 0.0, 1.0));
        float edge = 1.0 - clamp(dot(n, normalize(vView)), 0.0, 1.0);
        col = mix(col, uRimColour, step(.62, edge) * step(.05, n.x * .8 + n.y * .5) * uRim);
        col = mix(col, uFog, smoothstep(uFar * .35, uFar, vDepth));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// the ink line: back faces pushed out by a few screen pixels
export function outline(width = 2.2, colour = INK) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uW: { value: width }, uView: { value: new THREE.Vector2(1, 1) }, uColor: { value: new THREE.Color(colour) } },
    vertexShader: SKINNED_VERTEX(`
      vec3 cn = normalize(mat3(projectionMatrix) * vN);
      gl_Position.xy += normalize(cn.xy + 1e-5) * uW * 2.0 / uView * gl_Position.w;`),
    fragmentShader: 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }',
  });
}

// add the ink line to a mesh, sharing its geometry (and skeleton, if it has one)
export function lined(mesh, width = 2.2) {
  const material = outline(width);
  let line;
  if (mesh.isSkinnedMesh) {
    line = new THREE.SkinnedMesh(mesh.geometry, material);
    line.bind(mesh.skeleton, mesh.bindMatrix);
  } else line = new THREE.Mesh(mesh.geometry, material);
  line.frustumCulled = false;
  mesh.add(line);
  return mesh;
}
