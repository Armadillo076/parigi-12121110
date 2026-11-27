/*
 * La Torre Eiffel, costruita in 3D a partire dal suo profilo reale (324 m, base di 125 m,
 * piani a 57, 115 e 276 m): quattro gambe a reticolo che si uniscono al secondo piano, il fusto,
 * gli archi decorativi, le tre piattaforme, la lanterna con i fari che ruotano e l'antenna.
 *
 * Tre strati additivi, così la luce si somma come nella torre illuminata di notte:
 *   - linee del reticolo (la struttura),
 *   - facce semitrasparenti (il "corpo" dorato, più denso dove le gambe si sovrappongono),
 *   - lampadine (punti caldi che pulsano) che diventano lo scintillio bianco allo scoccare dell'ora.
 */
import * as THREE from "./three.js";
import { glowTexture } from "./textures.js";

const PROFILE = [
  [0, 62.5], [20, 51.5], [40, 42.5], [57.6, 35.5], [80, 28.6], [115.7, 20.5],
  [150, 15.6], [190, 11.7], [230, 8.6], [276, 5.8], [300, 3.6],
];
const Y1 = 57.6;
const Y2 = 115.7;
const Y3 = 276;

/** Semi-larghezza esterna della torre all'altezza y (Catmull-Rom sul profilo). */
function W(y) {
  let i = 0;
  while (i < PROFILE.length - 2 && y > PROFILE[i + 1][0]) i++;
  const p0 = PROFILE[Math.max(0, i - 1)][1];
  const p1 = PROFILE[i][1];
  const p2 = PROFILE[i + 1][1];
  const p3 = PROFILE[Math.min(PROFILE.length - 1, i + 2)][1];
  const t = THREE.MathUtils.clamp((y - PROFILE[i][0]) / (PROFILE[i + 1][0] - PROFILE[i][0]), 0, 1);
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
/** Spessore di ciascuna gamba: si allarga fino a far toccare gli spigoli interni al secondo piano. */
const L = (y) => 25 + (W(Y2) - 25) * (y / Y2);

/** Colore della luce in funzione dell'altezza: ambra alla base, oro, champagne in cima. */
const C_LOW = new THREE.Color(1.0, 0.56, 0.22);
const C_MID = new THREE.Color(1.0, 0.74, 0.4);
const C_TOP = new THREE.Color(1.0, 0.88, 0.7);
const tmp = new THREE.Color();
function lightAt(y, k = 1) {
  const t = THREE.MathUtils.clamp(y / 324, 0, 1);
  if (t < 0.4) tmp.copy(C_LOW).lerp(C_MID, t / 0.4);
  else tmp.copy(C_MID).lerp(C_TOP, (t - 0.4) / 0.6);
  // i proiettori sono alla base: la luce cala salendo, ma resta viva fino alla cima
  const b = (0.5 + 0.5 * Math.pow(1 - t, 0.7)) * k;
  return [tmp.r * b, tmp.g * b, tmp.b * b];
}

class Builder {
  constructor() {
    this.lines = [];
    this.lineColors = [];
    this.fills = [];
    this.fillColors = [];
    this.bulbs = [];
  }
  line(a, b, k = 1) {
    this.lines.push(...a, ...b);
    this.lineColors.push(...lightAt(a[1], k), ...lightAt(b[1], k));
  }
  quad(a, b, c, d, k = 1) {
    for (const p of [a, b, c, a, c, d]) {
      this.fills.push(...p);
      this.fillColors.push(...lightAt(p[1], k));
    }
  }
  /** Lampadine lungo un segmento, una ogni `step` metri. */
  bulbLine(a, b, step = 2.6, k = 1) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = (i + Math.random() * 0.6) / n;
      this.bulbs.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, k]);
    }
  }
}

