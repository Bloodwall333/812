import { REGULAR_ICONS } from './dockRegular.js';
  /* Ícones: Phosphor Icons (peso "fill"), licença MIT, https://phosphoricons.com */
  const ICONS = {"code":"<path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM92.8,145.6a8,8,0,1,1-9.6,12.8l-32-24a8,8,0,0,1,0-12.8l32-24a8,8,0,0,1,9.6,12.8L69.33,128Zm58.89-71.4-32,112a8,8,0,1,1-15.38-4.4l32-112a8,8,0,0,1,15.38,4.4Zm53.11,60.2-32,24a8,8,0,0,1-9.6-12.8L186.67,128,163.2,110.4a8,8,0,1,1,9.6-12.8l32,24a8,8,0,0,1,0,12.8Z\"></path>","film-slate":"<path d=\"M216,104H102.09L210,75.51a8,8,0,0,0,5.68-9.84l-8.16-30a15.93,15.93,0,0,0-19.42-11.13L35.81,64.74a15.75,15.75,0,0,0-9.7,7.4,15.51,15.51,0,0,0-1.55,12L32,111.56c0,.14,0,.29,0,.44v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V112A8,8,0,0,0,216,104ZM192.16,40l6,22.07L164.57,71,136.44,54.72ZM77.55,70.27l28.12,16.24-59.6,15.73-6-22.08Z\"></path>","wrench": "<path d=\"M232,96a72,72,0,0,1-100.94,66L79,222.22c-.12.14-.26.29-.39.42a32,32,0,0,1-45.26-45.26c.14-.13.28-.27.43-.39L94,124.94a72.07,72.07,0,0,1,83.54-98.78,8,8,0,0,1,3.93,13.19L144,80l5.66,26.35L176,112l40.65-37.52a8,8,0,0,1,13.19,3.93A72.6,72.6,0,0,1,232,96Z\"/>", "globe-hemisphere-west": "<path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm88,104a87.62,87.62,0,0,1-6.4,32.94l-44.7-27.49a15.92,15.92,0,0,0-6.24-2.23l-22.82-3.08a16.11,16.11,0,0,0-16,7.86h-8.72l-3.8-7.86a15.91,15.91,0,0,0-11-8.67l-8-1.73L96.14,104h16.71a16.06,16.06,0,0,0,7.73-2l12.25-6.76a16.62,16.62,0,0,0,3-2.14l26.91-24.34A15.93,15.93,0,0,0,166,49.1l-.36-.65A88.11,88.11,0,0,1,216,128ZM40,128a87.53,87.53,0,0,1,8.54-37.8l11.34,30.27a16,16,0,0,0,11.62,10l21.43,4.61L96.74,143a16.09,16.09,0,0,0,14.4,9h1.48l-7.23,16.23a16,16,0,0,0,2.86,17.37l.14.14L128,205.94l-1.94,10A88.11,88.11,0,0,1,40,128Z\"/>", "folder": "<path d=\"M216,72H131.31L104,44.69A15.88,15.88,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.41,15.41,0,0,0,39.39,216h177.5A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72ZM40,56H92.69l16,16H40Z\"/>", "pen-nib": "<path d=\"M243.31,81.36,174.63,12.68a16,16,0,0,0-22.63,0L123.56,41.12l-58,21.76A16,16,0,0,0,55.36,75.23L34.59,199.83a4,4,0,0,0,6.77,3.49l57-57a23.85,23.85,0,0,1-2.29-12.08,24,24,0,1,1,13.6,23.4l-57,57a4,4,0,0,0,3.49,6.77l124.61-20.77a16,16,0,0,0,12.35-10.16l21.77-58.07L243.31,104a16,16,0,0,0,0-22.63ZM208,116.68,139.32,48l24-24L232,92.68Z\"/>", "house": "<path d=\"M224,120v96a8,8,0,0,1-8,8H160a8,8,0,0,1-8-8V164a4,4,0,0,0-4-4H108a4,4,0,0,0-4,4v52a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V120a16,16,0,0,1,4.69-11.31l80-80a16,16,0,0,1,22.62,0l80,80A16,16,0,0,1,224,120Z\"/>", "squares-four": "<path d=\"M120,56v48a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V56A16,16,0,0,1,56,40h48A16,16,0,0,1,120,56Zm80-16H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm-96,96H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm96,0H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Z\"/>", "film-slate": "<path d=\"M216,104H102.09L210,75.51a8,8,0,0,0,5.68-9.84l-8.16-30a15.93,15.93,0,0,0-19.42-11.13L35.81,64.74a15.75,15.75,0,0,0-9.7,7.4,15.51,15.51,0,0,0-1.55,12L32,111.56c0,.14,0,.29,0,.44v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V112A8,8,0,0,0,216,104ZM192.16,40l6,22.07L164.57,71,136.44,54.72ZM77.55,70.27l28.12,16.24-59.6,15.73-6-22.08Z\"/>", "chat-circle": "<path d=\"M232,128A104,104,0,0,1,79.12,219.82L45.07,231.17a16,16,0,0,1-20.24-20.24l11.35-34.05A104,104,0,1,1,232,128Z\"/>", "users": "<path d=\"M164.47,195.63a8,8,0,0,1-6.7,12.37H10.23a8,8,0,0,1-6.7-12.37,95.83,95.83,0,0,1,47.22-37.71,60,60,0,1,1,66.5,0A95.83,95.83,0,0,1,164.47,195.63Zm87.91-.15a95.87,95.87,0,0,0-47.13-37.56A60,60,0,0,0,144.7,54.59a4,4,0,0,0-1.33,6A75.83,75.83,0,0,1,147,150.53a4,4,0,0,0,1.07,5.53,112.32,112.32,0,0,1,29.85,30.83,23.92,23.92,0,0,1,3.65,16.47,4,4,0,0,0,3.95,4.64h60.3a8,8,0,0,0,7.73-5.93A8.22,8.22,0,0,0,252.38,195.48Z\"/>", "user": "<path d=\"M230.93,220a8,8,0,0,1-6.93,4H32a8,8,0,0,1-6.92-12c15.23-26.33,38.7-45.21,66.09-54.16a72,72,0,1,1,73.66,0c27.39,8.95,50.86,27.83,66.09,54.16A8,8,0,0,1,230.93,220Z\"/>", "stack": "<path d=\"M220,169.09l-92,53.65L36,169.09A8,8,0,0,0,28,182.91l96,56a8,8,0,0,0,8.06,0l96-56A8,8,0,1,0,220,169.09Z\"/><path d=\"M220,121.09l-92,53.65L36,121.09A8,8,0,0,0,28,134.91l96,56a8,8,0,0,0,8.06,0l96-56A8,8,0,1,0,220,121.09Z\"/><path d=\"M28,86.91l96,56a8,8,0,0,0,8.06,0l96-56a8,8,0,0,0,0-13.82l-96-56a8,8,0,0,0-8.06,0l-96,56a8,8,0,0,0,0,13.82Z\"/>", "barbell": "<path d=\"M200,64V192a16,16,0,0,1-16,16H168a16,16,0,0,1-16-16V136H104v56a16,16,0,0,1-16,16H72a16,16,0,0,1-16-16V64A16,16,0,0,1,72,48H88a16,16,0,0,1,16,16v56h48V64a16,16,0,0,1,16-16h16A16,16,0,0,1,200,64ZM36,72H32A16,16,0,0,0,16,88v32H8.27A8.18,8.18,0,0,0,0,127.47,8,8,0,0,0,8,136h8v32a16,16,0,0,0,16,16h4a4,4,0,0,0,4-4V76A4,4,0,0,0,36,72Zm220,55.47a8.18,8.18,0,0,0-8.25-7.47H240V88a16,16,0,0,0-16-16h-4a4,4,0,0,0-4,4V180a4,4,0,0,0,4,4h4a16,16,0,0,0,16-16V136h8A8,8,0,0,0,256,127.47Z\"/>", "book-open": "<path d=\"M240,56V200a8,8,0,0,1-8,8H160a24,24,0,0,0-24,23.94,7.9,7.9,0,0,1-5.12,7.55A8,8,0,0,1,120,232a24,24,0,0,0-24-24H24a8,8,0,0,1-8-8V56a8,8,0,0,1,8-8H88a32,32,0,0,1,32,32v87.73a8.17,8.17,0,0,0,7.47,8.25,8,8,0,0,0,8.53-8V80a32,32,0,0,1,32-32h64A8,8,0,0,1,240,56Z\"/>", "notebook": "<path d=\"M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM80,208H48V48H80Zm96-56H112a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Zm0-32H112a8,8,0,0,1,0-16h64a8,8,0,0,1,0,16Z\"/>", "music-note": "<path d=\"M210.3,56.34l-80-24A8,8,0,0,0,120,40V148.26A48,48,0,1,0,136,184V98.75l69.7,20.91A8,8,0,0,0,216,112V64A8,8,0,0,0,210.3,56.34Z\"/>", "chats-circle": "<path d=\"M232.07,186.76a80,80,0,0,0-62.5-114.17A80,80,0,1,0,23.93,138.76l-7.27,24.71a16,16,0,0,0,19.87,19.87l24.71-7.27a80.39,80.39,0,0,0,25.18,7.35,80,80,0,0,0,108.34,40.65l24.71,7.27a16,16,0,0,0,19.87-19.86Zm-16.25,1.47L224,216l-27.76-8.17a8,8,0,0,0-6,.63,64.05,64.05,0,0,1-85.87-24.88A79.93,79.93,0,0,0,174.7,89.71a64,64,0,0,1,41.75,92.48A8,8,0,0,0,215.82,188.23Z\"/>"};

  export const DOCKS = [
    [["Kit","wrench"],["OSINT","globe-hemisphere-west"],["Arquivos","folder"],["Estúdio","pen-nib"],["Home","house"]],
    [["Dashboard","squares-four"],["Chat","chat-circle"],["Profile","user"],["Void","stack"]],
    [["Today","house"],["Training","barbell"],["Guia","book-open"],["Notes","notebook"],["Música","music-note"],["Social","chats-circle"]],
  ];

  /* ======================= MOTOR (compartilhado) ======================= */
  const P = {
    restPadY: 7, restPadX: 2,     // folga da lente em repouso
    pressW: 1.42, pressH: 1.3,    // tamanho da lente pressionada
    refract: 46, chroma: .06,      // refração e separação de cor
    magnify: 1.22,                 // zoom no modo compatível
    tapSlop: 6, projectMs: 150,
    stretchK: .00016, maxStretch: .32, rubber: .55, dockPress: 1.018,
  };
  const SPR = { follow: [1100, 58], snap: [480, 30], size: [520, 26], fade: [380, 36], dock: [420, 26] };

  const ua = navigator.userAgent;
  export const REFRACT = /Chrome\/\d+/.test(ua) && !/iPhone|iPad|iPod/.test(ua) && CSS.supports("backdrop-filter", "blur(1px)");
  document.documentElement.classList.add(REFRACT ? "rf" : "fb");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";

  const defs = document.createElementNS(NS, "svg");
  defs.setAttribute("class", "pf-defs"); defs.setAttribute("aria-hidden", "true");
  defs.innerHTML = "<defs></defs>";
  document.body.prepend(defs);

  function makeMap(W, H, { bezel, edge, zoomX, zoomY }) {
    W = Math.max(8, Math.round(W)); H = Math.max(8, Math.round(H));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
    const R = H / 2, cx = W / 2, cy = H / 2, straight = Math.max(0, W / 2 - R);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + .5 - cx, py = y + .5 - cy;
      const qx = Math.max(Math.abs(px) - straight, 0), qy = Math.abs(py);
      const len = Math.hypot(qx, qy), t = R - len;
      let vx = 0, vy = 0;
      if (t > 0) {
        const nx = len ? Math.sign(px) * qx / len : 0, ny = len ? Math.sign(py) * qy / len : 0;
        const e = t < bezel ? 1 - t / bezel : 0, r = e * e * (3 - 2 * e);
        vx = nx * r * edge - (px / (W / 2)) * zoomX;
        vy = ny * r * edge - (py / (H / 2)) * zoomY;
      }
      const k = (y * W + x) * 4;
      d[k] = 128 + Math.max(-1, Math.min(1, vx)) * 127;
      d[k + 1] = 128 + Math.max(-1, Math.min(1, vy)) * 127;
      d[k + 2] = 128; d[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }
  const LENS_MAP = REFRACT ? makeMap(240, 150, { bezel: 150 * .34, edge: .95, zoomX: .5, zoomY: .42 }) : "";
  const setHref = (el, url) => { el.setAttribute("href", url); el.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url); };
  const sizeFilter = (f, img, w, h) => { for (const el of [f, img]) { el.setAttribute("width", w); el.setAttribute("height", h); } };

  class Spring {
    constructor(v, [k, c]) { this.v = this.t = v; this.vel = 0; this.k = k; this.c = c; }
    set(t, cfg) { this.t = t; if (cfg) [this.k, this.c] = cfg; }
    jump(v) { this.v = this.t = v; this.vel = 0; }
    step(dt) {
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) { this.vel += (-this.k * (this.v - this.t) - this.c * this.vel) * h; this.v += this.vel * h; }
    }
    get rest() { return Math.abs(this.v - this.t) < .02 && Math.abs(this.vel) < .05; }
  }

  let uid = 0;
  const icon = name => `<svg viewBox="0 0 256 256" aria-hidden="true">${REGULAR_ICONS[name] || ICONS[name] || ""}</svg>`;

  /**
   * Cria uma barra de vidro líquido.
   * tabs: [{label, icon}], opts: { onChange(tab, index), label }
   */
  export function createDock(host, tabs, opts = {}) {
    const id = ++uid;
    const dock = document.createElement("nav");
    dock.className = "pf-dock"; dock.style.setProperty("--n", tabs.length);
    dock.setAttribute("aria-label", opts.label || "Navegação");
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const itemsHTML = (tag, extra) => tabs.map((t, i) =>
      `<${tag} class="pf-item" ${extra(i)}>${icon(t.icon)}</${tag}>`).join("");
    dock.innerHTML = `
      <div class="pf-bg"></div>
      <div class="pf-row" role="tablist">${itemsHTML("button", i => `role="tab" data-i="${i}" aria-label="${esc(tabs[i].label)}" title="${esc(tabs[i].label)}" aria-selected="false" tabindex="-1"`)}</div>
      <div class="pf-lens" aria-hidden="true">
        <div class="pf-tint"></div>
        <div class="pf-mag"><div class="pf-row">${itemsHTML("div", () => "")}</div></div>
        <div class="pf-rim"></div><div class="pf-shine"></div>
      </div>`;
    host.appendChild(dock);
    const q = s => dock.querySelector(s);
    const bg = q(".pf-bg"), row = q(".pf-row"), lens = q(".pf-lens"), tint = q(".pf-tint"),
          mag = q(".pf-mag"), rim = q(".pf-rim"), shine = q(".pf-shine");
    const items = [...row.children], magItems = [...mag.firstElementChild.children];

    // filtros próprios desta barra
    let fLens, lensImg, dR, dG, dB, fDock, dockImg, dockDisplacement;
    const transparencyQuery = matchMedia('(prefers-reduced-transparency: reduce)');
    let reducedTransparency = transparencyQuery.matches;
    if (REFRACT) {
      const g = document.createElementNS(NS, "g");
      g.innerHTML = `
        <filter id="lgL${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="100" height="100">
          <feImage x="0" y="0" width="100" height="100" preserveAspectRatio="none" result="map"/>
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="d1"/>
          <feColorMatrix in="d1" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="d2"/>
          <feColorMatrix in="d2" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" result="d3"/>
          <feColorMatrix in="d3" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
          <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>
        </filter>
        <filter id="lgD${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="100" height="100">
          <feImage x="0" y="0" width="100" height="100" preserveAspectRatio="none" result="map"/>
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G"/>
        </filter>`;
      defs.firstElementChild.appendChild(g);
      fLens = g.querySelector(`#lgL${id}`); lensImg = fLens.querySelector("feImage");
      [dR, dG, dB] = fLens.querySelectorAll("feDisplacementMap");
      fDock = g.querySelector(`#lgD${id}`); dockImg = fDock.querySelector("feImage");
      dockDisplacement = fDock.querySelector("feDisplacementMap");
      setHref(lensImg, LENS_MAP);
      const lensBF = `url(#lgL${id}) saturate(1.35) brightness(1.06)`;
      const bgBF = `blur(var(--ds-blur,16px)) saturate(1.9) brightness(1.04) url(#lgD${id})`;
      lens.style.webkitBackdropFilter = lens.style.backdropFilter = lensBF;
      bg.style.webkitBackdropFilter = bg.style.backdropFilter = bgBF;
    }

    const L = { w: 0, h: 0, slots: [] };
    let mapKey = "";
    function measure() {
      const r = dock.getBoundingClientRect();
      L.w = dock.offsetWidth; L.h = dock.offsetHeight;
      const sc = r.width / L.w || 1;
      L.slots = items.map(el => { const b = el.getBoundingClientRect(); return { cx: (b.left - r.left) / sc + b.width / sc / 2, w: b.width / sc }; });
      mag.style.width = L.w + "px"; mag.style.height = L.h + "px";
      const key = L.w + "x" + L.h;
      if (REFRACT && key !== mapKey && L.w > 0) {
        mapKey = key;
        setHref(dockImg, makeMap(L.w, L.h, { bezel: L.h * .36, edge: 1, zoomX: 0, zoomY: 0 }));
        sizeFilter(fDock, dockImg, L.w, L.h);
      }
    }

    let active = 0;
    const S = { x: new Spring(0, SPR.snap), w: new Spring(0, SPR.size), h: new Spring(0, SPR.size), on: new Spring(0, SPR.fade), dk: new Spring(1, SPR.dock) };
    const restW = () => L.slots[active].w + P.restPadX * 2;
    const restH = () => L.h - P.restPadY * 2;
    const minX = () => L.slots[0].cx, maxX = () => L.slots[L.slots.length - 1].cx;
    const rubberBand = x => {
      const lo = minX(), hi = maxX(), dim = L.w * .22, f = d => (1 - 1 / (d * P.rubber / dim + 1)) * dim;
      return x < lo ? lo - f(lo - x) : x > hi ? hi + f(x - hi) : x;
    };
    const nearest = x => L.slots.reduce((b, s, i) => Math.abs(s.cx - x) < Math.abs(L.slots[b].cx - x) ? i : b, 0);

    let raf = 0, last = 0, dragging = false;
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    function frame(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      for (const k in S) reduceMotion ? S[k].jump(S[k].t) : S[k].step(dt);
      render();
      raf = (dragging || Object.values(S).some(s => !s.rest)) ? requestAnimationFrame(frame) : 0;
    }
    function render() {
      const on = Math.max(0, Math.min(1, S.on.v));
      const sx = 1 + Math.min(P.maxStretch, Math.abs(S.x.vel) * P.stretchK), sy = 1 / Math.sqrt(sx);
      const w = Math.max(12, S.w.v), h = Math.max(12, S.h.v), left = S.x.v - w / 2;
      lens.style.width = w + "px"; lens.style.height = h + "px";
      lens.style.transform = `translate3d(${left}px,${-h / 2}px,0) scale(${sx},${sy})`;
      lens.style.boxShadow = `0 ${8 * on}px ${22 * on}px rgba(0,0,0,${.28 * on})`;
      tint.style.opacity = 1 - on; rim.style.opacity = on; shine.style.opacity = on * .7;
      shine.style.transform = `translateX(${(S.x.v / L.w - .5) * -50}%)`;
      if (REFRACT) {
        sizeFilter(fLens, lensImg, w, h);
        const data=document.documentElement.dataset;
        const strength=Number(data.glassStrength ?? P.refract),chroma=Number(data.glassChroma ?? P.chroma);
        const enabled=!(data.glassLevel==='solid'||data.glassLevel==='blur'||data.tier==='lite'||data.blur==='off'||reducedTransparency);
        const s = (enabled?strength:0) * (reduceMotion?0:on);
        dockDisplacement.setAttribute('scale',enabled?String(strength*26/46):'0');
        dR.setAttribute("scale", s * (1 + chroma)); dG.setAttribute("scale", s); dB.setAttribute("scale", s * (1 - chroma));
      } else {
        const mode=document.documentElement.dataset;const zoom=mode.glassLevel==='solid'||mode.glassLevel==='blur'||mode.tier==='lite'||reducedTransparency||reduceMotion?1:Number(mode.glassZoom ?? P.magnify);
        const z = 1 + (zoom - 1) * on;
        mag.style.opacity = on; mag.style.transformOrigin = `${S.x.v}px 50%`;
        mag.style.transform = `translate3d(${-left}px,${(h - L.h) / 2}px,0) scale(${z / sx},${z / sy})`;
        const a = 1 - on, l = left, r = left + w;
        row.style.webkitMaskImage = row.style.maskImage = on > .01
          ? `linear-gradient(90deg,#000 ${l}px,rgba(0,0,0,${a}) ${l + 10}px,rgba(0,0,0,${a}) ${r - 10}px,#000 ${r}px)` : "";
      }
      dock.style.transform = `scale(${S.dk.v})`;
    }

    function select(i, { animate = true, focus = false, silent = false } = {}) {
      i = Math.max(0, Math.min(tabs.length - 1, i));
      const changed = i !== active; active = i;
      items.forEach((el, k) => { el.setAttribute("aria-selected", k === i); el.tabIndex = k === i ? 0 : -1; magItems[k].setAttribute("aria-selected", k === i); const name=tabs[k].icon;const glyph=(k===i?ICONS[name]:REGULAR_ICONS[name])||ICONS[name]||"";el.firstElementChild.innerHTML=glyph;magItems[k].firstElementChild.innerHTML=glyph; });
      if (focus) items[i].focus({ preventScroll: true });
      if (animate) { S.x.set(L.slots[i].cx, SPR.snap); S.w.set(restW()); S.h.set(restH()); kick(); }
      else { S.x.jump(L.slots[i].cx); S.w.jump(restW()); S.h.jump(restH()); render(); }
      if ((changed || tabs[i].action) && !silent) { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} opts.onChange && opts.onChange(tabs[i], i); }
    }

    let pid = null, startX = 0, startIndex = 0, moved = false, samples = [];
    const localX = e => { const r = dock.getBoundingClientRect(); return (e.clientX - r.left) * (L.w / r.width); };
    const velocity = () => {
      const now = performance.now(); samples = samples.filter(s => now - s.t < 90);
      if (samples.length < 2) return 0;
      const a = samples[0], b = samples[samples.length - 1];
      return b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
    };
    dock.addEventListener("pointerdown", e => {
      if (dragging || (e.pointerType === "mouse" && e.button !== 0)) return;
      measure();
      dragging = true; pid = e.pointerId; moved = false; startIndex = active;
      try { dock.setPointerCapture(pid); } catch (err) {}
      startX = localX(e); samples = [{ x: startX, t: performance.now() }];
      const target = nearest(startX);
      S.on.set(1); S.dk.set(P.dockPress);
      S.w.set(L.slots[target].w * P.pressW); S.h.set(L.h * P.pressH);
      S.x.set(Math.abs(startX - S.x.v) < restW() / 2 ? S.x.v : L.slots[target].cx, SPR.snap);
      kick(); e.preventDefault();
    });
    dock.addEventListener("pointermove", e => {
      if (!dragging || e.pointerId !== pid) return;
      const x = localX(e); samples.push({ x, t: performance.now() });
      if (!moved && Math.abs(x - startX) > P.tapSlop) moved = true;
      if (moved) { S.x.set(rubberBand(x), SPR.follow); kick(); }
    });
    function endDrag(e, cancel) {
      if (!dragging || (e && e.pointerId !== pid)) return;
      dragging = false;
      try { dock.releasePointerCapture(pid); } catch (err) {}
      pid = null; S.on.set(0); S.dk.set(1);
      if (cancel) { select(startIndex, { silent: true }); return; }
      const x = e ? localX(e) : S.x.v, v = velocity();
      const target = moved ? nearest(Math.max(minX(), Math.min(maxX(), x + v * P.projectMs))) : nearest(x);
      if (moved) S.x.vel = v * 1000 * .5;
      select(target);
    }
    dock.addEventListener("pointerup", e => endDrag(e, false));
    dock.addEventListener("pointercancel", e => endDrag(e, true));
    dock.addEventListener("lostpointercapture", e => { if (dragging) endDrag(e, false); });
    dock.addEventListener("contextmenu", e => e.preventDefault());
    row.addEventListener("keydown", e => {
      const m = { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: tabs.length - 1 };
      if (e.key in m) { select(m[e.key], { focus: true }); e.preventDefault(); }
    });
    row.addEventListener("click", e => {
      if (e.detail !== 0) return;
      const b = e.target.closest(".pf-item"); if (b) select(+b.dataset.i, { focus: true });
    });
    const resizeWatch = new ResizeObserver(() => { measure(); select(active, { animate: false, silent: true }); });
    resizeWatch.observe(dock);
    const hide=()=>{if(document.hidden && dragging)endDrag(null,true)}; document.addEventListener("visibilitychange",hide);
    const refresh=()=>{if(dock.isConnected)render();};window.addEventListener('glasschange',refresh);
    const transparencyChanged = e => { reducedTransparency = e.matches; refresh(); };
    transparencyQuery.addEventListener('change',transparencyChanged);

    measure(); select(0, { animate: false, silent: true });
    return { el: dock, destroy(){resizeWatch.disconnect();transparencyQuery.removeEventListener('change',transparencyChanged);window.removeEventListener('glasschange',refresh);document.removeEventListener("visibilitychange",hide);cancelAnimationFrame(raf);fLens?.parentNode?.remove();dock.remove()}, refresh, select: i => select(i,{silent:true}), get active() { return active; } };
  }
