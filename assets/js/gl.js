// 70.30 — the 3D layer. One clock (a single requestAnimationFrame loop) drives every stage.
//   [data-ring]   the 70/30 ring: two pieces held by dovetails. Drag to turn, pick a piece to lift it.
//   [data-tools]  a grid of work-area tools; each [data-tool="slug"] child gets its own object.
// Without WebGL 2, or if anything here fails, the page keeps its SVG stand-ins and still works.

const rings = [...document.querySelectorAll('[data-ring]')];
const toolsets = [...document.querySelectorAll('[data-tools]')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hasGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

// when the 3D cannot run, this class brings the SVG stand-ins back (see site.css)
const flat = (el) => (el || document.documentElement).classList.add('no-gl');

if (rings.length || toolsets.length) {
  if (hasGL()) start().catch((err) => { flat(); console.warn('[70.30] 3D layer off:', err); });
  else flat();
}

async function start() {
  const THREE = await import('three');
  const [{ RoomEnvironment }, { RoundedBoxGeometry }] = await Promise.all([
    import('./vendor/RoomEnvironment.js'),
    import('./vendor/RoundedBoxGeometry.js'),
  ]);
  const { Group, Mesh, Vector3 } = THREE;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
  // springs are stepped in slices of a 60th of a second: a slow device drops frames, the motion keeps its speed
  const slices = (dt, step) => { for (let left = dt; left > 1e-5; left -= 1 / 60) step(Math.min(left, 1 / 60)); };

  // ── shared stage plumbing ───────────────────────────────────────────────
  class Stage {
    constructor(el) {
      this.el = el;
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      el.appendChild(this.canvas);
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.toneMappingExposure = 1;
      this.scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      this.scene.environmentIntensity = 0.62;
      this.visible = false;
      this.dirty = true;
      this.w = 0; this.h = 0;
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.dirty = true; }, { rootMargin: '160px' }).observe(el);
      new ResizeObserver(() => { this.needsResize = true; this.dirty = true; }).observe(el);
      this.needsResize = true;
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); el.classList.remove('is-live'); flat(el); this.dead = true; });
    }
    size() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return false;
      if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.onResize(w, h); }
      this.needsResize = false;
      return true;
    }
    tick(t, dt) {
      if (this.dead || !this.visible) return;
      if (this.needsResize && !this.size()) return;
      if (reduce && !this.dirty) return;
      this.update(t, dt);
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
      if (!this.live) { this.live = true; this.el.classList.add('is-live'); }
    }
  }

  // ── the ring ────────────────────────────────────────────────────────────
  const RI = 0.55, RO = 1.0, DEPTH = 0.3, BEVEL = 0.024, GAP = 0.014;
  const TH_A = Math.PI / 2;                 // seam at 12 o'clock
  const TH_B = TH_A - TAU * 0.3;            // 30% of the turn, clockwise from the top

  function seam(theta, dir) {
    // one dovetail, inner radius to outer radius; `dir` is the side the tab points to
    const mid = (RI + RO) / 2, neck = 0.15, flare = 0.055, len = 0.2;
    const ra = mid - neck / 2, rb = mid + neck / 2;
    const er = [Math.cos(theta), Math.sin(theta)], et = [-Math.sin(theta) * dir, Math.cos(theta) * dir];
    return [[RI, 0], [ra, 0], [ra - flare, len], [rb + flare, len], [rb, 0], [RO, 0]]
      .map(([r, t]) => [er[0] * r + et[0] * t, er[1] * r + et[1] * t]);
  }
  function arc(r, a0, a1) {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 80)));
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return out;
  }
  function pieceGeometry(a0, a1, seam0, seam1) {
    const raw = [...arc(RO, a0, a1), ...seam1.slice().reverse(), ...arc(RI, a1, a0), ...seam0];
    const pts = [];
    for (const p of raw) {
      const q = pts[pts.length - 1];
      if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5) pts.push(p);
    }
    if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-5) pts.pop();
    const shape = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL,
      bevelOffset: -BEVEL - GAP / 2, bevelSegments: 4, steps: 1, curveSegments: 4,
    });
    geo.translate(0, 0, -DEPTH / 2);
    return geo;
  }
  function label(text, ink) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 288;
    const g = c.getContext('2d');
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    try { g.fontStretch = 'condensed'; } catch (e) { /* older engines */ }
    g.font = '800 232px Bricolage, ui-sans-serif, system-ui, sans-serif';
    g.fillText(text, 256, 226);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new Mesh(new THREE.PlaneGeometry(0.44, 0.2475), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.z = DEPTH / 2 + BEVEL + 0.004;
    return m;
  }

  class RingStage extends Stage {
    constructor(el) {
      super(el);
      this.apart = el.dataset.ring === 'apart';
      this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.VSMShadowMap;

      const key = new THREE.DirectionalLight(0xffffff, 1.55);
      key.position.set(-2.6, 3.4, 5.2);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 1, far: 16 });
      key.shadow.radius = 12; key.shadow.blurSamples = 18; key.shadow.bias = -0.0005;
      this.scene.add(key);
      const dark = !!el.closest('.band');
      // the shadow thins out towards the rim of the canvas: a piece lifted far out never throws one that ends in a straight line
      const shade = new THREE.ShadowMaterial({ color: dark ? 0x05100d : 0x10241f, opacity: dark ? 0.4 : 0.16 });
      this.res = { value: new THREE.Vector2(1, 1) };
      shade.onBeforeCompile = (sh) => {
        sh.uniforms.uRes = this.res;
        sh.fragmentShader = sh.fragmentShader
          .replace('uniform float opacity;', 'uniform float opacity;\nuniform vec2 uRes;')
          .replace('opacity * ( 1.0 - getShadowMask() )', 'opacity * ( 1.0 - smoothstep( 0.3, 0.5, distance( gl_FragCoord.xy / uRes, vec2( 0.5 ) ) ) ) * ( 1.0 - getShadowMask() )');
      };
      const catcher = new Mesh(new THREE.PlaneGeometry(14, 14), shade);
      catcher.position.z = -0.82;
      catcher.receiveShadow = true;
      this.scene.add(catcher);

      this.root = new Group();     // pointer tilt, idle sway, scroll
      this.turn = new Group();     // the drag
      this.root.add(this.turn);
      this.scene.add(this.root);

      const sA = seam(TH_A, +1), sB = seam(TH_B, -1);
      const mat = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.35 });
      this.p70 = new Mesh(pieceGeometry(TH_A, TH_B + TAU, sA, sB), mat(dark ? 0xf1ede0 : 0x1a4a3e));
      this.p30 = new Mesh(pieceGeometry(TH_B, TH_A, sB, sA), mat(0xff6a14));
      this.p70.castShadow = this.p30.castShadow = true;
      this.p70.name = '70'; this.p30.name = '30';
      const mid = (RI + RO) / 2, a70 = (TH_A + TH_B + TAU) / 2, a30 = (TH_A + TH_B) / 2;
      const l70 = label('70', dark ? '#193730' : '#F3F1EA'), l30 = label('30', '#10241F');
      l70.position.x = Math.cos(a70) * mid; l70.position.y = Math.sin(a70) * mid;
      l30.position.x = Math.cos(a30) * mid; l30.position.y = Math.sin(a30) * mid;
      this.p70.add(l70); this.p30.add(l30);
      this.turn.add(this.p70, this.p30);

      // state
      this.lift30 = (this.apart || !reduce) ? 0.78 : 0; this.v30 = 0;   // the piece starts out of its joint, as high as the canvas holds without cutting it
      this.lift70 = 0; this.v70 = 0;
      this.yaw = 0; this.pitch = 0; this.vyaw = 0; this.vpitch = 0;
      this.tx = 0; this.ty = 0; this.px = 0; this.py = 0;
      this.hover = null; this.drag = null; this.born = 0;   // the clock of the entrance starts with the first frame that is drawn
      this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
      this.bind();
    }
    onResize(w, h) {
      this.camera.aspect = w / h;
      // keep the whole ring inside the shorter side
      const fit = 1.6 / Math.tan((this.camera.fov / 2) * Math.PI / 180);
      this.camera.position.set(0, 0, fit / Math.min(1, this.camera.aspect));
      this.camera.updateProjectionMatrix();
      this.renderer.getDrawingBufferSize(this.res.value);
    }
    focus() { return this.el.dataset.focus || ''; }
    pick(ev) {
      const r = this.canvas.getBoundingClientRect();
      this.ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.ndc, this.camera);
      const hit = this.ray.intersectObjects([this.p70, this.p30], false)[0];
      return hit ? hit.object.name : null;
    }
    bind() {
      const c = this.canvas;
      c.style.touchAction = 'pan-y';
      window.addEventListener('pointermove', (ev) => {
        if (ev.pointerType === 'touch' && !this.drag) return;
        const r = this.el.getBoundingClientRect();
        this.px = clamp((ev.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.5), -1, 1);
        this.py = clamp((ev.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.5), -1, 1);
        if (reduce) return;
        this.dirty = true;
      }, { passive: true });
      c.addEventListener('pointermove', (ev) => {
        if (this.drag) {
          const dx = ev.clientX - this.drag.x, dy = ev.clientY - this.drag.y;
          this.drag.moved += Math.abs(dx) + Math.abs(dy);
          this.vyaw = dx * 0.009 / Math.max(0.008, this.drag.dt); this.vpitch = dy * 0.007 / Math.max(0.008, this.drag.dt);
          this.yaw += dx * 0.009; this.pitch = clamp(this.pitch + dy * 0.007, -1.1, 1.1);
          this.drag.x = ev.clientX; this.drag.y = ev.clientY;
          this.dirty = true;
          return;
        }
        const h = this.pick(ev);
        if (h !== this.hover) { this.hover = h; c.style.cursor = h ? 'pointer' : 'grab'; this.dirty = true; }
      });
      c.addEventListener('pointerdown', (ev) => {
        if (!this.pick(ev)) return;            // only the ring itself grabs
        this.drag = { x: ev.clientX, y: ev.clientY, moved: 0, dt: 0.016 };
        c.setPointerCapture(ev.pointerId);
        c.classList.add('is-grab');
      });
      const end = (ev) => {
        if (!this.drag) return;
        const wasClick = this.drag.moved < 7;
        this.drag = null;
        c.classList.remove('is-grab');
        if (wasClick && ev.type === 'pointerup') {
          const h = this.pick(ev);
          if (h) this.el.dispatchEvent(new CustomEvent('ring:pick', { detail: h, bubbles: true }));
        }
        if (reduce) { this.yaw = this.pitch = this.vyaw = this.vpitch = 0; }
        this.dirty = true;
      };
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
      c.addEventListener('pointerleave', () => { if (!this.drag && this.hover) { this.hover = null; this.dirty = true; } });
      this.el.addEventListener('ring:set', () => { this.dirty = true; });
    }
    update(t, dt) {
      const f = this.focus();
      const still = reduce;
      // targets
      // a ring that starts apart stays apart until it is told to join, or (data-dock) until site.js marks it docked
      const apart = this.apart && !this.el.dataset.docked;
      let t30 = f === '30' ? 0.62 : 0, t70 = f === '70' ? 0.34 : 0;
      if (apart && f !== 'join') t30 = 0.78;
      if (!f && !apart && !still) t30 = (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.035;
      // pointing at a piece, or at its button in the legend (data-hover), already tugs it a little
      const hov = this.hover || this.el.dataset.hover || '';
      if (hov === '30' && f !== '30') t30 += 0.12;
      if (hov === '70' && f !== '70') t70 += 0.085;
      if (still) { this.lift30 = t30; this.lift70 = t70; this.v30 = this.v70 = 0; } else {
        if (!this.born) this.born = performance.now();
        const wait = (performance.now() - this.born) < 380 && !this.apart;   // the piece hangs, then slots in
        // a soft spring: a little overshoot, like a piece seating in its joint
        if (!wait) slices(dt, (h) => {
          this.v30 += (-150 * (this.lift30 - t30) - 15 * this.v30) * h; this.lift30 += this.v30 * h;
          this.v70 += (-150 * (this.lift70 - t70) - 17 * this.v70) * h; this.lift70 += this.v70 * h;
          if (this.lift30 < -0.02) { this.lift30 = -0.02; this.v30 = Math.abs(this.v30) * 0.25; }
        });
      }
      this.p30.position.z = this.lift30;
      this.p70.position.z = this.lift70;

      // the drag coasts, then the ring returns to rest
      if (!this.drag && !still) {
        slices(dt, (h) => {
          this.vyaw += (-16 * this.yaw - 6.5 * this.vyaw) * h; this.yaw += this.vyaw * h;
          this.vpitch += (-16 * this.pitch - 6.5 * this.vpitch) * h; this.pitch += this.vpitch * h;
        });
      } else if (this.drag) { this.drag.dt = dt; }
      this.turn.rotation.set(this.pitch, this.yaw, 0);

      // pointer tilt, idle sway, and a slow roll as the page scrolls past
      const r = this.el.getBoundingClientRect();
      const prog = clamp((r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight, -1.2, 1.2);
      if (still) { this.tx = 0; this.ty = 0; } else {
        // the ring leans after the pointer, but never turns flat to the camera: from the left (where the text is) it gives way much less
        this.tx = damp(this.tx, this.px * (this.px < 0 ? 0.1 : 0.34), 4, dt);
        this.ty = damp(this.ty, this.py * 0.24, 4, dt);
      }
      // where the ring fills most of the screen's width (a phone), the same sway is a much larger share of what is in view: it sways less than half as far
      const calm = r.width > window.innerWidth * 0.6 ? 0.42 : 1;
      const sx = still ? 0 : Math.sin(t * 0.46) * 0.1 * calm, sy = still ? 0 : Math.cos(t * 0.37) * 0.055 * calm;
      this.root.rotation.set(-0.3 + this.ty + sy + (still ? 0 : prog * 0.3), 0.44 + this.tx + sx, still ? 0 : prog * -0.22);
    }
  }

  // ── the tools ───────────────────────────────────────────────────────────
  function makeKit() {
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, ...o });
    const m = {
      green: M(0x1b4c40, { roughness: 0.42 }), orange: M(0xff6a14, { roughness: 0.45 }), bone: M(0xf0eadb, { roughness: 0.62 }),
      steel: M(0xcfd5d3, { roughness: 0.26, metalness: 0.88 }), wood: M(0xdcab6e, { roughness: 0.72 }), dark: M(0x1d2b27, { roughness: 0.62 }),
      leaf: M(0x2f8a5f, { roughness: 0.55 }), water: M(0x9fd8e8, { roughness: 0.06, metalness: 0.1 }),
      glass: M(0xfff1d6, { roughness: 0.14, emissive: 0xffa033, emissiveIntensity: 0 }),
    };
    const mesh = (g, mat) => new Mesh(g, mat);
    const cyl = (rt, rb, h, mat, seg = 28) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    const box = (w, h, d, mat, r = 0.03) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), mat);
    const sph = (r, mat) => mesh(new THREE.SphereGeometry(r, 28, 20), mat);
    const tor = (R, r, mat, arcLen = TAU) => mesh(new THREE.TorusGeometry(R, r, 16, 56, arcLen), mat);
    const cap = (r, len, mat) => mesh(new THREE.CapsuleGeometry(r, len, 8, 20), mat);
    const tube = (pts, r, mat) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, 'catmullrom', 0.4), 48, r, 14, false), mat);
    const at = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
    const rot = (o, x, y, z) => { o.rotation.set(x, y, z); return o; };
    const grp = (...kids) => { const g = new Group(); kids.forEach((k) => g.add(k)); return g; };
    const ext = (shape, depth, mat, bevel = 0) => {
      const g = new THREE.ExtrudeGeometry(shape, bevel
        ? { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 }
        : { depth, bevelEnabled: false, curveSegments: 10 });
      g.translate(0, 0, -depth / 2);
      return mesh(g, mat);
    };
    const rrect = (S, x0, y0, x1, y1, r) => {
      S.moveTo(x0 + r, y0); S.lineTo(x1 - r, y0); S.quadraticCurveTo(x1, y0, x1, y0 + r); S.lineTo(x1, y1 - r);
      S.quadraticCurveTo(x1, y1, x1 - r, y1); S.lineTo(x0 + r, y1); S.quadraticCurveTo(x0, y1, x0, y1 - r); S.lineTo(x0, y0 + r);
      S.quadraticCurveTo(x0, y0, x0 + r, y0);
      return S;
    };
    const out = (inner, base, act, k = 1) => { const g = grp(inner); g.userData = { base, act, k }; return g; };

    return {
      canalizacao() {
        const handle = grp(at(cyl(0.03, 0.03, 0.1, m.steel), 0, 0.05, 0), at(rot(cap(0.034, 0.24, m.orange), 0, 0, Math.PI / 2), 0, 0.11, 0), at(rot(cap(0.034, 0.24, m.orange), Math.PI / 2, 0, 0), 0, 0.11, 0));
        at(handle, 0, 0.12, 0);
        const drop = at(sph(0.042, m.water), 0.375, -0.3, 0);
        const g = grp(
          at(cyl(0.17, 0.19, 0.09, m.steel), 0, -0.41, 0), at(cyl(0.085, 0.09, 0.5, m.steel), 0, -0.13, 0), at(sph(0.086, m.steel), 0, 0.12, 0),
          tube([[0.02, -0.02, 0], [0.2, 0.03, 0], [0.34, -0.01, 0], [0.375, -0.13, 0]], 0.056, m.steel), at(cyl(0.064, 0.064, 0.05, m.steel), 0.375, -0.15, 0), handle, drop);
        return out(g, [0.22, -0.5, 0], (t, a) => {
          handle.rotation.y = a * 1.3;
          // the drop swells at the spout, falls, and is gone before it reaches the base
          const p = a > 0.02 ? (t * 1.2) % 1 : 0;
          const s = a > 0.02 ? Math.min(1, p * 5) * Math.min(1, (1 - p) * 8) : 0.6;
          drop.position.y = -0.235 - p * p * 0.34;
          drop.scale.set(s, s * 1.4, s);
        });
      },
      eletricidade() {
        const profile = [[0, 0.44], [0.1, 0.43], [0.2, 0.38], [0.28, 0.28], [0.31, 0.16], [0.29, 0.04], [0.23, -0.08], [0.17, -0.17], [0.15, -0.24]].map(([x, y]) => new THREE.Vector2(x, y));
        const glass = mesh(new THREE.LatheGeometry(profile, 40), m.glass);
        const g = grp(glass, at(cyl(0.15, 0.14, 0.2, m.steel), 0, -0.34, 0), at(rot(tor(0.148, 0.018, m.steel), Math.PI / 2, 0, 0), 0, -0.29, 0),
          at(rot(tor(0.146, 0.018, m.steel), Math.PI / 2, 0, 0), 0, -0.35, 0), at(rot(tor(0.142, 0.018, m.steel), Math.PI / 2, 0, 0), 0, -0.41, 0), at(cyl(0.07, 0.05, 0.05, m.dark), 0, -0.465, 0));
        return out(g, [0.16, 0, 0.14], (t, a) => { m.glass.emissiveIntensity = a * (1.7 + Math.sin(t * 9) * 0.06); });
      },
      carpintaria() {
        const S = new THREE.Shape();
        S.moveTo(-0.52, 0); S.lineTo(0.16, 0.13); S.lineTo(0.16, -0.13);
        const n = 15, span = 0.68;
        for (let i = 1; i <= n; i++) { const x = 0.16 - span * i / n, y = -0.13 + 0.075 * i / n; S.lineTo(x + span / n / 2, y - 0.032); S.lineTo(x, y); }
        S.closePath();
        const H = rrect(new THREE.Shape(), 0.12, -0.2, 0.5, 0.18, 0.07);
        H.holes.push(rrect(new THREE.Path(), 0.24, -0.1, 0.39, 0.08, 0.045));
        const saw = grp(ext(S, 0.014, m.steel), ext(H, 0.07, m.orange, 0.014));
        saw.rotation.z = -0.38;
        return out(grp(saw), [0.12, -0.32, 0], (t, a) => { const s = Math.sin(t * 8) * 0.07 * a; saw.position.set(Math.cos(-0.38) * s, Math.sin(-0.38) * s, 0); });
      },
      pintura() {
        const roll = grp(rot(cyl(0.11, 0.11, 0.54, m.orange, 32), 0, 0, Math.PI / 2), at(rot(cyl(0.075, 0.075, 0.58, m.bone), 0, 0, Math.PI / 2), 0, 0, 0));
        at(roll, -0.04, 0.27, 0);
        const g = grp(roll, tube([[0.25, 0.27, 0], [0.37, 0.27, 0], [0.4, 0.22, 0], [0.4, 0.06, 0], [0.36, 0.02, 0], [0.02, 0.02, 0], [0, -0.02, 0], [0, -0.1, 0]], 0.022, m.steel),
          at(cap(0.055, 0.26, m.green), 0, -0.27, 0), at(cyl(0.06, 0.06, 0.04, m.dark), 0, -0.1, 0));
        return out(g, [0.16, -0.5, -0.1], (t, a, dt) => { roll.rotation.x += dt * 7 * a; g.position.y = Math.sin(t * 4.5) * 0.045 * a; });
      },
      montagem() {
        const drv = grp(at(cap(0.088, 0.24, m.orange), 0, 0.3, 0), at(cyl(0.05, 0.06, 0.07, m.dark), 0, 0.1, 0), at(cyl(0.024, 0.024, 0.46, m.steel), 0, -0.16, 0), at(box(0.066, 0.08, 0.014, m.steel, 0.004), 0, -0.42, 0));
        const tilt = grp(drv);
        tilt.rotation.z = 0.72;
        return out(tilt, [0.14, -0.3, 0], (t, a, dt) => { drv.rotation.y += dt * 6.5 * a; });
      },
      jardim() {
        const pot = mesh(new THREE.LatheGeometry([[0, -0.44], [0.17, -0.44], [0.26, -0.1], [0.3, -0.1], [0.3, -0.02], [0.24, -0.02], [0.235, -0.06], [0, -0.06]].map(([x, y]) => new THREE.Vector2(x, y)), 40), m.orange);
        const leaf = (len, x, y, rz) => { const l = at(sph(1, m.leaf), len, 0, 0); l.scale.set(len, len * 0.2, len * 0.52); const p = at(grp(l), x, y, 0); p.rotation.z = rz; p.userData.rz = rz; return p; };
        const leaves = [leaf(0.17, 0.01, 0.12, Math.PI - 0.5), leaf(0.19, 0.0, 0.22, 0.45), leaf(0.13, 0, 0.35, 1.35)];
        const g = grp(pot, at(cyl(0.236, 0.236, 0.02, m.dark), 0, -0.065, 0), tube([[0, -0.06, 0], [0.02, 0.1, 0], [-0.01, 0.24, 0], [0, 0.36, 0]], 0.02, m.leaf), ...leaves);
        return out(g, [0.3, -0.4, 0], (t, a) => { leaves.forEach((p, i) => { p.rotation.z = p.userData.rz + Math.sin(t * 3 + i * 1.7) * 0.16 * a; p.scale.setScalar(1 + 0.16 * a); }); });
      },
      reparacoes() {
        const sw = grp(at(cyl(0.04, 0.048, 0.72, m.wood), 0, 0.3, 0), at(cyl(0.056, 0.056, 0.26, m.orange), 0, 0.07, 0), at(box(0.3, 0.14, 0.14, m.steel, 0.03), 0, 0.68, 0),
          at(rot(cyl(0.082, 0.082, 0.07, m.steel), 0, 0, Math.PI / 2), 0.18, 0.68, 0), at(rot(box(0.18, 0.05, 0.12, m.steel, 0.02), 0, 0, -0.5), -0.2, 0.72, 0));
        at(sw, 0.16, -0.4, 0);
        sw.rotation.z = 0.5;
        return out(grp(sw), [0.14, -0.35, 0], (t, a) => { sw.rotation.z = 0.5 - Math.max(0, Math.sin(t * 8.5)) * 0.42 * a; });
      },
      instalacao() {
        const spin = grp(at(rot(cyl(0.05, 0.095, 0.14, m.dark), 0, 0, -Math.PI / 2), 0.28, 0, 0), at(rot(cyl(0.02, 0.02, 0.2, m.steel, 6), 0, 0, -Math.PI / 2), 0.44, 0, 0), at(rot(mesh(new THREE.ConeGeometry(0.02, 0.05, 6), m.steel), 0, 0, -Math.PI / 2), 0.565, 0, 0));
        at(spin, 0, 0.17, 0);
        const g = grp(at(rot(cap(0.125, 0.3, m.green), 0, 0, Math.PI / 2), -0.02, 0.17, 0), at(rot(cyl(0.1, 0.1, 0.05, m.dark), 0, 0, Math.PI / 2), -0.3, 0.17, 0), spin,
          at(rot(box(0.13, 0.36, 0.115, m.green, 0.04), 0, 0, 0.16), -0.1, -0.1, 0), at(box(0.036, 0.075, 0.05, m.orange, 0.012), -0.005, -0.005, 0), at(box(0.27, 0.1, 0.165, m.orange, 0.03), -0.14, -0.32, 0));
        at(g, -0.06, 0.04, 0);
        return out(grp(g), [0.18, 0.5, 0], (t, a, dt) => { spin.rotation.x += dt * 26 * a; g.position.x = -0.06 + Math.sin(t * 40) * 0.004 * a; });
      },
      manutencao() {
        const needle = grp(at(box(0.03, 0.27, 0.012, m.green, 0.004), 0, 0.1, 0), rot(cyl(0.04, 0.04, 0.03, m.dark), Math.PI / 2, 0, 0));
        at(needle, 0, 0.04, 0.066);
        const g = grp(at(rot(cyl(0.36, 0.36, 0.1, m.bone, 48), Math.PI / 2, 0, 0), 0, 0.04, 0), at(tor(0.36, 0.035, m.steel), 0, 0.04, 0.05), needle,
          at(cyl(0.06, 0.06, 0.12, m.steel), 0, -0.38, 0), at(cyl(0.09, 0.09, 0.05, m.steel, 6), 0, -0.45, 0));
        for (let i = 0; i < 9; i++) {
          const a = 2.09 - (4.18 * i) / 8;
          g.add(at(rot(box(i > 6 ? 0.022 : 0.014, i % 4 ? 0.05 : 0.075, 0.008, i > 6 ? m.orange : m.dark, 0.002), 0, 0, a), Math.sin(-a) * 0.27, 0.04 + Math.cos(a) * 0.27, 0.054));
        }
        return out(g, [0.1, -0.36, 0], (t, a) => { needle.rotation.z = 1.9 - a * 3.0 + Math.sin(t * 6) * 0.07 * a; });
      },
      explicacoes() {
        const book = (w, h, d, mat) => grp(at(box(w - 0.03, h - 0.03, d - 0.03, m.bone, 0.006), 0.008, h / 2, 0), at(box(w, 0.016, d, mat, 0.006), 0, 0.008, 0), at(box(w, 0.016, d, mat, 0.006), 0, h - 0.008, 0), at(box(0.018, h, d, mat, 0.006), -w / 2 + 0.009, h / 2, 0));
        const a = at(book(0.62, 0.13, 0.46, m.green), 0, -0.42, 0);
        const b = at(book(0.5, 0.11, 0.37, m.orange), 0.02, -0.29, 0);
        b.rotation.y = 0.3;
        const pencil = grp(rot(cyl(0.026, 0.026, 0.4, m.wood, 6), 0, 0, Math.PI / 2), at(rot(mesh(new THREE.ConeGeometry(0.026, 0.07, 6), m.bone), 0, 0, -Math.PI / 2), 0.235, 0, 0), at(rot(cyl(0.027, 0.027, 0.05, m.steel, 6), 0, 0, Math.PI / 2), -0.215, 0, 0), at(rot(cyl(0.026, 0.026, 0.03, m.green, 6), 0, 0, Math.PI / 2), -0.25, 0, 0));
        at(pencil, 0.0, -0.155, 0.03);
        pencil.rotation.y = -0.45;
        return out(grp(a, b, pencil), [0.44, -0.6, 0], (t, k) => { b.position.y = -0.29 + 0.07 * k; b.rotation.y = 0.3 + 0.55 * k; pencil.position.y = -0.155 + 0.07 * k; pencil.rotation.y = -0.45 - 0.7 * k; }, 1.22);
      },
      mecanica() {
        const wheel = grp(tor(0.3, 0.128, m.dark), rot(cyl(0.21, 0.21, 0.13, m.steel, 40), Math.PI / 2, 0, 0), rot(cyl(0.062, 0.062, 0.17, m.orange), Math.PI / 2, 0, 0));
        for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; wheel.add(at(rot(cyl(0.04, 0.04, 0.136, m.dark), Math.PI / 2, 0, 0), Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0)); }
        return out(grp(wheel), [0.1, -0.58, 0], (t, a, dt) => { wheel.rotation.z -= dt * 5.5 * a; });
      },
      outros() {
        const flap = (side) => { const p = at(grp(at(box(0.3, 0.018, 0.48, m.wood, 0.006), side * -0.15, 0.009, 0)), side * 0.3, 0.06, 0); p.userData.side = side; return p; };
        const fl = [flap(-1), flap(1)];
        const cube = at(box(0.17, 0.17, 0.17, m.orange, 0.03), 0, -0.06, 0);
        const g = grp(at(box(0.6, 0.4, 0.48, m.wood, 0.02), 0, -0.14, 0), at(box(0.56, 0.012, 0.44, m.dark, 0.004), 0, 0.058, 0), at(box(0.11, 0.2, 0.012, m.bone, 0.004), 0, -0.04, 0.241), cube, ...fl);
        return out(g, [0.44, -0.62, 0], (t, a) => { fl.forEach((p) => { p.rotation.z = p.userData.side * -2.1 * a; }); cube.position.y = -0.06 + 0.26 * a; cube.rotation.y = t * 1.2 * a; cube.visible = a > 0.04; }, 1.12);
      },
    };
  }

  class ToolsStage extends Stage {
    constructor(el) {
      super(el);
      this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 4000);
      this.camera.position.z = 2000;
      const key = new THREE.DirectionalLight(0xffffff, 1.5);
      key.position.set(-0.6, 1, 0.9);
      this.scene.add(key);
      const kit = makeKit();
      this.items = [...el.querySelectorAll('[data-tool]')].filter((c) => kit[c.dataset.tool]).map((cell, i) => {
        const g = kit[cell.dataset.tool]();
        this.scene.add(g);
        const it = { cell, spot: cell.querySelector('.area__stage') || cell, g, h: 0, s: 0, hot: false, ph: i * 1.31, size: 0, x: 0, y: 0 };
        const on = () => { it.hot = true; this.dirty = true; }, off = () => { it.hot = false; this.dirty = true; };
        cell.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') on(); });
        cell.addEventListener('pointerleave', off);
        cell.addEventListener('focus', on);
        cell.addEventListener('blur', off);
        return it;
      });
      new MutationObserver(() => { this.dirty = true; }).observe(el, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    }
    onResize(w, h) {
      Object.assign(this.camera, { left: 0, right: w, top: 0, bottom: -h });
      this.camera.updateProjectionMatrix();
      const base = this.canvas.getBoundingClientRect();
      for (const it of this.items) {
        const r = it.spot.getBoundingClientRect();
        it.size = Math.min(r.width, r.height);
        it.x = r.left - base.left + r.width / 2;
        it.y = -(r.top - base.top + r.height / 2);
      }
    }
    update(t, dt) {
      for (const it of this.items) {
        const sel = it.cell.getAttribute('aria-pressed') === 'true' || it.cell.hasAttribute('data-on') ? 1 : 0;
        if (reduce) { it.h = it.hot ? 1 : 0; it.s = sel; } else { it.h = damp(it.h, it.hot ? 1 : 0, 9, dt); it.s = damp(it.s, sel, 7, dt); }
        const a = Math.max(it.h, it.s * 0.55);
        const [bx, by, bz] = it.g.userData.base;
        const tt = reduce ? 0 : t;
        it.g.rotation.set(bx + Math.sin(tt * 0.9 + it.ph) * 0.05 - a * 0.08, by + Math.sin(tt * 0.7 + it.ph) * 0.2 + a * 0.3 * Math.sin(tt * 1.9 + it.ph), bz);
        it.g.position.set(it.x, it.y + it.size * (0.02 + a * 0.06 + Math.sin(tt * 1.3 + it.ph) * 0.012), 0);
        it.g.scale.setScalar(it.size * 0.9 * it.g.userData.k * (1 + 0.1 * it.h + 0.06 * it.s));
        it.g.userData.act(reduce ? 0.4 : t, a, reduce ? 0 : dt);
      }
    }
  }

  // ── boot ────────────────────────────────────────────────────────────────
  if (rings.length && document.fonts && document.fonts.load) {
    await Promise.race([document.fonts.load('800 100px Bricolage'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  }
  const stages = [];
  for (const el of rings) { try { stages.push(new RingStage(el)); } catch (e) { console.warn('[70.30] ring off:', e); } }
  for (const el of toolsets) { try { stages.push(new ToolsStage(el)); } catch (e) { flat(el); console.warn('[70.30] tools off:', e); } }
  if (!stages.length) { flat(); return; }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);   // a quarter of a second at most, for a tab that was away
    last = now;
    for (const s of stages) s.tick(now / 1000, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // layout can move after fonts or images land; ask the tool grids to measure again
  window.addEventListener('load', () => stages.forEach((s) => { s.w = 0; s.needsResize = true; s.dirty = true; }));
  document.addEventListener('langchange', () => setTimeout(() => stages.forEach((s) => { s.w = 0; s.needsResize = true; s.dirty = true; }), 60));
}
