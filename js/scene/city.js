/*
 * Parigi tra la finestra e la torre: tre strati di tetti (parallax vero, perché sono a distanze
 * diverse), il tappeto di luci della città verso l'orizzonte e due bande di foschia che respirano.
 */
import * as THREE from "./three.js";
import { roofTexture, hazeTexture } from "./textures.js";

const lightVertex = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBoost;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    gl_PointSize = clamp(aSize * 900.0 / dist, 0.8, 3.2) * uPixelRatio;
    float tw = 0.75 + 0.25 * sin(uTime * (0.6 + aPhase * 2.0) + aPhase * 31.0);
    vAlpha = tw * uBoost * smoothstep(4200.0, 900.0, dist);
    vColor = aColor;
  }
`;
const lightFragment = /* glsl */`
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * a * a * vAlpha, 1.0);
  }
`;

const CAM_Y = 60;
const TAN = Math.tan(THREE.MathUtils.degToRad(20));

// Tetti: di notte silhouette con finestre accese, di giorno ardesia e zinco (più chiari in lontananza).
const roofVertex = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const roofFragment = /* glsl */`
  precision mediump float;
  uniform sampler2D map;
  uniform float uDay;
  uniform float uGolden;
  uniform vec3 uDayColor;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    if (t.a < 0.5) discard;
    float win = smoothstep(0.25, 0.5, max(t.r, max(t.g, t.b)));
    vec3 dayc = uDayColor * (1.0 - win * 0.3);
    dayc *= mix(vec3(1.0), vec3(1.12, 0.86, 0.78), uGolden);
    gl_FragColor = vec4(mix(t.rgb, dayc, clamp(uDay + uGolden * 0.5, 0.0, 1.0)), 1.0);
  }
`;

function roofLayer(scene, { seed, distance, height, fill, rim, lit, minH, maxH, day }) {
  const width = TAN * distance * 1.6 * 1.25 * 2 + 40;
  const pxPerM = 2048 / width;
  const tex = roofTexture({ seed, width: 2048, height: Math.round(height * pxPerM), fill, rim, lit, minH, maxH });
  // opaco con alphaTest: scrive la profondità e nasconde davvero la base della torre e i razzi
  const mat = new THREE.ShaderMaterial({
    vertexShader: roofVertex, fragmentShader: roofFragment,
    uniforms: { map: { value: tex }, uDay: { value: 0 }, uGolden: { value: 0 }, uDayColor: { value: new THREE.Color(day) } },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.position.set(0, height / 2, -distance);
  scene.add(mesh);
  return mesh;
}

export function createCity(scene, quality) {
  const roofs = [
    roofLayer(scene, { seed: 11, distance: 560, height: 40, fill: "#141634", rim: "rgba(255,190,150,.10)", lit: 0.09, minH: 0.3, maxH: 1.0, day: 0x9ea6bb }),
    roofLayer(scene, { seed: 23, distance: 320, height: 46, fill: "#0b0c22", rim: "rgba(255,200,150,.10)", lit: 0.11, minH: 0.43, maxH: 0.97, day: 0x7e8597 }),
    roofLayer(scene, { seed: 37, distance: 150, height: 50, fill: "#04050e", rim: "rgba(255,210,160,.12)", lit: 0.13, minH: 0.54, maxH: 0.93, day: 0x5c6274 }),
  ];

  // luci della città: vie e boulevard che si perdono verso l'orizzonte
  const n = quality.city;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  const color = new Float32Array(n * 3);
  const streets = Array.from({ length: 26 }, () => ({ a: (Math.random() - 0.5) * 1.3, x0: (Math.random() - 0.5) * 1800 }));
  for (let i = 0; i < n; i++) {
    const z = -(620 + Math.pow(Math.random(), 0.7) * 3400);
    const spread = -z * 0.75;
    let x;
    if (Math.random() < 0.62) {
      const s = streets[(Math.random() * streets.length) | 0];
      x = s.x0 + (z + 620) * Math.tan(s.a) * 0.3 + (Math.random() - 0.5) * 6;
    } else {
      x = (Math.random() - 0.5) * 2 * spread;
    }
    pos.set([x, Math.random() * 3, z], i * 3);
    size[i] = 0.9 + Math.random() * 1.8;
    phase[i] = Math.random();
    const k = Math.random();
    color.set(k < 0.6 ? [1, 0.68, 0.36] : k < 0.92 ? [1, 0.88, 0.7] : [0.7, 0.78, 1], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const lightUniforms = { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uBoost: { value: 0.8 } };
  const lights = new THREE.Points(g, new THREE.ShaderMaterial({
    vertexShader: lightVertex, fragmentShader: lightFragment, uniforms: lightUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(lights);

  // foschia
  const hazes = [
    { distance: 900, y: 18, h: 120, color: 0xb98ab8, opacity: 0.22, speed: 0.0016 },
    { distance: 430, y: 12, h: 80, color: 0xd9a6a0, opacity: 0.16, speed: -0.0024 },
  ].map((o, i) => {
    const tex = hazeTexture(5 + i * 7);
    tex.repeat.set(2, 1);
    const width = TAN * o.distance * 1.6 * 1.25 * 2 + 80;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, o.h), new THREE.MeshBasicMaterial({
      map: tex, color: o.color, transparent: true, opacity: o.opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    m.position.set(0, o.y + o.h / 2 - 20, -o.distance);
    scene.add(m);
    return { mesh: m, tex, base: o.opacity, speed: o.speed };
  });

  return {
    setPixelRatio(pr) { lightUniforms.uPixelRatio.value = pr; },
    update(t, dt, festive, day = 0, golden = 0) {
      lightUniforms.uTime.value = t;
      lightUniforms.uBoost.value = (0.8 + festive * 0.25) * Math.max(0, 1 - day * 1.1);
      for (const r of roofs) { r.material.uniforms.uDay.value = day; r.material.uniforms.uGolden.value = golden; }
      for (const h of hazes) {
        h.tex.offset.x += h.speed * dt;
        h.mesh.material.opacity = h.base * (1 - day * 0.55) * (0.85 + 0.15 * Math.sin(t * 0.21 + h.speed * 900));
      }
    },
  };
}

export { CAM_Y };
