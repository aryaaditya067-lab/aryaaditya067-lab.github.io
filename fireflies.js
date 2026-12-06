// Fireflies behind the hero: glowing points at different depths that drift, twinkle
// and shift with the mouse (near ones more than far ones), a nod to Night Village.
(function () {
  const canvas = document.getElementById('fireflies');
  if (!canvas) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  const host = canvas.parentElement;
  let w = 0, h = 0, dpr = 1, flies = [], mx = 0, my = 0, tx = 0, ty = 0, running = true;

  function resize() {
    const r = host.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(46, (w * h) / 16000));
    flies = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      z: 0.25 + Math.random() * 0.75,                 // depth: 1 = close to the viewer
      vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 8,
      ph: Math.random() * Math.PI * 2, sp: 0.6 + Math.random() * 1.4,
    }));
  }

  host.addEventListener('mousemove', (e) => {
    const r = host.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5;
    ty = (e.clientY - r.top) / r.height - 0.5;
  });
  host.addEventListener('mouseleave', () => { tx = 0; ty = 0; });

  new IntersectionObserver((es) => { running = es[0].isIntersecting; if (running) last = performance.now(); }).observe(host);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (running) {
      mx += (tx - mx) * Math.min(1, dt * 3);
      my += (ty - my) * Math.min(1, dt * 3);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      for (const f of flies) {
        if (!reduce) {
          f.ph += dt * f.sp;
          f.x += (f.vx + Math.sin(f.ph * 0.7) * 10) * dt * f.z;
          f.y += f.vy * dt * f.z;
          if (f.y < -20) { f.y = h + 20; f.x = Math.random() * w; }
          if (f.x < -20) f.x = w + 20; else if (f.x > w + 20) f.x = -20;
        }
        const px = f.x - mx * 60 * f.z, py = f.y - my * 40 * f.z;
        const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(f.ph * 2.3), 2);
        const r = 1.2 + f.z * 2.6;
        const g = ctx.createRadialGradient(px, py, 0, px, py, r * 6);
        g.addColorStop(0, `rgba(240,140,70,${0.55 * tw * f.z})`);
        g.addColorStop(0.25, `rgba(227,154,107,${0.22 * tw * f.z})`);
        g.addColorStop(1, 'rgba(227,154,107,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, r * 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,236,214,${0.9 * tw})`;
        ctx.beginPath(); ctx.arc(px, py, r * 0.55, 0, Math.PI * 2); ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
