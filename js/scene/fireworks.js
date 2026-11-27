/*
 * Fuochi d'artificio sopra Parigi, nello stesso spazio 3D della torre (quindi dietro i tetti,
 * con il parallax giusto).
 *
 * Un unico pool di particelle su CPU → un solo draw call additivo. Ogni particella ha drag,
 * gravità, un colore che dal bianco incandescente vira al suo colore e poi si spegne; le "stelle"
 * lasciano scie di scintille. Tipi: peonia, peonia a due colori, anello, salice dorato,
 * crisantemo che crepita, cuore (rarissimo, solo nei momenti importanti).
 */
import * as THREE from "./three.js";
import { TOWER } from "./eiffel.js";

const PALETTE = {
  gold: new THREE.Color(1.0, 0.78, 0.42),
  champagne: new THREE.Color(1.0, 0.9, 0.72),
  rose: new THREE.Color(1.0, 0.56, 0.68),
  blush: new THREE.Color(1.0, 0.74, 0.8),
  red: new THREE.Color(1.0, 0.3, 0.38),
  white: new THREE.Color(1.0, 0.97, 0.93),
};
const COMBOS = [
  ["gold", "champagne"], ["rose", "gold"], ["white", "blush"], ["red", "gold"],
  ["champagne", "rose"], ["blush", "white"], ["gold", "red"],
];

const vertex = /* glsl */`
  attribute vec3 aColor;
  attribute float aSize;
  uniform float uPixelRatio;
  uniform float uHeight;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uHeight / -mv.z, 0.0, 40.0) * uPixelRatio;
    vColor = aColor;
  }
`;
const fragment = /* glsl */`
  precision mediump float;
  varying vec3 vColor;
  uniform float uNight;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = exp(-d * d * 9.0);
    float halo = exp(-d * 3.2) * 0.35;
    float a = (core + halo) * (1.0 - smoothstep(0.85, 1.0, d));
    gl_FragColor = vec4(vColor * a * uNight, 1.0);
  }
`;
// Di giorno la luce additiva sparirebbe nel cielo chiaro: stesse particelle, ma con colore pieno e trasparenza.
const dayFragment = /* glsl */`
  precision mediump float;
  varying vec3 vColor;
  uniform float uDay;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float shape = exp(-d * d * 5.0) * (1.0 - smoothstep(0.85, 1.0, d));
    float l = max(vColor.r, max(vColor.g, vColor.b));
    vec3 c = vColor / max(l, 0.001);
    c = pow(c, vec3(1.6)) * vec3(0.95, 0.82, 0.86);
    gl_FragColor = vec4(c, shape * min(1.0, l * 1.4) * uDay);
  }
`;

const KIND = { STAR: 0, TRAIL: 1, ROCKET: 2, GLITTER: 3 };

