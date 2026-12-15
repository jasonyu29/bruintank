const ACCENT = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();

function on(target, event, handler) {
  target.addEventListener(event, handler);
}

function loop(frame) {
  const step = (t) => {
    frame(t);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* Match the canvas bitmap to its CSS size and the screen's pixel density. */
function sizeCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth,
    h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

/* Off-screen canvases skip drawing. */
function visible(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > -50 && r.top < window.innerHeight + 50;
}

/* Before/after comparison: drag to move the split, flick to send it to an edge. */
function initCompare() {
  const el = document.getElementById('compare');
  let pct = 50,
    drag = false,
    lastX = 0,
    lastT = 0,
    vel = 0,
    anim = false;
  const setPct = (v) => {
    pct = v;
    el.style.setProperty('--split', pct.toFixed(2) + '%');
  };
  const setFrom = (x) => {
    const r = el.getBoundingClientRect();
    setPct(Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)));
  };
  on(el, 'pointerdown', (e) => {
    drag = true;
    anim = false;
    lastX = e.clientX;
    lastT = performance.now();
    vel = 0;
    setFrom(e.clientX);
  });
  on(window, 'pointermove', (e) => {
    if (!drag) return;
    const t = performance.now();
    vel = (e.clientX - lastX) / Math.max(1, t - lastT);
    lastX = e.clientX;
    lastT = t;
    setFrom(e.clientX);
  });
  on(window, 'pointercancel', () => {
    drag = false;
  });
  on(window, 'pointerup', () => {
    if (!drag) return;
    drag = false;
    if (Math.abs(vel) <= 1.1) return;
    const target = vel > 0 ? 100 : 0;
    anim = true;
    const step = () => {
      if (!anim) return;
      const next = pct + (target - pct) * 0.18;
      const done = Math.abs(target - next) < 0.2;
      setPct(done ? target : next);
      if (!done) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* Dot-matrix word that glows under the pointer. Click to change the word. */
function initHeat() {
  const c = document.getElementById('heat-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  const words = ['PITCH', 'TANK', 'BUILD', 'ΣΗΠ'];
  let wi = 0;
  let dots = [],
    built = '',
    sp = 11;
  const m = { x: -1e4, y: -1e4, on: false };
  const build = (w, h) => {
    sp = w < 700 ? 8 : 11;
    const o = document.createElement('canvas');
    o.width = w;
    o.height = h;
    const g = o.getContext('2d');
    let fs = h * 0.62;
    g.font = '700 ' + fs + 'px Syncopate, sans-serif';
    const tw = g.measureText(words[wi]).width;
    if (tw > w * 0.9) {
      fs *= (w * 0.9) / tw;
      g.font = '700 ' + fs + 'px Syncopate, sans-serif';
    }
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(words[wi], w / 2, h * 0.47);
    const data = g.getImageData(0, 0, w, h).data;
    const old = dots;
    dots = [];
    for (let y = sp / 2; y < h; y += sp)
      for (let x = sp / 2; x < w; x += sp) {
        const a = data[((y | 0) * w + (x | 0)) * 4 + 3];
        dots.push({ x, y, inn: a > 120 ? 1 : 0, heat: 0 });
      }
    if (old.length === dots.length)
      for (let i = 0; i < dots.length; i++) dots[i].heat = old[i].heat;
  };
  on(c, 'pointermove', (e) => {
    const r = c.getBoundingClientRect();
    m.x = e.clientX - r.left;
    m.y = e.clientY - r.top;
    m.on = true;
  });
  on(c, 'pointerleave', () => {
    m.on = false;
  });
  on(c, 'click', () => {
    wi = (wi + 1) % words.length;
    built = '';
    dots.forEach((d) => {
      d.heat = Math.min(1, d.heat + 0.5);
    });
  });
  const lerp = (a, b, k) => a + (b - a) * k;
  const hex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  loop(() => {
    if (!visible(c)) return;
    const { w, h, dpr } = sizeCanvas(c, 1);
    const key = w + 'x' + h + ':' + wi;
    if (key !== built) {
      build(w, h);
      built = key;
    }
    const A = hex(ACCENT);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const R = Math.min(w, h) * 0.28;
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      let tgt = 0;
      if (m.on) {
        const dx = d.x - m.x,
          dy = d.y - m.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        tgt = Math.max(0, 1 - dist / R);
        tgt = tgt * tgt * (3 - 2 * tgt);
      }
      d.heat += (tgt - d.heat) * (tgt > d.heat ? 0.22 : 0.025);
      const k = d.heat;
      if (!d.inn && k < 0.02) {
        ctx.fillStyle = '#1e1e22';
        ctx.fillRect(d.x - 0.8, d.y - 0.8, 1.6, 1.6);
        continue;
      }
      let col;
      if (k < 0.5) {
        const t = k / 0.5;
        col = [
          lerp(d.inn ? 92 : 30, A[0], t),
          lerp(d.inn ? 92 : 30, A[1], t),
          lerp(d.inn ? 98 : 34, A[2], t),
        ];
      } else {
        const t = (k - 0.5) / 0.5;
        col = [lerp(A[0], 255, t), lerp(A[1], 246, t), lerp(A[2], 224, t)];
      }
      const r = (d.inn ? 2.1 : 0.9) + k * sp * (d.inn ? 0.62 : 0.28);
      ctx.globalCompositeOperation = k > 0.15 ? 'lighter' : 'source-over';
      ctx.fillStyle = 'rgb(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ')';
      ctx.beginPath();
      ctx.arc(d.x, d.y, r, 0, 6.2832);
      ctx.fill();
    }
  });
}

/* Headline whose words drop, collide and can be thrown. */
function initFall() {
  const c = document.getElementById('fall-canvas');
  if (!c) return;
  const toggle = document.getElementById('fall-toggle');
  let hasFallen = false;
  const ctx = c.getContext('2d');
  const text = "MOST IDEAS DON'T SURVIVE THE TANK.".split(' ');
  let B = [],
    W = 0,
    Hh = 0,
    fsz = 60,
    grab = null,
    mode = 'home';
  const layout = (w, h) => {
    fsz = Math.max(26, Math.min(76, w / 13));
    ctx.font = '700 ' + fsz + 'px Syncopate, sans-serif';
    const gap = fsz * 0.45,
      lh = fsz * 1.25,
      maxW = w * 0.86;
    const lines = [[]];
    let lw = 0;
    text.forEach((t) => {
      const ww = ctx.measureText(t).width;
      if (lw + ww > maxW && lines[lines.length - 1].length) {
        lines.push([]);
        lw = 0;
      }
      lines[lines.length - 1].push({ t, ww });
      lw += ww + gap;
    });
    const top = h / 2 - (lines.length * lh) / 2 + lh / 2;
    const nb = [];
    lines.forEach((ln, li) => {
      const tot = ln.reduce((s, o) => s + o.ww, 0) + gap * (ln.length - 1);
      let x = w / 2 - tot / 2;
      ln.forEach((o) => {
        const bw = o.ww + fsz * 0.2,
          bh = fsz * 1.05;
        nb.push({
          t: o.t,
          w: bw,
          h: bh,
          hx: x + o.ww / 2,
          hy: top + li * lh,
          x: x + o.ww / 2,
          y: top + li * lh,
          vx: 0,
          vy: 0,
          a: 0,
          va: 0,
        });
        x += o.ww + gap;
      });
    });
    B = nb;
  };
  const drop = () => {
    mode = 'fall';
    B.forEach((b) => {
      b.vx = (Math.random() - 0.5) * 3;
      b.vy = -Math.random() * 2;
      b.va = (Math.random() - 0.5) * 0.04;
    });
    toggle.textContent = 'REASSEMBLE';
  };
  on(toggle, 'click', () => {
    if (mode === 'fall') {
      mode = 'home';
      toggle.textContent = 'DROP IT';
    } else drop();
  });
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver(
      (es) => {
        if (es[0].intersectionRatio > 0.6 && mode === 'home' && !hasFallen) {
          hasFallen = true;
          setTimeout(drop, 500);
        }
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(c);
  }
  const pos = (e) => {
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  on(c, 'pointerdown', (e) => {
    const p = pos(e);
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      if (Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.y - b.y) < b.h / 2) {
        if (mode === 'home') drop();
        grab = { b, ox: p.x - b.x, oy: p.y - b.y, lx: p.x, ly: p.y };
        c.style.cursor = 'grabbing';
        try {
          c.setPointerCapture(e.pointerId);
        } catch (er) {}
        break;
      }
    }
  });
  on(c, 'pointermove', (e) => {
    if (!grab) return;
    const p = pos(e);
    grab.b.vx = (p.x - grab.lx) * 0.9;
    grab.b.vy = (p.y - grab.ly) * 0.9;
    grab.b.x = p.x - grab.ox;
    grab.b.y = p.y - grab.oy;
    grab.lx = p.x;
    grab.ly = p.y;
  });
  const rel = () => {
    grab = null;
    c.style.cursor = 'grab';
  };
  on(c, 'pointerup', rel);
  on(c, 'pointercancel', rel);
  loop(() => {
    if (!visible(c)) return;
    const { w, h, dpr } = sizeCanvas(c, 1);
    if (w !== W || h !== Hh) {
      W = w;
      Hh = h;
      layout(w, h);
    }
    if (mode === 'home') {
      B.forEach((b) => {
        if (b === (grab && grab.b)) return;
        b.x += (b.hx - b.x) * 0.1;
        b.y += (b.hy - b.y) * 0.1;
        b.a += (0 - b.a) * 0.1;
      });
    } else {
      B.forEach((b) => {
        if (grab && b === grab.b) return;
        b.vy += 0.55;
        b.x += b.vx;
        b.y += b.vy;
        b.a += b.va;
        if (b.y + b.h / 2 > h) {
          b.y = h - b.h / 2;
          b.vy *= -0.28;
          b.vx *= 0.86;
          b.va *= 0.6;
          b.a *= 0.92;
        }
        if (b.x - b.w / 2 < 0) {
          b.x = b.w / 2;
          b.vx *= -0.5;
        }
        if (b.x + b.w / 2 > w) {
          b.x = w - b.w / 2;
          b.vx *= -0.5;
        }
      });
      for (let it = 0; it < 4; it++)
        for (let i = 0; i < B.length; i++)
          for (let j = i + 1; j < B.length; j++) {
            const a = B[i],
              b = B[j];
            const dx = (a.w + b.w) / 2 - Math.abs(a.x - b.x),
              dy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
            if (dx > 0 && dy > 0) {
              const ga = grab && grab.b === a,
                gb = grab && grab.b === b;
              const ka = ga ? 0 : gb ? 1 : 0.5,
                kb = gb ? 0 : ga ? 1 : 0.5;
              if (dx < dy) {
                const s = a.x < b.x ? -1 : 1;
                a.x += s * dx * ka;
                b.x -= s * dx * kb;
                const v = (a.vx + b.vx) / 2;
                a.vx = v;
                b.vx = v;
              } else {
                const s = a.y < b.y ? -1 : 1;
                a.y += s * dy * ka;
                b.y -= s * dy * kb;
                const v = (a.vy + b.vy) / 2;
                if (!ga) a.vy = v * 0.5;
                if (!gb) b.vy = v * 0.5;
              }
            }
          }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '700 ' + fsz + 'px Syncopate, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    B.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.fillStyle = b.t.indexOf('TANK') === 0 ? ACCENT : '#e4e4e8';
      ctx.fillText(b.t, 0, 0);
      ctx.restore();
    });
  });
}

/* Ball pit: the pointer shoves the balls, a click scatters them. */
function initBalls() {
  const c = document.getElementById('balls-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  let balls = [],
    W = 0,
    H = 0,
    started = false;
  const m = { x: -1e4, y: -1e4, on: false };
  let grab = null;
  const make = (w, h) => {
    const n = w < 700 ? 26 : 44,
      base = Math.max(18, Math.min(52, w / 26));
    balls = [];
    for (let i = 0; i < n; i++) {
      const r = base * (0.6 + Math.random() * 0.8);
      const kind = i % 9 === 0 ? 'gold' : i % 5 === 0 ? 'black' : 'chrome';
      balls.push({
        x: r + Math.random() * (w - 2 * r),
        y: -Math.random() * h * 1.4 - r,
        vx: (Math.random() - 0.5) * 2,
        vy: 0,
        r,
        kind,
      });
    }
  };
  const pos = (e) => {
    const rr = c.getBoundingClientRect();
    return { x: e.clientX - rr.left, y: e.clientY - rr.top };
  };
  on(c, 'pointermove', (e) => {
    const p = pos(e);
    m.x = p.x;
    m.y = p.y;
    m.on = true;
    if (grab) {
      grab.b.vx = p.x - grab.b.x;
      grab.b.vy = p.y - grab.b.y;
      grab.b.x = p.x;
      grab.b.y = p.y;
    }
  });
  on(c, 'pointerleave', () => {
    m.on = false;
    grab = null;
  });
  on(c, 'pointerdown', (e) => {
    const p = pos(e);
    const hit = balls.find((b) => (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < b.r * b.r);
    if (hit) {
      grab = { b: hit };
    }
  });
  on(c, 'pointerup', (e) => {
    const p = pos(e);
    if (grab) {
      grab = null;
      return;
    }
    balls.forEach((b) => {
      const dx = b.x - p.x,
        dy = b.y - p.y,
        d = Math.sqrt(dx * dx + dy * dy) + 1;
      if (d < 360) {
        const f = (1 - d / 360) * 26;
        b.vx += (dx / d) * f;
        b.vy += (dy / d) * f - 4;
      }
    });
  });
  const draw = (b) => {
    const g = ctx.createRadialGradient(
      b.x - b.r * 0.35,
      b.y - b.r * 0.4,
      b.r * 0.05,
      b.x,
      b.y,
      b.r,
    );
    if (b.kind === 'chrome') {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, '#c8c8ce');
      g.addColorStop(0.6, '#4a4a52');
      g.addColorStop(0.85, '#121214');
      g.addColorStop(1, '#6a6a72');
    } else if (b.kind === 'gold') {
      const a = ACCENT;
      g.addColorStop(0, '#fff6dc');
      g.addColorStop(0.3, a);
      g.addColorStop(0.8, '#3a2a06');
      g.addColorStop(1, a);
    } else {
      g.addColorStop(0, '#5a5a62');
      g.addColorStop(0.3, '#1a1a1e');
      g.addColorStop(1, '#050506');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, 6.2832);
    ctx.fill();
  };
  loop(() => {
    if (!visible(c)) return;
    const { w, h, dpr } = sizeCanvas(c, 1);
    if (w !== W || h !== H) {
      W = w;
      H = h;
      make(w, h);
    }
    if (!started) {
      const rr = c.getBoundingClientRect();
      if (rr.top < (window.innerHeight || 900) * 0.6) started = true;
    }
    if (started) {
      balls.forEach((b) => {
        if (grab && grab.b === b) return;
        b.vy += 0.42;
        b.vx *= 0.995;
        b.vy *= 0.995;
        if (m.on) {
          const dx = b.x - m.x,
            dy = b.y - m.y,
            d = Math.sqrt(dx * dx + dy * dy) + 1,
            R = 130 + b.r;
          if (d < R) {
            const f = (1 - d / R) * 2.2;
            b.vx += (dx / d) * f;
            b.vy += (dy / d) * f;
          }
        }
        b.x += b.vx;
        b.y += b.vy;
        if (b.y + b.r > h) {
          b.y = h - b.r;
          b.vy *= -0.55;
          b.vx *= 0.97;
        }
        if (b.x - b.r < 0) {
          b.x = b.r;
          b.vx *= -0.7;
        }
        if (b.x + b.r > w) {
          b.x = w - b.r;
          b.vx *= -0.7;
        }
      });
      for (let it = 0; it < 2; it++)
        for (let i = 0; i < balls.length; i++)
          for (let j = i + 1; j < balls.length; j++) {
            const a = balls[i],
              b = balls[j];
            const dx = b.x - a.x,
              dy = b.y - a.y,
              rr = a.r + b.r,
              d2 = dx * dx + dy * dy;
            if (d2 < rr * rr && d2 > 0.01) {
              const d = Math.sqrt(d2),
                ov = (rr - d) / 2,
                nx = dx / d,
                ny = dy / d;
              a.x -= nx * ov;
              a.y -= ny * ov;
              b.x += nx * ov;
              b.y += ny * ov;
              const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
              if (rv < 0) {
                const imp = -rv * 0.9;
                const ma = a.r * a.r,
                  mb = b.r * b.r,
                  t = ma + mb;
                a.vx -= (nx * imp * mb) / t;
                a.vy -= (ny * imp * mb) / t;
                b.vx += (nx * imp * ma) / t;
                b.vy += (ny * imp * ma) / t;
              }
            }
          }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    balls.forEach(draw);
  });
}

initCompare();
initBalls();

/* These two draw text on canvas, so they wait for the display font (or its failure to load). */
document.fonts
  .load('700 60px Syncopate')
  .catch(() => {})
  .then(() => {
    initHeat();
    initFall();
  });
