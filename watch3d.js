// A Galaxy Watch built from primitives in Three.js for the "On my wrist" section.
// Live time on the screen, a bezel that turns as you scroll, drag to spin, and as the
// watch reaches the middle of the view the camera moves in and the screen cycles
// through Wear OS style tiles about me. Falls back to the SVG watch on phones, reduced motion or no WebGL.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const stage = document.getElementById('watchStage');
const canvas = document.getElementById('watch3d');
const section = document.getElementById('wrist');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 620px)').matches;

if (stage && canvas && section && !reduce && !small) {
  const io = new IntersectionObserver((es) => {
    if (es[0].isIntersecting) { io.disconnect(); try { init(); } catch (e) { console.warn('3D watch off:', e); } }
  }, { rootMargin: '600px 0px' });
  io.observe(stage);
}

const EMBER = '#FF7A1A';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = THREE.MathUtils.lerp;
const damp = THREE.MathUtils.damp;

function init() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 0, 7.4);

  const key = new THREE.DirectionalLight('#fff4e8', 2.4); key.position.set(3, 4, 6); scene.add(key);
  const rim = new THREE.PointLight(EMBER, 14, 12, 1.6); rim.position.set(-3.2, -1.4, 1.6); scene.add(rim);
  const fill = new THREE.PointLight('#8fb4ff', 3, 10, 1.6); fill.position.set(3.4, -2, 2); scene.add(fill);

  // soft orange glow behind the watch
  const glowTex = radialTexture('rgba(255,122,26,0.55)', 'rgba(255,122,26,0)');
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(3.4, 3.4, 1); glow.position.z = -1.4; scene.add(glow);

  const watch = new THREE.Group();
  scene.add(watch);

  const metal = new THREE.MeshPhysicalMaterial({ color: '#4a525c', metalness: 1, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const darkMetal = new THREE.MeshPhysicalMaterial({ color: '#2a2f36', metalness: 1, roughness: 0.4 });

  // case
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.98, 0.34, 128), metal);
  body.rotation.x = Math.PI / 2; watch.add(body);
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.84, 0.14, 96), darkMetal);
  back.rotation.x = Math.PI / 2; back.position.z = -0.22; watch.add(back);

  // lugs and buttons
  const lugGeo = new RoundedBoxGeometry(0.22, 0.46, 0.24, 4, 0.06);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const lug = new THREE.Mesh(lugGeo, metal);
    lug.position.set(sx * 0.37, sy * 0.98, -0.03);
    lug.rotation.z = sx * sy * -0.12;
    watch.add(lug);
  }
  const btnGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.16, 32);
  for (const by of [0.33, -0.33]) {
    const b = new THREE.Mesh(btnGeo, metal);
    b.rotation.z = Math.PI / 2; b.position.set(1.04, by, 0); watch.add(b);
  }

  // rotating bezel: printed ring plus knurled teeth around the edge
  const bezel = new THREE.Group(); bezel.position.z = 0.17; watch.add(bezel);
  const bezelTex = new THREE.CanvasTexture(drawBezel());
  bezelTex.colorSpace = THREE.SRGBColorSpace; bezelTex.anisotropy = 8;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.02, 160),
    new THREE.MeshStandardMaterial({ map: bezelTex, metalness: 0.55, roughness: 0.42 }));
  ring.position.z = 0.012; bezel.add(ring);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(1.015, 0.028, 16, 160), metal);
  bezel.add(edge);
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.022, 0.05, 0.12), darkMetal, 120);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
    m.compose(new THREE.Vector3(Math.cos(a) * 1.035, Math.sin(a) * 1.035, -0.06), q, s);
    teeth.setMatrixAt(i, m);
  }
  bezel.add(teeth);

  // screen, black gap and glass
  const gap = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.81, 128), new THREE.MeshBasicMaterial({ color: '#050608' }));
  gap.position.z = 0.175; watch.add(gap);
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = screenCanvas.height = 768;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.CircleGeometry(0.77, 128), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.z = 0.176; watch.add(screen);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.81, 128), new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.1, envMapIntensity: 2.2, clearcoat: 1 }));
  glass.position.z = 0.19; watch.add(glass);

  // straps that fade out
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1b1917', roughness: 0.82, metalness: 0.05, envMapIntensity: 0.35, side: THREE.DoubleSide,
    transparent: true, alphaMap: fadeTexture() });
  watch.add(strap(1, strapMat), strap(-1, strapMat));


  // ---- interaction state
  let p = 0, pTarget = 0, tiltX = 0, tiltY = 0, tTiltX = 0, tTiltY = 0;
  let spin = 0, spinVel = 0, dragging = false, lastX = 0, bezelAngle = 0;

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    tTiltY = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
    tTiltX = ((e.clientY - r.top) / r.height - 0.5) * 0.4;
    if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; spinVel = dx * 0.012; spin += spinVel; }
  });
  canvas.addEventListener('pointerleave', () => { tTiltX = tTiltY = 0; });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  const up = () => { dragging = false; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  let visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(stage);

  let last = performance.now(), first = true;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!visible && !first) return;
    const t = now / 1000;

    // scroll progress of the section through the viewport, 0..1
    const r = stage.getBoundingClientRect();      // 0.5 = watch centred in the viewport
    pTarget = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
    p = damp(p, pTarget, 6, dt);

    tiltX = damp(tiltX, tTiltX, 4, dt);
    tiltY = damp(tiltY, tTiltY, 4, dt);
    if (!dragging) {
      spin += spinVel; spinVel *= Math.pow(0.04, dt);
      if (Math.abs(spinVel) < 0.004) {                 // settle to the nearest full turn
        const target = Math.round(spin / (Math.PI * 2)) * Math.PI * 2;
        spin = damp(spin, target, 3, dt); spinVel = 0;
      }
    }

    // choreography driven by p
    const face = smooth(0.08, 0.42, p);                  // turn to face the viewer
    const dive = smooth(0.3, 0.62, p);                 // camera moves in
    const tiles = smooth(0.42, 0.54, p);                 // screen switches to 'about me' tiles
    watch.rotation.x = lerp(-0.62, 0.04, face) + tiltX + Math.sin(t * 0.8) * 0.02;
    watch.rotation.y = lerp(0.78, -0.12, face) + tiltY + spin;
    watch.rotation.z = lerp(0.18, 0, face);
    watch.position.y = Math.sin(t * 1.1) * 0.05;
    camera.position.z = lerp(7.4, 5.3, dive);
    camera.position.y = lerp(0.15, 0, dive);
    camera.lookAt(0, 0, 0);
    glow.material.opacity = 0.7 + 0.3 * Math.sin(t * 1.6);
    const gs = 3.4 * camera.position.z / 7.4; glow.scale.set(gs, gs, 1);

    bezelAngle = damp(bezelAngle, -scrollY * 0.0016, 5, dt);
    bezel.rotation.z = bezelAngle;

    drawScreen(screenCanvas, t, tiles);
    screenTex.needsUpdate = true;
    renderer.render(scene, camera);
    if (first) { first = false; stage.classList.add('is-3d'); }
  });
}