export function createFireworks(scene, quality, { onFlash } = {}) {
  const MAX = quality.sparks;
  // stato per particella
  const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
  const vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
  const life = new Float32Array(MAX), maxLife = new Float32Array(MAX);
  const drag = new Float32Array(MAX), grav = new Float32Array(MAX), size = new Float32Array(MAX);
  const trailRate = new Float32Array(MAX), trailAcc = new Float32Array(MAX);
  const kind = new Uint8Array(MAX), crackle = new Uint8Array(MAX);
  const c1 = new Float32Array(MAX * 3), c2 = new Float32Array(MAX * 3);
  const shellOf = new Int32Array(MAX);
  let count = 0;

  // buffer per la GPU
  const gPos = new Float32Array(MAX * 3);
  const gCol = new Float32Array(MAX * 3);
  const gSize = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(gSize, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", aPos);
  geo.setAttribute("aColor", aCol);
  geo.setAttribute("aSize", aSize);
  geo.setDrawRange(0, 0);
  const uniforms = { uPixelRatio: { value: 1 }, uHeight: { value: 600 }, uNight: { value: 1 }, uDay: { value: 0 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  scene.add(points);
  const dayPoints = new THREE.Points(geo, new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: dayFragment, uniforms,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  }));
  dayPoints.frustumCulled = false;
  dayPoints.visible = false;
  scene.add(dayPoints);

  const pending = []; // razzi programmati: { at, opts }
  const shells = new Map(); // id → { type, colors, ... } per i razzi in volo
  let shellId = 1;
  let time = 0;
  let viewHalfWidth = 220;

  function spawn(o) {
    if (count >= MAX) return -1;
    const i = count++;
    px[i] = o.x; py[i] = o.y; pz[i] = o.z;
    vx[i] = o.vx || 0; vy[i] = o.vy || 0; vz[i] = o.vz || 0;
    life[i] = 0;
    maxLife[i] = o.life;
    drag[i] = o.drag ?? 1.2;
    grav[i] = o.grav ?? 14;
    size[i] = o.size ?? 2;
    trailRate[i] = o.trail ?? 0;
    trailAcc[i] = Math.random();
    kind[i] = o.kind ?? KIND.STAR;
    crackle[i] = o.crackle ? 1 : 0;
    const a = o.color || PALETTE.gold;
    const b = o.color2 || a;
    c1[i * 3] = a.r; c1[i * 3 + 1] = a.g; c1[i * 3 + 2] = a.b;
    c2[i * 3] = b.r; c2[i * 3 + 1] = b.g; c2[i * 3 + 2] = b.b;
    shellOf[i] = o.shell || 0;
    return i;
  }

  function kill(i) {
    const last = --count;
    if (i === last) return;
    px[i] = px[last]; py[i] = py[last]; pz[i] = pz[last];
    vx[i] = vx[last]; vy[i] = vy[last]; vz[i] = vz[last];
    life[i] = life[last]; maxLife[i] = maxLife[last];
    drag[i] = drag[last]; grav[i] = grav[last]; size[i] = size[last];
    trailRate[i] = trailRate[last]; trailAcc[i] = trailAcc[last];
    kind[i] = kind[last]; crackle[i] = crackle[last]; shellOf[i] = shellOf[last];
    for (let k = 0; k < 3; k++) { c1[i * 3 + k] = c1[last * 3 + k]; c2[i * 3 + k] = c2[last * 3 + k]; }
  }

  /* ---------------- esplosioni ---------------- */

  function sphereDirs(n) {
    const out = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = ga * i + Math.random() * 0.2;
      out.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    }
    return out;
  }

  function burst(shell, x, y, z) {
    const s = shell;
    const [ca, cb] = s.colors.map((k) => PALETTE[k]);
    const scale = s.scale;
    const light = ca.clone().lerp(cb, 0.3);
    onFlash?.(light, 0.09 + 0.09 * scale * (s.type === "heart" ? 1.4 : 1));
    // nucleo incandescente
    spawn({ x, y, z, life: 0.4, size: 26 * scale, drag: 0, grav: 0, color: PALETTE.white, color2: ca, kind: KIND.GLITTER });

    const budget = Math.max(0, MAX - count) * 0.6;
    if (s.type === "heart") {
      const n = Math.min(150, budget);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const sp = 6.4 * scale;
        spawn({
          x, y, z, vx: hx * sp, vy: hy * sp + 6, vz: (Math.random() - 0.5) * 4,
          life: 2.6 + Math.random() * 0.4, drag: 1.35, grav: 5, size: 6 * scale,
          color: ca, color2: cb, trail: 18, shell: 0,
        });
      }
      // un secondo cuore più piccolo, dorato, al centro
      for (let i = 0; i < Math.min(50, budget * 0.4); i++) {
        const t = (i / 50) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        spawn({ x, y, z, vx: hx * 3.4 * scale, vy: hy * 3.4 * scale + 4, vz: 0, life: 2.2, drag: 1.35, grav: 5, size: 4.6 * scale, color: PALETTE.gold, color2: PALETTE.champagne, trail: 8 });
      }
      return;
    }

    if (s.type === "willow") {
      const dirs = sphereDirs(Math.min(90, budget));
      for (const [dx, dy, dz] of dirs) {
        const sp = (95 + Math.random() * 15) * scale;
        spawn({ x, y, z, vx: dx * sp, vy: dy * sp + 6, vz: dz * sp, life: 4.4 + Math.random() * 1.4, drag: 2.1, grav: 7, size: 5 * scale, color: PALETTE.gold, color2: PALETTE.champagne, trail: 30 });
      }
      return;
    }

    if (s.type === "ring") {
      const n = Math.min(70, budget);
      const tiltA = Math.random() * Math.PI;
      const tiltB = 0.5 + Math.random() * 0.7;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        let dx = Math.cos(t), dy = Math.sin(t) * Math.cos(tiltB), dz = Math.sin(t) * Math.sin(tiltB);
        const rx = dx * Math.cos(tiltA) - dy * Math.sin(tiltA);
        const ry = dx * Math.sin(tiltA) + dy * Math.cos(tiltA);
        dx = rx; dy = ry;
        const sp = 130 * scale;
        spawn({ x, y, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, life: 2.1 + Math.random() * 0.3, drag: 1.5, grav: 10, size: 5.8 * scale, color: ca, color2: cb, trail: 14 });
      }
      // nucleo a sfera piccola
      for (const [dx, dy, dz] of sphereDirs(Math.min(36, budget * 0.3))) {
        const sp = 45 * scale;
        spawn({ x, y, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, life: 1.5, drag: 1.6, grav: 10, size: 3.2 * scale, color: cb, color2: ca });
      }
      return;
    }

    // peonia / crisantemo
    const n = Math.min(s.type === "chrysanthemum" ? 120 : 140, budget);
    const dirs = sphereDirs(n);
    for (const [dx, dy, dz] of dirs) {
      const sp = (128 + Math.random() * 18) * scale;
      spawn({
        x, y, z, vx: dx * sp, vy: dy * sp + 3, vz: dz * sp,
        life: 2.0 + Math.random() * 0.7, drag: 1.45, grav: 12, size: 5.8 * scale,
        color: ca, color2: cb, trail: s.type === "chrysanthemum" ? 22 : 12,
        crackle: s.type === "chrysanthemum",
      });
    }
  }

  /* ---------------- update ---------------- */

  const col = new THREE.Color();
  function update(dt, camera) {
    time += dt;
    // razzi programmati
    for (let k = pending.length - 1; k >= 0; k--) {
      if (pending[k].at <= time) {
        launchNow(pending[k].opts);
        pending.splice(k, 1);
      }
    }

    let i = 0;
    while (i < count) {
      life[i] += dt;
      const L = life[i] / maxLife[i];
      if (L >= 1) {
        if (kind[i] === KIND.ROCKET) {
          const sh = shells.get(shellOf[i]);
          if (sh) { burst(sh, px[i], py[i], pz[i]); shells.delete(shellOf[i]); }
        } else if (crackle[i] && Math.random() < 0.55) {
          // il crisantemo crepita: piccole scintille bianche che si accendono e spariscono
          for (let k = 0; k < 2; k++) {
            spawn({ x: px[i], y: py[i], z: pz[i], vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, vz: (Math.random() - 0.5) * 30, life: 0.25 + Math.random() * 0.35, drag: 3, grav: 6, size: 2.8, color: PALETTE.white, kind: KIND.GLITTER });
          }
        }
        kill(i);
        continue;
      }
      const d = Math.exp(-drag[i] * dt);
      vx[i] *= d; vy[i] = vy[i] * d - grav[i] * dt; vz[i] *= d;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;

      // scie
      if (trailRate[i] > 0 && count < MAX - 4) {
        trailAcc[i] += trailRate[i] * dt;
        while (trailAcc[i] >= 1) {
          trailAcc[i] -= 1;
          const rocket = kind[i] === KIND.ROCKET;
          spawn({
            x: px[i] + (Math.random() - 0.5) * 0.6, y: py[i], z: pz[i] + (Math.random() - 0.5) * 0.6,
            vx: vx[i] * 0.04 + (Math.random() - 0.5) * 2, vy: vy[i] * 0.04 - 1.5, vz: vz[i] * 0.04,
            life: rocket ? 0.5 + Math.random() * 0.4 : 0.55 + Math.random() * 0.6,
            drag: 2.4, grav: rocket ? 9 : 3, size: rocket ? 3 : size[i] * 0.55,
            color: rocket ? PALETTE.champagne : col.setRGB(c2[i * 3], c2[i * 3 + 1], c2[i * 3 + 2]),
            kind: KIND.TRAIL,
          });
        }
      }
      i++;
    }

    // scrittura nei buffer GPU
    for (let j = 0; j < count; j++) {
      const L = life[j] / maxLife[j];
      gPos[j * 3] = px[j]; gPos[j * 3 + 1] = py[j]; gPos[j * 3 + 2] = pz[j];
      let r, g, b, a, s = size[j];
      if (kind[j] === KIND.STAR) {
        // bianco incandescente → colore → secondo colore → spegnimento
        const heat = Math.max(0, 1 - L * 6);
        const mix = Math.min(1, Math.max(0, (L - 0.45) / 0.4));
        r = c1[j * 3] + (c2[j * 3] - c1[j * 3]) * mix;
        g = c1[j * 3 + 1] + (c2[j * 3 + 1] - c1[j * 3 + 1]) * mix;
        b = c1[j * 3 + 2] + (c2[j * 3 + 2] - c1[j * 3 + 2]) * mix;
        r += (1 - r) * heat; g += (1 - g) * heat; b += (1 - b) * heat;
        a = L < 0.05 ? L / 0.05 : Math.pow(1 - L, 1.6);
        if (L > 0.7) a *= 0.65 + 0.35 * Math.sin(time * 40 + j); // sfarfallio finale
        a *= 1.25;
      } else if (kind[j] === KIND.TRAIL) {
        r = c1[j * 3]; g = c1[j * 3 + 1]; b = c1[j * 3 + 2];
        a = Math.pow(1 - L, 2) * 0.55;
        s *= 1 - L * 0.5;
      } else if (kind[j] === KIND.ROCKET) {
        r = 1; g = 0.86; b = 0.66;
        a = 0.9;
      } else {
        r = c1[j * 3] + (c2[j * 3] - c1[j * 3]) * L;
        g = c1[j * 3 + 1] + (c2[j * 3 + 1] - c1[j * 3 + 1]) * L;
        b = c1[j * 3 + 2] + (c2[j * 3 + 2] - c1[j * 3 + 2]) * L;
        a = Math.pow(1 - L, 1.2) * 1.4;
      }
      gCol[j * 3] = r * a; gCol[j * 3 + 1] = g * a; gCol[j * 3 + 2] = b * a;
      gSize[j] = s;
    }
    geo.setDrawRange(0, count);
    if (count) {
      aPos.needsUpdate = true;
      aCol.needsUpdate = true;
      aSize.needsUpdate = true;
    }
  }

  /* ---------------- API ---------------- */

  function launchNow(opts = {}) {
    const type = opts.type || pickType(opts.festive);
    const colors = opts.colors || (type === "heart" ? ["rose", "red"] : type === "willow" ? ["gold", "champagne"] : COMBOS[(Math.random() * COMBOS.length) | 0]);
    const scale = opts.scale ?? (0.85 + Math.random() * 0.35);
    const id = shellId++;
    shells.set(id, { type, colors, scale });
    const tx = opts.x ?? (Math.random() * 2 - 1) * viewHalfWidth * 0.8;
    const ty = opts.y ?? 175 + Math.random() * 150;
    const tz = opts.z ?? TOWER.z + (Math.random() - 0.5) * 260;
    const startY = 10;
    const flight = opts.flight ?? 1.5 + Math.random() * 0.5;
    // velocità iniziale esatta per arrivare in quota in `flight` secondi con drag lineare k e gravità g:
    // y(T) = y0 + (v0 + g/k)(1 - e^-kT)/k - gT/k
    const k = 0.35;
    const g = 4;
    const vyNeed = ((ty - startY + (g * flight) / k) * k) / (1 - Math.exp(-k * flight)) - g / k;
    spawn({
      x: tx + (Math.random() - 0.5) * 30, y: startY, z: tz,
      vx: (Math.random() - 0.5) * 6, vy: vyNeed, vz: 0,
      life: flight, drag: k, grav: g, size: 3.6, kind: KIND.ROCKET,
      trail: 46, shell: id,
    });
  }

  function pickType(festive) {
    const r = Math.random();
    if (r < 0.34) return "peony";
    if (r < 0.56) return "chrysanthemum";
    if (r < 0.74) return "willow";
    if (r < 0.92 || !festive) return "ring";
    return "heart";
  }

  return {
    update,
    get active() { return count > 0 || pending.length > 0; },
    setPixelRatio(pr) { uniforms.uPixelRatio.value = pr; },
    setViewportHeight(h) { uniforms.uHeight.value = h * 0.9; },
    setViewHalfWidth(w) { viewHalfWidth = w; },
    setDay(day) {
      uniforms.uDay.value = day;
      uniforms.uNight.value = 1 - day;
      dayPoints.visible = day > 0.01;
      points.visible = day < 0.99;
    },
    /** Lancia un razzo, eventualmente con ritardo in secondi. */
    launch(opts = {}, delay = 0) {
      if (delay <= 0) launchNow(opts);
      else pending.push({ at: time + delay, opts });
    },
    /** Una raffica di n razzi distribuiti in `duration` secondi. */
    salvo(n, duration = 4, extra = {}) {
      for (let k = 0; k < n; k++) this.launch({ ...extra }, (k / Math.max(1, n - 1)) * duration * (0.7 + Math.random() * 0.3));
    },
    clear() { pending.length = 0; },
  };
}
