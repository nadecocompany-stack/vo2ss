/* The moving VO-2SS mark: a ring of points that breathes and folds, with one point that is now.
   Use: <canvas data-vo-mark></canvas> and this script. It takes --vo-ink and --vo-signal from tokens.css.
   It stands still for people who ask for less movement, and pauses when it is out of view.
   Pause or play it yourself with canvas.voMark.pause() and canvas.voMark.play(). */
(function (root) {
  const TAU = Math.PI * 2, LOOP = 16; // seconds until the movement starts again, without a jump
  const noise = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // Calls put(x, y, light) for each point at time t (0 to 1). The ring has radius 1.
  function ring(t, along, across, put) {
    const T = t * TAU, sheets = 3;
    for (let s = 0; s < sheets; s++) for (let i = 0; i < along; i++) {
      const u0 = (i + noise(i + s * 977) * .7) / along * TAU, S = s * 2.1;
      const twist = 1.5 * Math.sin(2 * u0 + T + S) + 1.1 * Math.sin(3 * u0 - 2 * T + 1.7 * S) + .55 * Math.sin(7 * u0 + 3 * T + S);
      const wave = .05 * Math.sin(4 * u0 - T + S) + .035 * Math.sin(9 * u0 + 2 * T - S) + .03 * Math.sin(T);
      const near = .5 + .5 * Math.cos(u0 - 1.35 - T - .5 * Math.sin(T)), full = near * near * (3 - 2 * near);
      const width = .165 + .085 * Math.sin(3 * u0 + T + 2 * S);
      for (let j = 0; j < across; j++) {
        const k = i * across + j + s * 50021, v = (j + .5) / across * 2 - 1, a = noise(k), b = noise(k + 7919);
        if (a > .16 + .84 * full) continue;
        const loose = (1 - full) * .1, far = b > .985 ? (a - .5) * .9 : 0;
        const r = 1 + wave + width * (v * Math.cos(twist + v * .9) + .45 * Math.sin(twist * 1.3 + v * 2)) + (b - .5) * loose + far;
        const u = u0 + .1 * Math.sin(5 * u0 + v * 2.4 + 2 * T + S) + .05 * Math.sin(8 * u0 - v * 3 - T) + (a - .5) * loose;
        put(Math.cos(u) * r, Math.sin(u) * r, .22 + .78 * full);
      }
    }
  }
  // The point that is now goes round the ring once in every loop.
  function now(t) { const a = t * TAU - .75; return [Math.cos(a), Math.sin(a)]; }

  function start(canvas) {
    const g = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let time = .06 * LOOP, last = 0, playing = !still, seen = true, frame = 0;
    const rgb = name => { const h = getComputedStyle(canvas).getPropertyValue(name).trim(); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
    function draw() {
      const size = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!size) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;
      const R = size * .345, c = size / 2, sum = new Float32Array(size * size), im = g.createImageData(size, size), ink = rgb('--vo-ink'), t = time / LOOP % 1;
      const gain = Math.max(.36, Math.min(.85, size / 1000)), many = Math.max(.45, Math.min(1, size / 700));
      ring(t, Math.round(600 * many), 20, (x, y, light) => {
        const X = c + x * R, Y = c + y * R, i = X | 0, j = Y | 0; if (i < 0 || j < 0 || i >= size - 1 || j >= size - 1) return;
        const p = X - i, q = Y - j, l = light * gain, o = j * size + i;
        sum[o] += l * (1 - p) * (1 - q); sum[o + 1] += l * p * (1 - q); sum[o + size] += l * (1 - p) * q; sum[o + size + 1] += l * p * q;
      });
      for (let i = 0, d = im.data; i < sum.length; i++) if (sum[i]) { const z = i * 4; d[z] = ink[0]; d[z + 1] = ink[1]; d[z + 2] = ink[2]; d[z + 3] = 255 * (1 - Math.exp(-sum[i] * 1.9)); }
      g.putImageData(im, 0, 0);
      const [x, y] = now(t), w = Math.max(3, size * .017), s = rgb('--vo-signal');
      g.fillStyle = `rgb(${s})`; g.fillRect(c + x * R - w / 2, c + y * R - w / 2, w, w);
    }
    function step(ms) { frame = 0; if (!playing || !seen) { last = 0; return; } if (last) time += Math.min(.1, (ms - last) / 1000); last = ms; draw(); frame = requestAnimationFrame(step); }
    const go = () => { if (!frame && playing && seen) { last = 0; frame = requestAnimationFrame(step); } };
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; go(); }).observe(canvas);
    new ResizeObserver(draw).observe(canvas);
    canvas.voMark = { play() { playing = true; go(); }, pause() { playing = false; }, draw, get playing() { return playing; }, at(t) { time = t * LOOP; draw(); } };
    draw(); go();
  }
  root.VOMark = { ring, now, start };
  if (root.document) { const all = () => document.querySelectorAll('canvas[data-vo-mark]').forEach(c => c.voMark || start(c)); all(); addEventListener('DOMContentLoaded', all); }
})(typeof globalThis !== 'undefined' ? globalThis : window);
