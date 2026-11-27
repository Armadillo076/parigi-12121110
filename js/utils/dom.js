export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
export const reducedMotion = () => reducedQuery.matches;
export const onReducedMotionChange = (fn) => reducedQuery.addEventListener?.("change", fn);

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** localStorage che non esplode in navigazione privata / storage bloccato. */
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* niente */ } },
  remove(k) { try { localStorage.removeItem(k); } catch (e) { /* niente */ } },
};

/** Riavvia un'animazione CSS legata a una classe. */
export function replayClass(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/** Intrappola il focus dentro un contenitore (per i dialog). Ritorna la funzione per rilasciarlo. */
export function trapFocus(container) {
  const selector = 'button:not([disabled]), [href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])';
  const onKey = (e) => {
    if (e.key !== "Tab") return;
    const items = $$(selector, container).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  container.addEventListener("keydown", onKey);
  return () => container.removeEventListener("keydown", onKey);
}

/** Rende inerte tutto tranne l'elemento indicato (dialog modali). */
export function setInertExcept(keep, on) {
  for (const el of document.body.children) {
    if (el === keep || el.tagName === "SCRIPT") continue;
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }
}