function levels(from, to, n) {
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

function buildLegs(B) {
  const ys = [...levels(0, Y1, 8), ...levels(Y1, Y2, 6).slice(1)];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const corners = (y) => {
      const w = W(y);
      const i = w - L(y);
      return {
        O: [sx * w, y, sz * w],
        X: [sx * w, y, sz * i],
        Z: [sx * i, y, sz * w],
        I: [sx * i, y, sz * i],
      };
    };
    const faces = [["O", "X"], ["O", "Z"], ["X", "I"], ["Z", "I"]];
    for (let s = 0; s < ys.length - 1; s++) {
      const a = corners(ys[s]);
      const b = corners(ys[s + 1]);
      for (const k of ["O", "X", "Z", "I"]) {
        B.line(a[k], b[k], k === "O" ? 1.15 : 0.9);
        B.bulbLine(a[k], b[k], k === "O" ? 2.2 : 3.2, k === "O" ? 1.1 : 0.85);
      }
      for (const [p, q] of faces) {
        const outer = p === "O";
        B.line(a[p], b[q], outer ? 0.8 : 0.55);
        B.line(a[q], b[p], outer ? 0.8 : 0.55);
        B.line(a[p], a[q], 0.6);
        B.quad(a[p], a[q], b[q], b[p], outer ? 1 : 0.7);
      }
    }
  }
}

function buildShaft(B) {
  const ys = levels(Y2, Y3, 22);
  const corners = (y) => {
    const w = W(y);
    return [[w, y, w], [w, y, -w], [-w, y, -w], [-w, y, w]];
  };
  for (let s = 0; s < ys.length - 1; s++) {
    const a = corners(ys[s]);
    const b = corners(ys[s + 1]);
    for (let c = 0; c < 4; c++) {
      const n = (c + 1) % 4;
      B.line(a[c], b[c], 1.1);
      B.bulbLine(a[c], b[c], 2.2, 1.05);
      B.line(a[c], a[n], 0.6);
      B.quad(a[c], a[n], b[n], b[c], 0.95);
      const mid = (p, q) => [(p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2];
      if (ys[s] < 215) {
        // due pannelli per faccia nella parte bassa, più larga
        const ma = mid(a[c], a[n]);
        const mb = mid(b[c], b[n]);
        B.line(ma, mb, 0.5);
        B.line(a[c], mb, 0.65); B.line(ma, b[c], 0.65);
        B.line(ma, b[n], 0.65); B.line(a[n], mb, 0.65);
      } else {
        B.line(a[c], b[n], 0.65);
        B.line(a[n], b[c], 0.65);
      }
    }
  }
}

function buildPlatform(B, y0, y1, w, postStep) {
  const ring = (y) => [[w, y, w], [w, y, -w], [-w, y, -w], [-w, y, w]];
  const lo = ring(y0);
  const hi = ring(y1);
  const midY = (y0 + y1) / 2;
  const mid = ring(midY);
  for (let c = 0; c < 4; c++) {
    const n = (c + 1) % 4;
    B.line(lo[c], lo[n], 1.3);
    B.line(hi[c], hi[n], 1.5);
    B.line(mid[c], mid[n], 0.7);
    B.bulbLine(hi[c], hi[n], 1.7, 1.5);
    B.bulbLine(lo[c], lo[n], 2.4, 1.1);
    B.quad(lo[c], lo[n], hi[n], hi[c], 1.6);
    // montanti e croci del fregio
    const len = Math.hypot(lo[n][0] - lo[c][0], lo[n][2] - lo[c][2]);
    const steps = Math.max(2, Math.round(len / postStep));
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const at = (r, t) => [r[c][0] + (r[n][0] - r[c][0]) * t, r[c][1], r[c][2] + (r[n][2] - r[c][2]) * t];
      B.line(at(lo, t0), at(hi, t0), 0.9);
      B.line(at(lo, t0), at(hi, t1), 0.55);
      B.line(at(hi, t0), at(lo, t1), 0.55);
    }
  }
}