// ---------------------------------------------------------------- textures

function radialTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fadeTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, '#fff'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  return new THREE.CanvasTexture(c);
}

function strap(sign, mat) {
  // a ribbon that leaves the lugs and curls back behind the watch
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, sign * 1.08, -0.06), new THREE.Vector3(0, sign * 1.45, -0.16),
    new THREE.Vector3(0, sign * 1.85, -0.48), new THREE.Vector3(0, sign * 2.1, -1.0)]);
  const geo = new THREE.PlaneGeometry(0.84, 1, 1, 40);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  const pt = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const v = uv.getY(i);                      // 0 at the bottom edge of the plane
    const tt = 1 - v;                           // 0 at the lug
    curve.getPointAt(tt, pt);
    pos.setXYZ(i, pos.getX(i), pt.y, pt.z);
    uv.setY(i, 1 - tt);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function drawBezel() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2;
  const R = (r) => (r / 1.02) * C;               // map scene radius to canvas pixels
  g.fillStyle = '#1a1e24'; g.beginPath(); g.arc(C, C, R(1.02), 0, Math.PI * 2); g.fill();
  const rg = g.createRadialGradient(C, C, R(0.8), C, C, R(1.02));
  rg.addColorStop(0, '#11151a'); rg.addColorStop(1, '#262c34');
  g.fillStyle = rg; g.beginPath(); g.arc(C, C, R(1.0), 0, Math.PI * 2); g.fill();
  g.translate(C, C);
  for (let k = 0; k < 60; k++) {
    g.save(); g.rotate((k / 60) * Math.PI * 2);
    if (k % 5 === 0) {
      if (k === 0) {
        g.fillStyle = EMBER; g.beginPath();
        g.moveTo(-16, -R(0.985)); g.lineTo(16, -R(0.985)); g.lineTo(0, -R(0.93)); g.fill();
      } else {
        g.fillStyle = '#b6bfc9'; g.font = '600 44px Inter, system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(k), 0, -R(0.905));
      }
    } else {
      g.strokeStyle = '#7d8590'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, -R(0.985)); g.lineTo(0, -R(0.955)); g.stroke();
    }
    g.restore();
  }
  return c;
}

