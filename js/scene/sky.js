/*
 * Cielo notturno: gradiente blu notte → viola con il bagliore caldo della città all'orizzonte,
 * nuvole/foschia leggerissime che scorrono, stelle che pulsano, una luna discreta.
 * `flash` accende il cielo per un attimo quando esplode un fuoco d'artificio.
 */
import * as THREE from "./three.js";
import { moonTexture, glowTexture } from "./textures.js";

const skyVertex = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    gl_Position.z = gl_Position.w; // sempre sullo sfondo
  }
`;

const skyFragment = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform float uTime;
  uniform float uFestive;
  uniform float uClouds;
  uniform vec3 uFlashColor;
  uniform float uFlash;
  uniform float uBreath;
  uniform float uDay;     // 0 notte → 1 pieno giorno
  uniform float uGolden;  // luce calda di alba e tramonto

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 zenith  = vec3(0.010, 0.013, 0.045);
    vec3 mid     = vec3(0.035, 0.040, 0.115);
    vec3 low     = vec3(0.105, 0.075, 0.185);
    vec3 horizon = vec3(0.235, 0.135, 0.215);
    // la festa scalda e schiarisce appena l'orizzonte
    horizon = mix(horizon, vec3(0.32, 0.17, 0.25), uFestive);
    low = mix(low, vec3(0.14, 0.085, 0.21), uFestive);

    vec3 col = mix(horizon, low, smoothstep(-0.03, 0.06, h));
    col = mix(col, mid, smoothstep(0.04, 0.22, h));
    col = mix(col, zenith, smoothstep(0.2, 0.75, h));

    // bagliore della città verso la torre (asse -z)
    float toward = pow(max(0.0, -d.z), 4.0);
    col += vec3(0.20, 0.10, 0.045) * (1.0 - smoothstep(-0.04, 0.2, h)) * toward * (0.75 + 0.25 * uBreath);

    // cielo di giorno (inverno a Parigi: azzurro pallido) e cielo d'alba/tramonto
    vec3 dcol = mix(vec3(0.80, 0.84, 0.90), vec3(0.52, 0.66, 0.86), smoothstep(0.0, 0.2, h));
    dcol = mix(dcol, vec3(0.27, 0.45, 0.76), smoothstep(0.2, 0.85, h));
    vec3 gcol = mix(vec3(1.0, 0.64, 0.44), vec3(0.82, 0.55, 0.64), smoothstep(0.0, 0.16, h));
    gcol = mix(gcol, vec3(0.30, 0.29, 0.55), smoothstep(0.16, 0.8, h));
    vec3 lit = mix(dcol, gcol, clamp(uGolden / max(uDay + uGolden, 0.001), 0.0, 1.0));
    col = mix(col, lit, clamp(uDay + uGolden * 0.75, 0.0, 1.0));

    // nuvole leggere: di notte illuminate da sotto, di giorno bianche
    if (uClouds > 0.5 && h > -0.02) {
      vec2 uv = d.xz / (h + 0.18);
      float n = fbm(uv * 1.4 + vec2(uTime * 0.006, uTime * 0.002));
      float band = smoothstep(0.52, 0.85, n) * (1.0 - smoothstep(0.05, 0.6, h));
      vec3 cloudNight = vec3(0.11, 0.075, 0.13) * 0.55;
      vec3 cloudDay = mix(vec3(0.22, 0.22, 0.22), vec3(0.3, 0.16, 0.12), uGolden);
      col += mix(cloudNight, cloudDay, clamp(uDay + uGolden, 0.0, 1.0)) * band;
    }

    // lampo dei fuochi, più forte vicino all'orizzonte
    col += uFlashColor * uFlash * (0.25 + 0.75 * (1.0 - smoothstep(-0.05, 0.6, h)));

    // un filo di grana per evitare il banding dei gradienti
    col += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const starVertex = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBoost;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aPhase * 1.3) + aPhase * 40.0);
    tw *= 0.8 + 0.2 * sin(uTime * 2.7 + aPhase * 13.0);
    vAlpha = tw * uBoost;
    vColor = aColor;
    gl_PointSize = aSize * uPixelRatio;
  }
`;

