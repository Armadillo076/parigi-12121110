/*
 * Punto d'ingresso. Collega l'interfaccia, il tempo e la scena 3D.
 *
 * Parametri utili nell'URL (per provare):
 *   ?ora=2026-12-11T23:59:45   (solo in locale) simula quell'istante (ora italiana) e lo fa scorrere
 *   ?reset                     dimentica gli eventi già visti (mezzanotte, attivazione, messaggi)
 *   ?qualita=alta|media|bassa  forza il livello degli effetti
 */
import { CONFIG } from "./config.js";
import { $, $$, store, reducedMotion, onReducedMotionChange, wait } from "./utils/dom.js";
import { clock, clockReady } from "./utils/time.js";
import { quality, hasWebGL } from "./utils/device.js";
import { loop } from "./utils/loop.js";
import { pointer } from "./utils/pointer.js";
import { T, phaseAt } from "./birthday/schedule.js";
import { createBirthdayMode, FLAGS } from "./birthday/birthday-mode.js";
import { createMidnight } from "./birthday/midnight.js";
import { createCountdown } from "./ui/countdown.js";
import { createBoardingPass } from "./ui/boarding-pass.js";
import { createEnvelope } from "./ui/envelope.js";
import { createCodeDialog } from "./ui/code-dialog.js";
import { createReader } from "./ui/reader.js";
import { createSecrets } from "./ui/secrets.js";
import { createWhisper } from "./ui/whisper.js";
import { createLetterFlow } from "./letter/letter-flow.js";

// chiavi di versioni precedenti del sito: la lettera non ricorda più né codice né lettura
["parigi-codice-ok", "parigi-lettera-letta", "parigi-chiave-risolta", "parigi-quiz-punti"].forEach((k) => store.remove(k));

if (new URLSearchParams(location.search).has("reset")) {
  [...Object.values(FLAGS), "parigi-messaggi"].forEach((k) => store.remove(k));
}

let scene = null; // vista dalla finestra (WebGL o fallback)
let roomFx = null; // effetti nella stanza
const getScene = () => scene;
const getRoomFx = () => roomFx;

/* ---------------- interfaccia ---------------- */

const countdown = createCountdown($("#countdown"));
createBoardingPass($("#pass"));
const whisper = createWhisper($("#whisper"));
const secrets = createSecrets();

const envelope = createEnvelope($("#envelope-wrap"), { onActivate: () => letter.onEnvelope() });
envelope.setHint(CONFIG.busta.suggerimento);

const codeDialog = createCodeDialog($("#code-dialog"), {
  onSubmit: (v) => letter.onCode(v),
  onClose: () => letter.onAccessClosed(),
});
const reader = createReader($("#reader"), { onRequestClose: () => letter.requestClose() });

const midnight = createMidnight($("#midnight"), {
  getScene,
  getRoomFx,
  onTitle: () => store.set(FLAGS.midnight, "1"),
});

const isBusy = () => codeDialog.isOpen || letter.reading;

let sceneReady;
const ready = new Promise((r) => { sceneReady = r; });

const birthday = createBirthdayMode({
  getScene, getRoomFx, whisper, midnight, isBusy, ready,
  getNow: () => clock.now(),
  onModeChange: updateMasthead,
});

$("#btn-replay").addEventListener("click", () => birthday.replayMidnight());

/* ---------------- lettera (vedi js/letter/) ---------------- */

const letter = createLetterFlow({
  envelope, codeDialog, reader,
  getNow: () => clock.now(),
  getRoomFx, getScene,
  isBlocked: () => midnight.playing,
  onReadingChange(on) {
    document.body.classList.toggle("is-reading", on);
    if (!on) birthday.refreshLook();
  },
});

/* ---------------- tempo e fasi ---------------- */

function updateMasthead(phase) {
  const banner = $("#festa-banner");
  const replay = $("#btn-replay");
  const text = phase === "compleanno" ? CONFIG.compleanno.bannerGiorno : phase === "vigilia" ? CONFIG.compleanno.bannerVigilia : "";
  banner.textContent = text;
  banner.hidden = !text;
  replay.hidden = phase !== "compleanno";
}

function updateCountdown(now, phase) {
  const c = CONFIG.countdown;
  if (phase === "prima") countdown.count({ label: c.prima, note: c.primaNota, remaining: T.partenza - now });
  else if (phase === "vigilia") countdown.count({ label: c.vigilia, note: c.vigiliaNota, remaining: T.mezzanotte - now, showDays: false });
  else if (phase === "compleanno") countdown.message({ label: "", text: c.giorno, note: c.giornoNota });
  else if (phase === "parigi") countdown.message({ label: "", text: c.parigi, note: c.parigiNota });
  else countdown.message({ label: "", text: c.dopo });
}

let phase = null;
let tickTimer = 0;
function tick() {
  clearTimeout(tickTimer);
  const now = clock.now();
  const p = phaseAt(now);
  if (p !== phase) {
    const initial = phase === null;
    phase = p;
    document.body.dataset.phase = p;
    // se la mezzanotte arriva mentre si scrive il codice, il pannello si chiude per lasciare spazio
    if (!initial && p === "compleanno" && codeDialog.isOpen) codeDialog.close();
    birthday.setPhase(p, { initial });
  }
  updateCountdown(now, p);
  birthday.tick(now);
  envelope.invite(p === "compleanno" && letter.state === "sealed");
  // il prossimo tick cade appena dopo l'inizio del secondo successivo
  tickTimer = setTimeout(tick, 1000 - (now % 1000) + 8);
}
clock.onJump(tick);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