function drawScreen(c, t, game) {
  const S = c.width, C = S / 2, g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  const bg = g.createRadialGradient(C, C * 0.8, 0, C, C, C);
  bg.addColorStop(0, '#10161d'); bg.addColorStop(1, '#000');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);

  if (game < 1) {
    g.globalAlpha = 1 - game;
    const d = new Date();
    const sec = d.getSeconds() + d.getMilliseconds() / 1000;
    g.translate(C, C);
    // minute ticks
    g.strokeStyle = '#3a4048'; g.lineCap = 'round';
    for (let k = 0; k < 60; k++) {
      g.save(); g.rotate((k / 60) * Math.PI * 2);
      g.lineWidth = k % 5 ? 3 : 5;
      g.beginPath(); g.moveTo(0, -C * 0.96); g.lineTo(0, -C * (k % 5 ? 0.93 : 0.9)); g.stroke();
      g.restore();
    }
    // seconds dot
    g.save(); g.rotate((sec / 60) * Math.PI * 2);
    g.shadowColor = EMBER; g.shadowBlur = 24; g.fillStyle = EMBER;
    g.beginPath(); g.arc(0, -C * 0.86, 11, 0, Math.PI * 2); g.fill();
    g.restore();
    // curved label
    arcText(g, 'WEAR OS  ·  ANDROID  ·  WEB', C * 0.74, '600 26px Inter, system-ui, sans-serif', '#8B949E', 5);
    // time
    g.fillStyle = '#F5F7FA'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '600 176px Inter, system-ui, sans-serif';
    const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
    const wh = g.measureText(hh).width, wm = g.measureText(mm).width, gap = 56;
    const x0 = -(wh + gap + wm) / 2;
    g.textAlign = 'left';
    g.fillText(hh, x0, 0); g.fillText(mm, x0 + wh + gap, 0);
    g.fillStyle = EMBER; g.globalAlpha = (1 - game) * (sec % 2 < 1 ? 1 : 0.2);
    g.beginPath(); g.arc(x0 + wh + gap / 2, -96, 11, 0, Math.PI * 2); g.arc(x0 + wh + gap / 2, -40, 11, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1 - game;
    g.fillStyle = '#8B949E'; g.textAlign = 'center'; g.font = '600 30px Inter, system-ui, sans-serif';
    spaced(g, 'BENGALURU', 0, 56, 7);
    // complications
    const comps = [[-150, '6', 'APPS', 0.75], [0, '3', 'LIVE', 0.5], [150, '10', 'GAMES', 1]];
    for (const [x, v, lab, f] of comps) {
      const y = 190, r = 58;
      g.lineWidth = 11; g.strokeStyle = '#1d242c'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = EMBER; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.stroke();
      g.fillStyle = '#F5F7FA'; g.font = '600 44px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
      g.fillText(v, x, y + 2);
      g.fillStyle = '#8B949E'; g.font = '600 20px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic';
      spaced(g, lab, x, y + r + 38, 3);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  }

  if (game > 0) {
    g.globalAlpha = game;
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const bg2 = g.createRadialGradient(C, C * 0.8, 0, C, C, C);
    bg2.addColorStop(0, '#141a22'); bg2.addColorStop(1, '#000');
    g.fillStyle = bg2; g.fillRect(0, 0, S, S);
    const period = 2.6, n = TILES.length;
    const idx = Math.floor(t / period) % n, local = (t % period) / period;
    const fadeIn = clamp(local / 0.14, 0, 1), fadeOut = clamp((1 - local) / 0.12, 0, 1);
    const a = game * Math.min(fadeIn, fadeOut);
    drawTile(g, TILES[idx], S, a, fadeIn);
    // page dots
    g.globalAlpha = game;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i === idx ? EMBER : '#3a4048';
      g.beginPath(); g.arc(C + (i - (n - 1) / 2) * 26, S - 96, i === idx ? 8 : 6, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
}

const TILES = [
  { top: 'HELLO, I AM', big: 'Aditya', sub: 'ANDROID & WEAR OS DEV', ring: 1 },
  { top: 'STUDYING', big: 'B.Tech', sub: 'CSE · DSATM BENGALURU', ring: 0.5 },
  { top: 'BUILT', big: '6', sub: 'PROJECTS · 3 LIVE', ring: 0.75 },
  { top: 'WON', big: '1st', sub: 'PLACE AT IDT', ring: 1 },
  { top: 'RIGHT NOW', big: 'Open', sub: 'TO INTERNSHIPS', ring: 0.9 },
];

function drawTile(g, tile, S, alpha, grow) {
  const C = S / 2;
  g.save(); g.globalAlpha = alpha; g.translate(C, C);
  const r = C * 0.8;
  g.lineCap = 'round'; g.lineWidth = 14;
  g.strokeStyle = '#1d242c'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = EMBER; g.shadowColor = EMBER; g.shadowBlur = 18;
  g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tile.ring * (1 - Math.pow(1 - grow, 3))); g.stroke();
  g.shadowBlur = 0;
  g.textAlign = 'center';
  g.fillStyle = '#8B949E'; g.font = '600 30px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic';
  spaced(g, tile.top, 0, -118, 7);
  g.fillStyle = '#F5F7FA'; g.font = '700 150px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  let size = 150; while (g.measureText(tile.big).width > S * 0.62 && size > 60) { size -= 6; g.font = `700 ${size}px Inter, system-ui, sans-serif`; }
  g.fillText(tile.big, 0, 6);
  g.fillStyle = EMBER; g.font = '600 28px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic';
  spaced(g, tile.sub, 0, 132, 4);
  g.restore();
}

function arcText(g, text, r, font, color, tracking) {
  g.save(); g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const widths = [...text].map((ch) => g.measureText(ch).width + tracking);
  const total = widths.reduce((a, b) => a + b, 0);
  let a = -total / r / 2;
  [...text].forEach((ch, i) => {
    const mid = a + widths[i] / 2 / r;
    g.save(); g.rotate(mid); g.fillText(ch, 0, -r); g.restore();
    a += widths[i] / r;
  });
  g.restore();
}

function spaced(g, text, x, y, tracking) {
  const ws = [...text].map((ch) => g.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + tracking * (text.length - 1);
  let cx = x - total / 2;
  const align = g.textAlign; g.textAlign = 'left';
  [...text].forEach((ch, i) => { g.fillText(ch, cx, y); cx += ws[i] + tracking; });
  g.textAlign = align;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
