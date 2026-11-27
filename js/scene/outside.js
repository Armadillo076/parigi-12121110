/*
 * La vista dalla finestra: un renderer WebGL grande quanto il vano della finestra.
 * Compone cielo, città, torre e fuochi; muove la camera con un parallax opposto a quello della stanza
 * (così la profondità si "sente"), gestisce resize, pixel ratio adattivo e pausa a scheda nascosta.
 */
import * as THREE from "./three.js";
import { createSky } from "./sky.js";
import { createCity, CAM_Y } from "./city.js";
import { createEiffel, TOWER } from "./eiffel.js";
import { createFireworks } from "./fireworks.js";
import { loop, measureFrames } from "../utils/loop.js";
import { pointer } from "../utils/pointer.js";
import { pixelRatio } from "../utils/device.js";

export function createOutside(container, quality, { onFlash } = {}) {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x05060f, 1);
  container.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 6000);
  // la camera guarda appena sopra l'orizzonte: la torre sta in alto nella finestra, la busta davanti ai tetti
  const target = new THREE.Vector3(0, 98, TOWER.z);

  const sky = createSky(scene, quality);
  const city = createCity(scene, quality);
  const eiffel = createEiffel(scene, quality);
  const fireworks = createFireworks(scene, quality, {
    onFlash(color, intensity) {
      // di giorno i lampi quasi non illuminano cielo e stanza
      const k = 1 - state.day * 0.85;
      sky.flash(color, intensity * k);
      onFlash?.(color, intensity * k);
    },
  });

  let dpr = pixelRatio(quality.dpr);
  const state = {
    festive: 0, festiveTarget: 0,
    intro: 0, // 0 → 1 durante l'ingresso: la camera avanza piano
    dim: 0,
    day: 0, dayTarget: 0,
    golden: 0, goldenTarget: 0,
  };

  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // su finestre molto larghe si allarga un po' il campo, su quelle strette si stringe per tenere la torre grande
    camera.fov = THREE.MathUtils.clamp(40 + (0.62 - aspect) * 6, 36, 44);
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(TOWER.z);
    fireworks.setViewHalfWidth(halfH * aspect);
    const viewportHeightPx = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const o of [sky, city, eiffel, fireworks]) o.setPixelRatio?.(dpr);
    eiffel.setViewportHeight(viewportHeightPx);
    fireworks.setViewportHeight(viewportHeightPx);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let reduced = quality.reduced;
  const off = loop.add((dt, t) => {
    const k = 1 - Math.exp(-dt * 0.8);
    state.festive += (state.festiveTarget - state.festive) * k;
    if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / 5.5);
    const ease = 1 - Math.pow(1 - state.intro, 3);

    // camera: avanzamento iniziale, deriva, parallax (opposto alla stanza)
    const px = reduced ? 0 : pointer.sx;
    const py = reduced ? 0 : pointer.sy;
    camera.position.set(-px * 16, CAM_Y + py * 7 + (1 - ease) * 8, (1 - ease) * 40);
    camera.lookAt(target.x - px * 4, target.y + (1 - ease) * 6, target.z);

    const time = reduced ? 0 : t;
    // luce del giorno: segue l'ora con una transizione morbida (pochi secondi)
    const kd = reduced ? 1 : 1 - Math.exp(-dt * 0.6);
    state.day += (state.dayTarget - state.day) * kd;
    state.golden += (state.goldenTarget - state.golden) * kd;
    sky.update(time, state.festive, dt, state.day, state.golden);
    city.update(time, reduced ? 0 : dt, state.festive, state.day, state.golden);
    eiffel.update(time + 0.0001, reduced ? 0.016 : dt, state.festive, state.day, state.golden);
    fireworks.setDay(state.day);
    fireworks.update(reduced ? 0 : dt, camera);
    renderer.render(scene, camera);
  });

  // pixel ratio adattivo: se i primi secondi sono lenti, si scende di un gradino (fino a 1)
  measureFrames(2.5).then(async (ms) => {
    if (ms > 22 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.5);
      resize();
      const ms2 = await measureFrames(2);
      if (ms2 > 24 && dpr > 1) { dpr = 1; resize(); }
    }
  });

  return {
    renderer,
    fireworks,
    eiffel,
    /** 0 = notte normale, 1 = festa (transizione morbida). */
    setFestive(v) { state.festiveTarget = v; },
    /** day: 0 notte → 1 giorno; golden: luce di alba/tramonto. */
    setDaylight(day, golden = 0) { state.dayTarget = day; state.goldenTarget = golden; },
    setReduced(v) { reduced = v; },
    sparkle(v) { eiffel.setSparkle(v); },
    boost(v) { eiffel.setBoost(v); },
    /** Coordinate di schermo (relative al vano) → razzo verso quel punto del cielo. */
    launchAt(nx, ny, opts = {}) {
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(TOWER.z);
      const x = nx * halfH * camera.aspect;
      const y = THREE.MathUtils.clamp(target.y - ny * halfH, 160, 330);
      fireworks.launch({ x, y, ...opts });
    },
    destroy() { off(); ro.disconnect(); renderer.dispose(); },
  };
}