function buildArches(B) {
  const a = W(8) - L(8) + 1.5;
  const y0 = 6;
  const b = 33;
  const N = 40;
  for (const side of [0, 1, 2, 3]) {
    const place = (x, y, inset = 0) => {
      const z = W(y) - 0.8 - inset;
      if (side === 0) return [x, y, z];
      if (side === 1) return [x, y, -z];
      if (side === 2) return [z, y, x];
      return [-z, y, x];
    };
    const curve = (ra, rb, inset) => Array.from({ length: N + 1 }, (_, i) => {
      const th = (Math.PI * i) / N;
      return place(ra * Math.cos(th), y0 + rb * Math.sin(th), inset);
    });
    const outer = curve(a, b, 0);
    const inner = curve(a - 3.2, b - 3.2, 0.3);
    for (let i = 0; i < N; i++) {
      B.line(outer[i], outer[i + 1], 1.25);
      B.line(inner[i], inner[i + 1], 0.9);
      if (i % 3 === 0) B.line(outer[i], inner[i], 0.6);
      B.bulbLine(outer[i], outer[i + 1], 2.3, 1.2);
    }
  }
}

function buildTop(B) {
  const y0 = Y3 + 4.5;
  const y1 = 296;
  const ys = levels(y0, y1, 5);
  const ring = (y, w) => [[w, y, w], [w, y, -w], [-w, y, -w], [-w, y, w]];
  for (let s = 0; s < ys.length - 1; s++) {
    const wa = 4.6 - (s / 5) * 2.2;
    const wb = 4.6 - ((s + 1) / 5) * 2.2;
    const a = ring(ys[s], wa);
    const b = ring(ys[s + 1], wb);
    for (let c = 0; c < 4; c++) {
      const n = (c + 1) % 4;
      B.line(a[c], b[c], 1.1);
      B.line(a[c], a[n], 0.8);
      B.line(a[c], b[n], 0.5);
      B.bulbLine(a[c], b[c], 2, 1.2);
    }
  }
  // antenna
  B.line([0, 296, 0], [0, 312, 0], 0.9);
  B.line([0, 312, 0], [0, 330, 0], 0.6);
  B.line([-1.6, 304, 0], [1.6, 304, 0], 0.6);
  B.line([0, 304, -1.6], [0, 304, 1.6], 0.6);
}

const bulbVertex = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute float aK;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBright;
  uniform float uSparkle;
  uniform float uHeight;
  varying vec3 vColor;
  varying float vAlpha;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float t = clamp(position.y / 324.0, 0.0, 1.0);
    vec3 warm = mix(vec3(1.0, 0.6, 0.26), vec3(1.0, 0.86, 0.62), t);
    float pulse = 0.78 + 0.22 * sin(uTime * (0.5 + aPhase) + aPhase * 50.0);
    // scintillio: ogni lampadina si accende di bianco in istanti casuali
    float slot = floor(uTime * 9.0 + aPhase * 7.0);
    float flash = step(0.86, hash(slot * 1.37 + aPhase * 911.0)) * uSparkle;
    vColor = mix(warm * pulse * aK * uBright, vec3(1.0, 0.98, 0.95) * 2.2, flash);
    vAlpha = 1.0;
    float s = aSize * (1.0 + flash * 0.9);
    gl_PointSize = clamp(s * uHeight / -mv.z, 1.0, 9.0) * uPixelRatio;
  }
`;
const bulbFragment = /* glsl */`
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vColor * core * core * vAlpha, 1.0);
  }
`;

const beamVertex = /* glsl */`
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewW = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const beamFragment = /* glsl */`
  precision mediump float;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  uniform float uOpacity;
  uniform vec3 uColor;
  void main() {
    float along = pow(vUv.y, 2.2);
    float edge = pow(abs(dot(normalize(vNormalW), normalize(vViewW))), 1.4);
    gl_FragColor = vec4(uColor * along * edge * uOpacity, 1.0);
  }
`;

