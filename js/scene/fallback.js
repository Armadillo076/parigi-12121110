/*
 * Se WebGL non c'è (o Three.js non si carica) la finestra mostra comunque Parigi:
 * un cielo in CSS e una torre in SVG illuminata, che respira con una semplice animazione CSS.
 */
export function createFallback(container) {
  container.classList.add("view--fallback");
  container.innerHTML = `
    <div class="fallback-sky"></div>
    <svg class="fallback-tower" viewBox="0 0 200 340" aria-hidden="true">
      <defs>
        <linearGradient id="fb-gold" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#ff9a4a"/>
          <stop offset=".5" stop-color="#ffc77a"/>
          <stop offset="1" stop-color="#ffe6c2"/>
        </linearGradient>
        <radialGradient id="fb-glow" cx=".5" cy=".55" r=".5">
          <stop offset="0" stop-color="#ffb066" stop-opacity=".45"/>
          <stop offset="1" stop-color="#ffb066" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="190" rx="100" ry="170" fill="url(#fb-glow)"/>
      <g fill="none" stroke="url(#fb-gold)" stroke-width="1.4" stroke-linejoin="round">
        <path d="M100 8v32M96 40h8l6 80h-20zM90 120h20l14 62H76zM70 182h60l3 8H67zM67 190q-18 60-40 140h22q14-60 51-82q37 22 51 82h22q-22-80-40-140"/>
        <path d="M84 150l32 26M116 150l-32 26M80 200l40 40M120 200l-40 40M92 60l16 30M108 60l-16 30" stroke-width=".7" opacity=".7"/>
      </g>
    </svg>
    <div class="fallback-roofs"></div>`;
  return {
    fireworks: null,
    setFestive() {}, setDaylight() {}, sparkle() {}, boost() {}, launchAt() {}, setReduced() {},
  };
}
