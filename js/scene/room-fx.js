/*
 * Dentro la stanza, davanti alla finestra: pochi cuori tridimensionali (estrusi, con smusso,
 * metallo rosa e oro illuminato dalla lampada e dalla luce fredda della finestra) che entrano,
 * ruotano lentamente e svaniscono; un pulviscolo dorato che galleggia; scoppi di scintille.
 *
 * Regola: pochi elementi, mai sopra la busta. I cuori nascono ai lati e non attraversano il centro.
 */
import * as THREE from "./three.js";
import { loop } from "../utils/loop.js";
import { pixelRatio } from "../utils/device.js";

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.95);
  s.bezierCurveTo(-0.35, -0.6, -1.0, -0.25, -1.0, 0.28);
  s.bezierCurveTo(-1.0, 0.72, -0.62, 1.0, -0.3, 1.0);
  s.bezierCurveTo(-0.12, 1.0, 0.0, 0.88, 0.0, 0.7);
  s.bezierCurveTo(0.0, 0.88, 0.12, 1.0, 0.3, 1.0);
  s.bezierCurveTo(0.62, 1.0, 1.0, 0.72, 1.0, 0.28);
  s.bezierCurveTo(1.0, -0.25, 0.35, -0.6, 0, -0.95);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.32, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.14, bevelSegments: 5, curveSegments: 28,
  });
  g.center();
  g.computeVertexNormals();
  return g;
}

const dustVertex = /* glsl */`
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uAmount;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.11 + aPhase * 30.0) * 0.35;
    p.y += mod(uTime * (0.03 + aPhase * 0.05) + aPhase * 9.0, 9.0) - 4.5;
    p.z += cos(uTime * 0.09 + aPhase * 20.0) * 0.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aPhase * 1.6) + aPhase * 60.0);
    float edge = smoothstep(4.5, 3.2, abs(p.y));
    vAlpha = tw * edge * uAmount;
    gl_PointSize = aSize * uPixelRatio * (12.0 / -mv.z);
  }
`;
const dustFragment = /* glsl */`
  precision mediump float;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    float k = a * a * vAlpha;
    gl_FragColor = vec4(vec3(1.0, 0.84, 0.58) * k, k);
  }
`;

const sparkVertex = /* glsl */`
  attribute vec3 aColor;
  attribute float aSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (12.0 / -mv.z);
    vColor = aColor;
  }
`;
const sparkFragment = /* glsl */`
  precision mediump float;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 7.0) + exp(-d * 3.0) * 0.25;
    a *= 1.0 - smoothstep(0.85, 1.0, d);
    gl_FragColor = vec4(vColor * a, min(1.0, a));
  }
`;

// Il canvas è trasparente sopra la stanza: la luce si somma in forma premoltiplicata (rgb·a, a),
// altrimenti i bordi delle particelle diventerebbero quadratini neri opachi.
const ADD_PREMULT = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
};

