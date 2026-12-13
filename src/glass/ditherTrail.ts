/*
 * Dithered particle trail for a dragged card, on one 2D canvas laid over the list.
 * The card sheds dots from its trailing edge in proportion to its speed; the dots drift back along
 * the path and, once the card slows or is dropped, are pulled home to the edge they left and fade:
 * the card recomposes. Dots snap to a 3 px grid and pass a 4×4 Bayer threshold, so they read as
 * dithering, not blur.
 * One preallocated pool (no allocation per frame), density scaled to the device, and the loop runs only
 * while a dot is alive: an idle list costs nothing.
 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const F = 8; // floats per dot: x, y, vx, vy, life, homeX, homeY (relative to the card), seed

export function createTrail(canvas: HTMLCanvasElement, lite: boolean) {
  const max = lite ? 220 : 520;
  const pool = new Float32Array(max * F);
  let alive = 0, raf = 0, color = '255,255,255', home = { x: 0, y: 0 }, held = false;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);

  const fit = () => {
    const r = canvas.getBoundingClientRect();
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return r;
  };

  const frame = () => {
    raf = 0;
    if (!ctx) return;
    const box = fit();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    ctx.fillStyle = `rgb(${color})`;
    let n = 0;
    for (let i = 0; i < alive; i++) {
      const o = i * F;
      let life = pool[o + 4];
      if (!held) {
        // recompose: each dot is pulled back to the spot on the card it came from
        const tx = home.x + pool[o + 5], ty = home.y + pool[o + 6];
        pool[o + 2] += (tx - pool[o]) * 0.08; pool[o + 3] += (ty - pool[o + 1]) * 0.08;
        life -= 0.035;
      } else life -= 0.012;
      pool[o + 2] *= 0.86; pool[o + 3] *= 0.86;
      pool[o] += pool[o + 2]; pool[o + 1] += pool[o + 3];
      if (life <= 0) continue;
      // keep it: compact the pool in place
      if (n !== i) pool.copyWithin(n * F, o, o + F);
      pool[n * F + 4] = life;
      const gx = Math.round(pool[n * F] / 3), gy = Math.round(pool[n * F + 1] / 3);
      if (life > BAYER[(gy & 3) * 4 + (gx & 3)] * 0.9) {
        ctx.globalAlpha = Math.min(1, life * 1.4);
        ctx.fillRect(gx * 3, gy * 3, 2, 2);
      }
      n++;
    }
    alive = n;
    ctx.globalAlpha = 1;
    if (alive) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  return {
    /** card rect relative to the canvas, its velocity in px/s, and the brand color as "r,g,b" */
    emit(card: { x: number; y: number; w: number; h: number }, vx: number, vy: number, rgb: string) {
      held = true; color = rgb; home = { x: card.x, y: card.y };
      const speed = Math.hypot(vx, vy);
      if (speed < 60) { held = false; kick(); return; }
      const dx = vx / speed, dy = vy / speed;
      const count = Math.min(lite ? 10 : 22, Math.round(speed / 70));
      for (let k = 0; k < count && alive < max; k++) {
        // a point on the trailing side: behind the card along the motion, spread across the edge
        const along = Math.random() - 0.5;
        const ex = card.w / 2 - Math.abs(dx) * card.w / 2 * Math.random() * 0.3;
        const ey = card.h / 2 - Math.abs(dy) * card.h / 2 * Math.random() * 0.3;
        const hx = -dx * ex + dy * along * card.w, hy = -dy * ey - dx * along * card.h;
        const o = alive++ * F;
        pool[o] = card.x + hx; pool[o + 1] = card.y + hy;
        pool[o + 2] = -vx * 0.004 * (0.4 + Math.random()); pool[o + 3] = -vy * 0.004 * (0.4 + Math.random());
        pool[o + 4] = 0.6 + Math.random() * 0.4; pool[o + 5] = hx; pool[o + 6] = hy; pool[o + 7] = Math.random();
      }
      kick();
    },
    /** dropped or stopped: everything flows back into the card */
    settle(card: { x: number; y: number }) { held = false; home = card; kick(); },
    dispose() { cancelAnimationFrame(raf); alive = 0; },
  };
}