/* ---------------- stanza: parallax, flash dei fuochi, scroll ---------------- */

const windowEl = $("#window");
const curtains = $$(".curtain");
const wallDecor = $(".room__decor");
const flashEl = $("#room-flash");
let flash = 0;

loop.add((dt) => {
  if (!reducedMotion()) {
    const x = pointer.x;
    const y = pointer.y;
    wallDecor.style.transform = `translate3d(${(-x * 5).toFixed(2)}px, ${(-y * 3).toFixed(2)}px, 0)`;
    windowEl.style.transform = `translate3d(calc(-50% + ${(-x * 8).toFixed(2)}px), ${(-y * 5).toFixed(2)}px, 0) rotateY(${(x * 1.2).toFixed(2)}deg) rotateX(${(-y * 0.8).toFixed(2)}deg)`;
    curtains.forEach((c) => { c.style.translate = `${(-x * 7).toFixed(2)}px ${(-y * 2).toFixed(2)}px`; });
  }
  if (flash > 0.002) {
    flash *= Math.exp(-dt * 3.2);
    flashEl.style.opacity = Math.min(0.85, flash).toFixed(3);
  } else if (flash) { flash = 0; flashEl.style.opacity = "0"; }
});

function onFlash(color, intensity) {
  flash = Math.min(1, flash + intensity * 4);
  const c = (v) => Math.round(Math.min(1, v) * 255);
  flashEl.style.setProperty("--flash", `rgb(${c(color.r)} ${c(color.g)} ${c(color.b)})`);
}

// su mobile, scorrendo verso i dettagli, la stanza si abbassa un po' di luce
const dimEl = $("#room-scroll");
let scrollQueued = false;
window.addEventListener("scroll", () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    dimEl.style.opacity = Math.min(0.55, (window.scrollY / window.innerHeight) * 0.7).toFixed(3);
  });
}, { passive: true });

// gli elementi secondari emergono quando entrano in vista
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-revealed"); io.unobserve(e.target); }
}, { threshold: 0.18 });
$$("[data-reveal]").forEach((el) => io.observe(el));

// un tocco sul cielo: durante la festa lancia un fuoco lì, altrimenti fa scintillare la torre
let lastSkyTap = 0;
$("#outside").addEventListener("click", (e) => {
  if (!scene || performance.now() - lastSkyTap < 900) return;
  lastSkyTap = performance.now();
  const r = e.currentTarget.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
  const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
  if (document.body.dataset.mode === "festa" && !reducedMotion()) scene.launchAt(nx, ny, { festive: true });
  else if (!midnight.playing) {
    scene.sparkle(1);
    setTimeout(() => { if (!midnight.playing) scene.sparkle(0); }, 2600);
  }
});

/* ---------------- scena 3D (caricata dopo, senza bloccare la pagina) ---------------- */

// ?debug espone gli oggetti principali in console (per provare fuochi e sequenze a mano)
if (new URLSearchParams(location.search).has("debug")) {
  window.__parigi = { get scene() { return scene; }, get roomFx() { return roomFx; }, birthday, midnight, clock, loop };
}

async function loadScene() {
  const view = $("#outside");
  if (!hasWebGL()) {
    const { createFallback } = await import("./scene/fallback.js");
    scene = createFallback(view);
    return;
  }
  try {
    const { createOutside } = await import("./scene/outside.js");
    scene = createOutside(view, quality, { onFlash });
    document.body.classList.add("has-webgl");
  } catch (e) {
    console.warn("Scena 3D non disponibile, uso la versione semplice.", e);
    view.innerHTML = "";
    const { createFallback } = await import("./scene/fallback.js");
    scene = createFallback(view);
    return;
  }
  if (!reducedMotion()) {
    try {
      const { createRoomFx } = await import("./scene/room-fx.js");
      roomFx = createRoomFx($("#room-fx"), quality);
      envelope.setRoomFx(roomFx);
      secrets.setRoomFx(roomFx);
    } catch (e) { console.warn(e); }
  }
}

onReducedMotionChange(() => {
  const r = reducedMotion();
  scene?.setReduced(r);
  roomFx?.setReduced(r);
});

/* ---------------- avvio ---------------- */

async function start() {
  // l'ora del server arriva in poche centinaia di ms; se tarda si parte comunque
  await Promise.race([clockReady, wait(2500)]);
  tick();
  const loading = loadScene().catch(() => {});
  await Promise.race([loading, wait(3500)]);
  // la scena è pronta: si riapplica il look della fase (festa, luci) e parte l'ingresso
  birthday.refreshLook();
  requestAnimationFrame(() => document.body.classList.remove("is-loading"));
  setTimeout(() => document.body.classList.add("is-ready"), 4200);
  sceneReady();
  // se la scena arriva dopo il timeout, appena c'è riprende il look giusto
  loading.then(() => birthday.refreshLook());
  // scintillio di benvenuto della torre, breve
  if (!reducedMotion()) {
    await wait(2800);
    if (!midnight.playing) {
      scene?.sparkle(0.8);
      setTimeout(() => { if (!midnight.playing && phase !== "compleanno") scene?.sparkle(0); }, 5000);
    }
  }
}
start();
