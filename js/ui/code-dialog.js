/*
 * Il pannello "qui serve un codice!": dialog modale accessibile (focus intrappolato, Esc per
 * chiudere, il resto della pagina inerte, il focus torna alla busta alla chiusura).
 * La verifica la fa chi lo usa (onSubmit) e risponde con error/success/info.
 */
import { $, reducedMotion, replayClass, trapFocus, setInertExcept, wait } from "../utils/dom.js";
import { CONFIG } from "../config.js";

export function createCodeDialog(root, { onSubmit, onClose } = {}) {
  const form = $("form", root);
  const input = $("#code-input", root);
  const msg = $(".code-panel__msg", root);
  const panel = $(".code-panel", root);
  const submit = $("button[type=submit]", root);

  $(".code-panel__title", root).textContent = CONFIG.codice.titolo;
  $(".code-panel__sub", root).textContent = CONFIG.codice.sottotitolo;
  input.placeholder = CONFIG.codice.segnaposto;
  submit.querySelector("span").textContent = CONFIG.codice.bottone;

  let release = null;
  let returnFocus = null;
  let isOpen = false;

  function setMsg(text, kind = "") {
    msg.textContent = text;
    msg.dataset.kind = kind;
    if (text && !reducedMotion()) replayClass(msg, "is-new");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    onSubmit?.(input.value);
  });
  input.addEventListener("input", () => {
    root.classList.remove("is-error");
    if (msg.dataset.kind === "error") setMsg("");
  });
  root.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) api.close(); });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); api.close(); } });

  const api = {
    get isOpen() { return isOpen; },
    open(trigger) {
      if (isOpen) return;
      isOpen = true;
      returnFocus = trigger || document.activeElement;
      root.hidden = false;
      root.classList.remove("is-error", "is-success", "is-leaving");
      input.value = "";
      input.disabled = false;
      submit.disabled = false;
      setMsg("");
      setInertExcept(root, true);
      release = trapFocus(root);
      requestAnimationFrame(() => {
        root.classList.add("is-visible");
        // su iOS il focus immediato apre la tastiera: va bene, è proprio quello che serve
        setTimeout(() => input.focus({ preventScroll: true }), reducedMotion() ? 0 : 380);
      });
    },
    async close({ restoreFocus = true } = {}) {
      if (!isOpen) return;
      isOpen = false;
      root.classList.remove("is-visible");
      root.classList.add("is-leaving");
      release?.();
      setInertExcept(root, false);
      await wait(reducedMotion() ? 0 : 520);
      root.hidden = true;
      root.classList.remove("is-leaving");
      if (restoreFocus) returnFocus?.focus?.({ preventScroll: true });
      onClose?.();
    },
    error(text) {
      setMsg(text, "error");
      msg.insertAdjacentHTML("beforeend", ` <span class="code-panel__heart" aria-hidden="true"><svg viewBox="0 0 24 22"><path d="M12 20.5C5.5 15.6 2 12 2 7.6 2 4.5 4.4 2 7.3 2c2 0 3.7 1 4.7 2.7C13 3 14.7 2 16.7 2 19.6 2 22 4.5 22 7.6c0 4.4-3.5 8-10 12.9z" fill="currentColor"/></svg></span>`);
      root.classList.remove("is-error");
      void panel.offsetWidth;
      root.classList.add("is-error");
      input.select();
      navigator.vibrate?.([18, 40, 18]);
    },
    info(text) { setMsg(text, "info"); },
    async success() {
      root.classList.add("is-success");
      input.disabled = true;
      submit.disabled = true;
      setMsg("");
      await wait(reducedMotion() ? 0 : 900);
    },
    panelRect() { return panel.getBoundingClientRect(); },
  };
  return api;
}