export function createRoomFx(canvas, quality) {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: quality.tier !== "low", premultipliedAlpha: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const dpr = pixelRatio(Math.min(quality.dpr, 1.5));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 12);
  let visW = 1;
  let visH = 1;

  // luci: lampada calda in basso a sinistra, luce fredda dalla finestra dietro, ambiente blu notte
  scene.add(new THREE.HemisphereLight(0x8f9cff, 0x3a1830, 0.9));
  const lamp = new THREE.PointLight(0xffc996, 60, 40, 1.6);
  lamp.position.set(-7, -3, 7);
  scene.add(lamp);
  const rim = new THREE.DirectionalLight(0xb8c8ff, 1.4);
  rim.position.set(1, 3, -6);
  scene.add(rim);
  const key = new THREE.DirectionalLight(0xffe2c4, 1.15);
  key.position.set(3, 2, 8);
  scene.add(key);

  const heartGeo = heartGeometry();
  const materials = {
    rose: new THREE.MeshStandardMaterial({ color: 0xe07a90, metalness: 0.28, roughness: 0.34, emissive: 0x5a1628, emissiveIntensity: 0.55, transparent: true }),
    gold: new THREE.MeshStandardMaterial({ color: 0xf7e0b0, metalness: 0.4, roughness: 0.28, emissive: 0x6a4a1c, emissiveIntensity: 0.55, transparent: true }),
    blush: new THREE.MeshStandardMaterial({ color: 0xf6c2ca, metalness: 0.2, roughness: 0.4, emissive: 0x4a1c24, emissiveIntensity: 0.45, transparent: true }),
  };

  const hearts = [];
  let maxHearts = quality.hearts;
  let spawnTimer = 2.5;

  function spawnHeart(opts = {}) {
    const kindRoll = Math.random();
    const base = opts.material || (kindRoll < 0.55 ? "rose" : kindRoll < 0.82 ? "gold" : "blush");
    const mesh = new THREE.Mesh(heartGeo, base === "rose" ? materials.rose.clone() : base === "gold" ? materials.gold.clone() : materials.blush.clone());
    // nasce ai lati: mai nella colonna centrale dove stanno busta e torre
    const side = opts.side ?? (Math.random() < 0.5 ? -1 : 1);
    const z = opts.z ?? -2 + Math.random() * 4;
    const depthScale = (12 - z) / 12;
    const halfW = (visW / 2) * depthScale;
    const halfH = (visH / 2) * depthScale;
    const x = opts.x ?? side * halfW * (0.55 + Math.random() * 0.38);
    const y = opts.y ?? -halfH - 1;
    mesh.position.set(x, y, z);
    // su schermi stretti i cuori si rimpiccioliscono: restano dettagli, mai protagonisti
    const fit = THREE.MathUtils.clamp(visW / 9, 0.42, 1);
    const s = (opts.scale ?? 0.16 + Math.random() * 0.16) * fit;
    mesh.scale.setScalar(s);
    mesh.material.opacity = 0;
    scene.add(mesh);
    hearts.push({
      mesh, age: 0,
      life: opts.life ?? 16 + Math.random() * 8,
      vy: opts.vy ?? 0.22 + Math.random() * 0.16,
      sway: 0.25 + Math.random() * 0.35,
      swayF: 0.25 + Math.random() * 0.2,
      phase: Math.random() * 10,
      spin: (0.25 + Math.random() * 0.35) * (Math.random() < 0.5 ? -1 : 1),
      x0: x,
      fadeIn: opts.fadeIn ?? 2.5,
      halfH,
    });
  }

  // pulviscolo dorato
  const nd = quality.dust;
  const dp = new Float32Array(nd * 3);
  const dph = new Float32Array(nd);
  const ds = new Float32Array(nd);
  for (let i = 0; i < nd; i++) {
    dp.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 2, -3 + Math.random() * 6], i * 3);
    dph[i] = Math.random();
    ds[i] = 1.2 + Math.random() * 2.6;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(dph, 1));
  dustGeo.setAttribute("aSize", new THREE.BufferAttribute(ds, 1));
  const dustUniforms = { uTime: { value: 0 }, uPixelRatio: { value: dpr }, uAmount: { value: 0.7 } };
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    vertexShader: dustVertex, fragmentShader: dustFragment, uniforms: dustUniforms,
    transparent: true, depthWrite: false, ...ADD_PREMULT,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // scintille degli scoppi
  const SMAX = 900;
  const sp = new Float32Array(SMAX * 3), sv = new Float32Array(SMAX * 3);
  const sl = new Float32Array(SMAX), sml = new Float32Array(SMAX), ssz = new Float32Array(SMAX);
  const sc = new Float32Array(SMAX * 3);
  const gpos = new Float32Array(SMAX * 3), gcol = new Float32Array(SMAX * 3), gsize = new Float32Array(SMAX);
  let sCount = 0;
  const sparkGeo = new THREE.BufferGeometry();
  const aP = new THREE.BufferAttribute(gpos, 3).setUsage(THREE.DynamicDrawUsage);
  const aC = new THREE.BufferAttribute(gcol, 3).setUsage(THREE.DynamicDrawUsage);
  const aS = new THREE.BufferAttribute(gsize, 1).setUsage(THREE.DynamicDrawUsage);
  sparkGeo.setAttribute("position", aP);
  sparkGeo.setAttribute("aColor", aC);
  sparkGeo.setAttribute("aSize", aS);
  sparkGeo.setDrawRange(0, 0);
  const sparkUniforms = { uPixelRatio: { value: dpr } };
  const sparks = new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
    vertexShader: sparkVertex, fragmentShader: sparkFragment, uniforms: sparkUniforms,
    transparent: true, depthWrite: false, ...ADD_PREMULT,
  }));
  sparks.frustumCulled = false;
  scene.add(sparks);

  const SPARK_COLORS = [[1, 0.85, 0.55], [1, 0.93, 0.8], [1, 0.62, 0.7], [1, 0.78, 0.5]];

  function screenToWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return [((cx - r.left) / r.width - 0.5) * visW, -((cy - r.top) / r.height - 0.5) * visH];
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    visW = visH * camera.aspect;
  }
  window.addEventListener("resize", resize);
  resize();

  let idleFrames = 0;
  let reduced = quality.reduced;

  loop.add((dt, t) => {
    if (reduced) {
      if (idleFrames++ === 0) { renderer.clear(); }
      return;
    }
    dustUniforms.uTime.value = t;

    // cuori
    spawnTimer -= dt;
    if (spawnTimer <= 0 && hearts.length < maxHearts) {
      spawnHeart();
      spawnTimer = 7 + Math.random() * 9;
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.age += dt;
      const m = h.mesh;
      m.position.y += h.vy * dt;
      m.position.x = h.x0 + Math.sin(h.age * h.swayF + h.phase) * h.sway;
      // oscilla senza mai mettersi di taglio: il cuore resta sempre leggibile
      m.rotation.y = Math.sin(h.age * h.spin * 0.9 + h.phase) * 0.85;
      m.rotation.x = Math.sin(h.age * 0.4 + h.phase) * 0.25;
      m.rotation.z = Math.sin(h.age * 0.3 + h.phase) * 0.18;
      const fadeIn = Math.min(1, h.age / h.fadeIn);
      const fadeOut = Math.min(1, (h.life - h.age) / 3);
      const offTop = m.position.y > h.halfH + 1.2;
      m.material.opacity = Math.max(0, Math.min(fadeIn, fadeOut)) * 0.95;
      if (h.age >= h.life || offTop) {
        scene.remove(m);
        m.material.dispose();
        hearts.splice(i, 1);
      }
    }

    // scintille
    let i = 0;
    while (i < sCount) {
      sl[i] += dt;
      if (sl[i] >= sml[i]) {
        const last = --sCount;
        if (i !== last) {
          for (let k = 0; k < 3; k++) { sp[i * 3 + k] = sp[last * 3 + k]; sv[i * 3 + k] = sv[last * 3 + k]; sc[i * 3 + k] = sc[last * 3 + k]; }
          sl[i] = sl[last]; sml[i] = sml[last]; ssz[i] = ssz[last];
        }
        continue;
      }
      const d = Math.exp(-2.2 * dt);
      sv[i * 3] *= d; sv[i * 3 + 1] = sv[i * 3 + 1] * d - 1.4 * dt; sv[i * 3 + 2] *= d;
      sp[i * 3] += sv[i * 3] * dt; sp[i * 3 + 1] += sv[i * 3 + 1] * dt; sp[i * 3 + 2] += sv[i * 3 + 2] * dt;
      const L = sl[i] / sml[i];
      const a = Math.pow(1 - L, 1.5) * (0.7 + 0.3 * Math.sin(t * 30 + i));
      gpos[i * 3] = sp[i * 3]; gpos[i * 3 + 1] = sp[i * 3 + 1]; gpos[i * 3 + 2] = sp[i * 3 + 2];
      gcol[i * 3] = sc[i * 3] * a; gcol[i * 3 + 1] = sc[i * 3 + 1] * a; gcol[i * 3 + 2] = sc[i * 3 + 2] * a;
      gsize[i] = ssz[i];
      i++;
    }
    sparkGeo.setDrawRange(0, sCount);
    if (sCount) { aP.needsUpdate = true; aC.needsUpdate = true; aS.needsUpdate = true; }

    renderer.render(scene, camera);
  });

  return {
    setParty(on) { maxHearts = on ? quality.heartsParty : quality.hearts; dustUniforms.uAmount.value = on ? 1 : 0.7; },
    setReduced(v) { reduced = v; idleFrames = 0; },
    /** Scoppio di scintille da un punto dello schermo (px). */
    burst(cx, cy, { count = 80, speed = 2.6, spread = 1, life = 1.6 } = {}) {
      const [wx, wy] = screenToWorld(cx, cy);
      for (let k = 0; k < count && sCount < SMAX; k++) {
        const i = sCount++;
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        const v = speed * (0.4 + Math.random() * 0.8);
        sp[i * 3] = wx; sp[i * 3 + 1] = wy; sp[i * 3 + 2] = 0;
        sv[i * 3] = Math.sin(ph) * Math.cos(th) * v * spread;
        sv[i * 3 + 1] = Math.sin(ph) * Math.sin(th) * v + 0.6;
        sv[i * 3 + 2] = Math.cos(ph) * v * 0.5;
        sl[i] = 0;
        sml[i] = life * (0.6 + Math.random() * 0.7);
        ssz[i] = 2 + Math.random() * 3.5;
        sc.set(SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0], i * 3);
      }
    },
    /** Alcuni cuori che salgono insieme (mezzanotte, apertura della lettera). */
    heartRise(n = 6) {
      for (let k = 0; k < n; k++) {
        const side = k % 2 === 0 ? -1 : 1;
        spawnHeart({ side, life: 12 + Math.random() * 5, vy: 0.45 + Math.random() * 0.3, fadeIn: 1.2 });
      }
    },
  };
}
