/*
 * Texture generate al volo con un canvas 2D: nessuna immagine da scaricare.
 */
import * as THREE from "./three.js";

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function toTexture(c, opts = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  if (opts.repeatX) { t.wrapS = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Bagliore radiale morbido, per sprite e luci. */
export function glowTexture(size = 128, stops = [[0, 1], [0.18, 0.55], [0.45, 0.12], [1, 0]]) {
  const [c, g] = canvas(size, size);
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, a] of stops) grd.addColorStop(o, `rgba(255,255,255,${a})`);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return toTexture(c);
}

/** Luna: disco caldo con qualche macchia appena accennata. */
export function moonTexture(size = 256) {
  const [c, g] = canvas(size, size);
  const r = size * 0.36;
  const cx = size / 2;
  const halo = g.createRadialGradient(cx, cx, r * 0.9, cx, cx, size / 2);
  halo.addColorStop(0, "rgba(255,240,215,.35)");
  halo.addColorStop(1, "rgba(255,240,215,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);
  const disc = g.createRadialGradient(cx - r * 0.3, cx - r * 0.35, r * 0.1, cx, cx, r);
  disc.addColorStop(0, "#fff8ea");
  disc.addColorStop(0.7, "#f3e6cc");
  disc.addColorStop(1, "#d9c9a8");
  g.fillStyle = disc;
  g.beginPath();
  g.arc(cx, cx, r, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "multiply";
  const spots = [[-0.25, -0.1, 0.22], [0.2, 0.15, 0.16], [0.05, -0.35, 0.12], [-0.1, 0.32, 0.1], [0.32, -0.18, 0.09]];
  for (const [x, y, s] of spots) {
    const sg = g.createRadialGradient(cx + x * r, cx + y * r, 0, cx + x * r, cx + y * r, s * r);
    sg.addColorStop(0, "rgba(190,170,140,.55)");
    sg.addColorStop(1, "rgba(190,170,140,0)");
    g.fillStyle = sg;
    g.beginPath();
    g.arc(cx + x * r, cx + y * r, s * r, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(c);
}

/* -------- Tetti di Parigi: silhouette haussmanniane con mansarde, comignoli e finestre accese -------- */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Uno strato di tetti. `fill` è il colore della muratura (già "nebbiato" per gli strati lontani),
 * `lit` la probabilità che una finestra sia accesa. Il canvas è trasparente sopra i tetti.
 */
export function roofTexture({ seed = 1, width = 2048, height = 320, fill = "#05060f", rim = "rgba(255,210,150,.08)", lit = 0.12, minH = 0.35, maxH = 0.8, windowScale = 1 }) {
  const [c, g] = canvas(width, height);
  const r = rng(seed);
  let x = -10;
  g.fillStyle = fill;
  const windows = [];
  while (x < width + 10) {
    const w = 60 + r() * 140;
    const body = height * (minH + r() * (maxH - minH) * 0.75);
    const roofH = 14 + r() * 26;
    const top = height - body;
    // corpo
    g.fillStyle = fill;
    g.fillRect(x, top, w + 1, body);
    // mansarda: trapezio sopra il corpo
    const inset = 6 + r() * 10;
    g.beginPath();
    g.moveTo(x - 2, top + 1);
    g.lineTo(x + inset, top - roofH);
    g.lineTo(x + w - inset, top - roofH);
    g.lineTo(x + w + 2, top + 1);
    g.closePath();
    g.fill();
    // abbaini
    const dormers = Math.floor((w - inset * 2) / 34);
    for (let i = 0; i < dormers; i++) {
      if (r() < 0.35) continue;
      const dx = x + inset + 10 + i * 34;
      g.fillRect(dx, top - roofH * 0.75, 12, roofH * 0.75);
      g.beginPath();
      g.moveTo(dx - 2, top - roofH * 0.75);
      g.lineTo(dx + 6, top - roofH * 0.75 - 7);
      g.lineTo(dx + 14, top - roofH * 0.75);
      g.fill();
      if (r() < lit * 1.6) windows.push([dx + 3, top - roofH * 0.6, 6 * windowScale, 8 * windowScale, r()]);
    }
    // comignoli
    const chimneys = 1 + Math.floor(r() * 3);
    for (let i = 0; i < chimneys; i++) {
      const cx = x + inset + r() * (w - inset * 2 - 14);
      const ch = 10 + r() * 22;
      g.fillRect(cx, top - roofH - ch, 10 + r() * 8, ch + 2);
      // vasi sui comignoli
      for (let k = 0; k < 3; k++) if (r() < 0.7) g.fillRect(cx + 1 + k * 5, top - roofH - ch - 4, 3, 5);
    }
    // antenne sottili
    if (r() < 0.3) {
      const ax = x + w * r();
      g.fillRect(ax, top - roofH - 34, 1.2, 34);
      g.fillRect(ax - 7, top - roofH - 26, 15, 1.2);
    }
    // finestre del corpo, su file regolari
    const cols = Math.floor((w - 12) / 18);
    const rows = Math.floor((body - 10) / 26);
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if (r() < lit) windows.push([x + 9 + cx * 18, top + 12 + ry * 26, 7 * windowScale, 12 * windowScale, r()]);
      }
    }
    x += w + (r() < 0.2 ? r() * 8 : 0);
  }
  // bordo superiore appena illuminato dalla città
  g.globalCompositeOperation = "source-atop";
  const rimGrad = g.createLinearGradient(0, 0, 0, height);
  rimGrad.addColorStop(0, rim);
  rimGrad.addColorStop(0.35, "rgba(0,0,0,0)");
  g.fillStyle = rimGrad;
  g.fillRect(0, 0, width, height);
  g.globalCompositeOperation = "source-over";
  // finestre accese: calde, qualcuna azzurrina (televisori)
  for (const [wx, wy, ww, wh, k] of windows) {
    g.fillStyle = k < 0.12 ? "rgba(170,190,255,.75)" : k < 0.55 ? "rgba(255,196,120,.85)" : "rgba(255,170,90,.7)";
    g.fillRect(wx, wy, ww, wh);
  }
  return toTexture(c, { repeatX: true });
}

/** Banda di foschia orizzontale, con un po' di rumore, ripetibile in orizzontale. */
export function hazeTexture(seed = 3, width = 1024, height = 256) {
  const [c, g] = canvas(width, height);
  const r = rng(seed);
  for (let i = 0; i < 90; i++) {
    const x = r() * width;
    const y = height * (0.35 + r() * 0.35);
    const rx = 80 + r() * 220;
    const ry = 20 + r() * 50;
    for (const off of [-width, 0, width]) {
      const grd = g.createRadialGradient(x + off, y, 0, x + off, y, rx);
      grd.addColorStop(0, `rgba(255,255,255,${0.05 + r() * 0.07})`);
      grd.addColorStop(1, "rgba(255,255,255,0)");
      g.save();
      g.translate(x + off, y);
      g.scale(1, ry / rx);
      g.translate(-(x + off), -y);
      g.fillStyle = grd;
      g.fillRect(x + off - rx, y - rx, rx * 2, rx * 2);
      g.restore();
    }
  }
  return toTexture(c, { repeatX: true });
}