export function createEiffel(scene, quality) {
  const B = new Builder();
  buildLegs(B);
  buildShaft(B);
  buildArches(B);
  buildPlatform(B, Y1, Y1 + 7, W(Y1) + 2.6, 3.4);
  buildPlatform(B, Y2, Y2 + 4, W(Y2) + 1.6, 3);
  buildPlatform(B, Y3, Y3 + 4.5, W(Y3) + 1.2, 2.4);
  buildTop(B);

  const group = new THREE.Group();
  group.position.set(0, 0, -750);
  group.rotation.y = 0.42;
  scene.add(group);

  // reticolo
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(B.lines, 3));
  lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(B.lineColors, 3));
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  // corpo
  const fillGeo = new THREE.BufferGeometry();
  fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(B.fills, 3));
  fillGeo.setAttribute("color", new THREE.Float32BufferAttribute(B.fillColors, 3));
  const fillMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(fillGeo, fillMat));

  // di giorno: la stessa struttura, ma come ferro brunito visto controluce (niente luce additiva)
  const dayLineMat = new THREE.LineBasicMaterial({ color: 0x4e4038, transparent: true, opacity: 0, depthWrite: false });
  const dayLines = new THREE.LineSegments(lineGeo, dayLineMat);
  const dayFillMat = new THREE.MeshBasicMaterial({ color: 0x6a5a4e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const dayFill = new THREE.Mesh(fillGeo, dayFillMat);
  dayLines.visible = dayFill.visible = false;
  group.add(dayFill, dayLines);

  // lampadine
  const nb = B.bulbs.length;
  const bp = new Float32Array(nb * 3);
  const bs = new Float32Array(nb);
  const bph = new Float32Array(nb);
  const bk = new Float32Array(nb);
  B.bulbs.forEach(([x, y, z, k], i) => {
    bp.set([x, y, z], i * 3);
    bs[i] = 1.6 + Math.random() * 1.3;
    bph[i] = Math.random();
    bk[i] = k * (0.75 + Math.random() * 0.4);
  });
  const bulbGeo = new THREE.BufferGeometry();
  bulbGeo.setAttribute("position", new THREE.BufferAttribute(bp, 3));
  bulbGeo.setAttribute("aSize", new THREE.BufferAttribute(bs, 1));
  bulbGeo.setAttribute("aPhase", new THREE.BufferAttribute(bph, 1));
  bulbGeo.setAttribute("aK", new THREE.BufferAttribute(bk, 1));
  const bulbUniforms = {
    uTime: { value: 0 }, uPixelRatio: { value: 1 }, uBright: { value: 1 },
    uSparkle: { value: 0 }, uHeight: { value: 600 },
  };
  const bulbs = new THREE.Points(bulbGeo, new THREE.ShaderMaterial({
    vertexShader: bulbVertex, fragmentShader: bulbFragment, uniforms: bulbUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  group.add(bulbs);

  // bagliori: alone attorno alla torre e luce calda alla base
  const glowTex = glowTexture(128, [[0, 1], [0.3, 0.42], [0.65, 0.1], [1, 0]]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa860, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(300, 470, 1);
  halo.position.set(0, 140, -20);
  group.add(halo);
  const baseGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a50, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  baseGlow.scale.set(360, 140, 1);
  baseGlow.position.set(0, 30, -20);
  group.add(baseGlow);

  // lanterna e fari rotanti
  const lantern = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0d0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  lantern.scale.setScalar(26);
  lantern.position.set(0, 298, 0);
  group.add(lantern);

  const beamGeo = new THREE.CylinderGeometry(0.6, 70, 1700, 24, 1, true);
  beamGeo.translate(0, -850, 0); // la punta stretta nell'origine
  beamGeo.rotateZ(Math.PI / 2); // asse orizzontale lungo +x
  const beamUniforms = { uOpacity: { value: 0.13 }, uColor: { value: new THREE.Color(1, 0.9, 0.72) } };
  const beamMat = new THREE.ShaderMaterial({
    vertexShader: beamVertex, fragmentShader: beamFragment, uniforms: beamUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, 298, 0);
  for (const r of [0, Math.PI]) {
    const tilt = new THREE.Group();
    tilt.rotation.y = r;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.z = 0.05; // leggermente verso l'alto
    tilt.add(beam);
    beamPivot.add(tilt);
  }
  group.add(beamPivot);

  // luce rossa di segnalazione in cima all'antenna
  const redLight = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  redLight.scale.setScalar(9);
  redLight.position.set(0, 331, 0);
  group.add(redLight);

  const tint = new THREE.Color();
  const white = new THREE.Color(1, 1, 1);
  const rose = new THREE.Color(1, 0.8, 0.86);

  const state = { sparkle: 0, sparkleTarget: 0, boost: 1, boostTarget: 1 };

  return {
    group,
    setPixelRatio(pr) { bulbUniforms.uPixelRatio.value = pr; },
    setViewportHeight(h) { bulbUniforms.uHeight.value = h * 0.9; },
    /** 0…1: intensità dello scintillio bianco. */
    setSparkle(v) { state.sparkleTarget = v; },
    /** Moltiplicatore di luminosità (festa, mezzanotte). */
    setBoost(v) { state.boostTarget = v; },
    update(t, dt, festive, day = 0, golden = 0) {
      const night = Math.max(0, 1 - day);
      const k = 1 - Math.exp(-dt * 1.6);
      state.sparkle += (state.sparkleTarget - state.sparkle) * (1 - Math.exp(-dt * 3));
      state.boost += (state.boostTarget - state.boost) * k;

      // respiro: scala, quota e luce su cicli lunghi e sfasati
      const breath = Math.sin((t * Math.PI * 2) / 9.5);
      const breath2 = Math.sin((t * Math.PI * 2) / 14.3 + 1.2);
      group.scale.setScalar(1 + breath * 0.0045);
      group.position.y = breath2 * 0.7;
      group.rotation.y = 0.42 + Math.sin((t * Math.PI * 2) / 52) * 0.055;

      const bright = state.boost * (1 + breath * 0.05 + breath2 * 0.03);
      lineMat.opacity = 0.62 * bright * night;
      fillMat.opacity = 0.075 * bright * night;
      dayLines.visible = dayFill.visible = day > 0.01;
      dayLineMat.opacity = 0.85 * day;
      dayFillMat.opacity = 0.2 * day;
      // al tramonto il ferro prende un riflesso caldo
      dayLineMat.color.setRGB(0.31 + golden * 0.25, 0.25 + golden * 0.1, 0.22);
      bulbUniforms.uTime.value = t;
      bulbUniforms.uBright.value = bright * night;
      bulbUniforms.uSparkle.value = state.sparkle * Math.max(0.25, night);
      halo.material.opacity = (0.18 + festive * 0.08) * bright * night;
      baseGlow.material.opacity = 0.3 * bright * night;
      tint.copy(white).lerp(rose, festive * 0.35);
      lineMat.color.copy(tint);
      fillMat.color.copy(tint);

      beamPivot.rotation.y = (t * Math.PI * 2) / 26;
      beamUniforms.uOpacity.value = (0.11 + festive * 0.05) * Math.min(1.6, state.boost) * night;
      lantern.material.opacity = (0.75 + 0.2 * Math.sin(t * 2.1)) * night;
      // lampeggio rosso: due battiti brevi ogni 3 secondi circa
      const ph = t % 3;
      redLight.material.opacity = ph < 0.25 || (ph > 0.5 && ph < 0.75) ? 0.9 : 0.06;
    },
  };
}

export const TOWER = { z: -750, height: 330 };