const starFragment = /* glsl */`
  precision mediump float;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float core = smoothstep(0.5, 0.0, d);
    float cross = max(0.0, 1.0 - abs(c.x) * 14.0) * max(0.0, 1.0 - abs(c.y) * 2.2)
                + max(0.0, 1.0 - abs(c.y) * 14.0) * max(0.0, 1.0 - abs(c.x) * 2.2);
    float a = core * core + cross * 0.25;
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }
`;

export function createSky(scene, quality) {
  const uniforms = {
    uTime: { value: 0 },
    uFestive: { value: 0 },
    uClouds: { value: quality.clouds ? 1 : 0 },
    uFlashColor: { value: new THREE.Color(0, 0, 0) },
    uFlash: { value: 0 },
    uBreath: { value: 0 },
    uDay: { value: 0 },
    uGolden: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4000, 48, 24),
    new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms, side: THREE.BackSide, depthWrite: false }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  // stelle: solo nella parte alta del cielo
  const n = quality.stars;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  const color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    const y = 0.06 + Math.pow(u, 0.8) * 0.94;
    const th = Math.random() * Math.PI * 2;
    const rxz = Math.sqrt(1 - y * y);
    const R = 3500;
    pos.set([Math.cos(th) * rxz * R, y * R, Math.sin(th) * rxz * R], i * 3);
    const big = Math.random() < 0.06;
    size[i] = big ? 3.2 + Math.random() * 2.4 : 1.1 + Math.random() * 1.6;
    phase[i] = Math.random();
    const warm = Math.random();
    color.set(warm < 0.3 ? [1, 0.9, 0.78] : warm < 0.7 ? [0.92, 0.94, 1] : [0.8, 0.86, 1], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const starUniforms = { uTime: uniforms.uTime, uPixelRatio: { value: 1 }, uBoost: { value: 0.85 } };
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({
    vertexShader: starVertex, fragmentShader: starFragment, uniforms: starUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  scene.add(stars);

  // luna, in alto a sinistra, con alone
  const moonDir = new THREE.Vector3(-0.5, 0.5, -0.71).normalize().multiplyScalar(3000);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false, opacity: 0.92 }));
  moon.position.copy(moonDir);
  moon.scale.setScalar(150);
  moon.renderOrder = -8;
  scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(128), color: 0xb9b6e8, transparent: true, depthWrite: false, opacity: 0.16, blending: THREE.AdditiveBlending }));
  halo.position.copy(moonDir);
  halo.scale.setScalar(900);
  halo.renderOrder = -8;
  scene.add(halo);

  return {
    uniforms,
    setPixelRatio(pr) { starUniforms.uPixelRatio.value = pr; },
    update(t, festive, dt, day = 0, golden = 0) {
      uniforms.uTime.value = t;
      uniforms.uFestive.value = festive * (1 - day);
      uniforms.uBreath.value = Math.sin(t * (Math.PI * 2) / 11);
      uniforms.uDay.value = day;
      uniforms.uGolden.value = golden;
      const night = Math.max(0, 1 - day - golden * 0.6);
      starUniforms.uBoost.value = (0.8 + festive * 0.35) * night;
      moon.material.opacity = 0.92 * Math.max(0.15, 1 - day);
      halo.material.opacity = 0.16 * night;
      uniforms.uFlash.value *= Math.exp(-dt * 5.5);
    },
    flash(color, intensity) {
      const u = uniforms;
      // somma pesata dei lampi, così più esplosioni vicine si mescolano
      const k = Math.min(1, intensity / (u.uFlash.value + intensity + 1e-4));
      u.uFlashColor.value.lerp(color, k);
      u.uFlash.value = Math.min(0.5, u.uFlash.value + intensity);
    },
  };
}
