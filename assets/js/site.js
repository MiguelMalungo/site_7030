// 70.30 — page behaviour shared by every page: language, nav, reveals, ring legend,
// price calculator, work-area picker, the steps with their pictures and the poster-size type.
// The 3D lives in gl.js and only reads the state this file writes to the DOM.
(function () {
  'use strict';
  const D = document, H = D.documentElement;
  const LANGS = ['pt', 'en', 'sv'];
  const LOCALE = { pt: 'pt-PT', en: 'en-IE', sv: 'sv-SE' };
  const dict = window.I18N || { pt: {}, en: {}, sv: {} };
  const CAT = window.CATALOGUE || [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lang = 'pt';

  // ── language ────────────────────────────────────────────────────────────
  // Portuguese is the markup. English and Swedish come from i18n.js, by key.
  const T = (k) => (dict[lang] && dict[lang][k] != null ? dict[lang][k] : dict.pt && dict.pt[k] != null ? dict.pt[k] : k);
  const li = () => LANGS.indexOf(lang);
  // Catalogue prices are in euros. Swedish shows kronor, in whole kronor, at a fixed rate (mid-market, December 2026).
  const SEK_PER_EUR = 11.25;
  const sek = () => lang === 'sv';
  const shown = (eur) => (sek() ? Math.round(eur * SEK_PER_EUR) : eur);   // a market price in the currency shown
  const money = (v) => new Intl.NumberFormat(LOCALE[lang], sek()
    ? { style: 'currency', currency: 'SEK', maximumFractionDigits: 0 }
    : { style: 'currency', currency: 'EUR' }).format(v);
  const html0 = new Map(), attr0 = new Map();
  const pairs = (el) => el.dataset.i18nAttr.split(',').map((p) => p.split(':').map((s) => s.trim()));

  function applyLang(next, save) {
    lang = LANGS.includes(next) ? next : 'pt';
    H.lang = lang;
    H.dataset.lang = lang;
    D.querySelectorAll('[data-i18n]').forEach((el) => {
      if (!html0.has(el)) html0.set(el, el.innerHTML);
      const v = lang === 'pt' ? html0.get(el) : dict[lang] && dict[lang][el.dataset.i18n];
      if (v != null) el.innerHTML = v;
    });
    D.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      if (!attr0.has(el)) attr0.set(el, Object.fromEntries(pairs(el).map(([a]) => [a, el.getAttribute(a)])));
      pairs(el).forEach(([a, k]) => {
        const v = lang === 'pt' ? attr0.get(el)[a] : dict[lang] && dict[lang][k];
        if (v != null) el.setAttribute(a, v);
      });
    });
    D.querySelectorAll('[data-area]').forEach((el) => {
      const c = CAT.find((x) => x.id === el.dataset.area);
      if (c) el.textContent = c.n[li()];
    });
    D.querySelectorAll('.lang [data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    if (save) { try { localStorage.setItem('7030-lang', lang); } catch (e) { /* private mode */ } }
    H.classList.remove('i18n-wait'); // set in each page's head while a saved English or Swedish choice waits for this
    D.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  }
  window.setLang = (l) => applyLang(l, true);
  window.getLang = () => lang;
  D.querySelectorAll('.lang [data-lang]').forEach((b) => b.addEventListener('click', () => applyLang(b.dataset.lang, true)));

  function duration(code) {
    if (code === 'x') return T('dur.x');
    const [a, b] = code.slice(1).split('-').map(Number);
    const n = b ? a + ' ' + T('dur.to') + ' ' + b : String(a);
    const many = (b || a) !== 1;
    if (code[0] === 's') return n + ' ' + T(many ? 'dur.hn' : 'dur.h1') + ' ' + T('dur.s');
    if (code[0] === 'm') return n + ' ' + T('dur.mn');
    if (code[0] === 'd') return n + ' ' + T(many ? 'dur.dn' : 'dur.d1');
    return n + ' ' + T(many ? 'dur.hn' : 'dur.h1');
  }
  // the split itself: 70% to the mentor, the rest to the apprentice
  // p is in the currency shown: cents for euros, whole kronor for SEK
  const split = (p) => {
    if (sek()) { const m = Math.round(p * 0.7); return [m, p - m]; }
    const m = Math.round(p * 70) / 100; return [m, Math.round((p - m) * 100) / 100];
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  // ── nav ─────────────────────────────────────────────────────────────────
  const mark = D.createElement('div');
  mark.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:40px;pointer-events:none';
  D.body.prepend(mark);
  new IntersectionObserver(([e]) => H.classList.toggle('scrolled', !e.isIntersecting)).observe(mark);

  const toggle = D.querySelector('.nav__toggle'), menu = D.getElementById('menu');
  if (toggle && menu) {
    const setMenu = (open) => {
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      H.classList.toggle('menu-open', open);
    };
    toggle.addEventListener('click', () => setMenu(menu.hidden));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); } });
    matchMedia('(min-width: 1081px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  // ── join: the two parts of a split meet when it comes into view ─────────
  const joins = D.querySelectorAll('[data-join]');
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    joins.forEach((el) => io.observe(el));
  } else joins.forEach((el) => el.classList.add('is-in'));

  // ── ring legend: buttons and ring share one state, data-focus on the ring ─
  D.querySelectorAll('[data-legend]').forEach((lg) => {
    const ring = D.getElementById(lg.dataset.legend);
    if (!ring) return;
    const say = lg.querySelector('[data-say]'), btns = [...lg.querySelectorAll('[data-share]')];
    const set = (f) => {
      ring.dataset.focus = f;
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.share === f)));
      if (say) say.textContent = T('say.' + (f || '0'));
      ring.dispatchEvent(new CustomEvent('ring:set'));
    };
    const flip = (f) => set(ring.dataset.focus === f ? '' : f);
    btns.forEach((b) => b.addEventListener('click', () => flip(b.dataset.share)));
    // pointing at a button, or tabbing to it, already tugs its piece (gl.js reads data-hover)
    btns.forEach((b) => {
      const tug = (on) => {
        if (on) ring.dataset.hover = b.dataset.share; else if (ring.dataset.hover === b.dataset.share) delete ring.dataset.hover;
        ring.dispatchEvent(new CustomEvent('ring:set'));
      };
      b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') tug(true); });
      b.addEventListener('pointerleave', () => tug(false));
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) tug(true); });
      b.addEventListener('blur', () => tug(false));
    });
    ring.addEventListener('ring:pick', (e) => flip(e.detail));
    D.addEventListener('langchange', () => set(ring.dataset.focus || ''));
  });
  // a ring that starts apart (404): one button slots the piece back in
  D.querySelectorAll('[data-join-ring]').forEach((b) => b.addEventListener('click', () => {
    const ring = D.getElementById(b.dataset.joinRing);
    if (!ring) return;
    ring.dataset.focus = ring.dataset.focus === 'join' ? '' : 'join';
    b.setAttribute('aria-pressed', String(ring.dataset.focus === 'join'));
    ring.dispatchEvent(new CustomEvent('ring:set'));
  }));

  // the ring that closes a page arrives apart; its piece seats itself once the ring is in view (gl.js reads data-docked)
  D.querySelectorAll('[data-dock]').forEach((ring) => {
    const dock = () => { ring.dataset.docked = '1'; ring.dispatchEvent(new CustomEvent('ring:set')); };
    ring.addEventListener('ring:pick', (e) => {
      ring.dataset.focus = ring.dataset.focus === e.detail ? '' : e.detail;
      ring.dispatchEvent(new CustomEvent('ring:set'));
    });
    if (reduce || !('IntersectionObserver' in window)) { dock(); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setTimeout(dock, 420);   // long enough to see it apart first
    }, { threshold: 0.6 });
    io.observe(ring);
  });

  // ── poster-size type: a line exactly as wide as the grid, and the name in the footer ─
  // The stylesheet sizes both from one number, the text's width in ems. This measures that number for the language and the font in use.
  const posters = [...D.querySelectorAll('.poster')], mark30 = D.querySelector('.foot__mark span + span');
  const ems = (el) => {
    const size = parseFloat(getComputedStyle(el).fontSize), r = D.createRange();
    r.selectNodeContents(el);
    const w = r.getBoundingClientRect().width;
    return size && w ? w / size : 0;
  };
  // both are set in the display cut at every size (see site.css), so their width in ems does not change with the screen: one measure per language
  const settle = (el, host, name) => { for (let i = 0; i < 2; i++) { const v = ems(el); if (v) host.style.setProperty(name, v.toFixed(4)); } };
  const fit = () => {
    posters.forEach((p) => settle(p.querySelector('.poster__a'), p, '--fit'));
    if (mark30) settle(mark30, mark30.parentElement, '--w30');
  };
  if (posters.length || mark30) {
    D.addEventListener('langchange', fit);
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(fit);
  }

  // ── price calculator ────────────────────────────────────────────────────
  // shortcuts are real catalogue entries: [area id, index of the service]
  const PICKS = [['mecanica', 4], ['canalizacao', 0], ['eletricidade', 1], ['manutencao', 1], ['pintura', 0], ['pintura', 2]];   // six, from the cheapest to the dearest: two full rows
  D.querySelectorAll('[data-calc]').forEach((calc) => {
    const range = calc.querySelector('input[type="range"]'), out = calc.querySelector('output');
    const a70 = calc.querySelector('[data-amt70]'), a30 = calc.querySelector('[data-amt30]'), chips = calc.querySelector('[data-chips]');
    let price = parseFloat(calc.dataset.calc) || 49.9;
    const render = () => {
      const [m, a] = split(shown(price));
      out.textContent = money(shown(price)); a70.textContent = money(m); a30.textContent = money(a);
      range.setAttribute('aria-valuetext', money(shown(price)));
      if (chips) chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(parseFloat(b.dataset.price) - price) < 0.005)));
    };
    const build = () => {
      if (!chips) return;
      chips.innerHTML = '';
      PICKS.forEach(([id, i]) => {
        const c = CAT.find((x) => x.id === id);
        if (!c || !c.s[i]) return;
        const b = D.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.dataset.price = c.s[i][3]; b.textContent = c.s[i][li()];
        b.addEventListener('click', () => { price = c.s[i][3]; range.value = Math.round(price); render(); });
        chips.appendChild(b);
      });
    };
    range.addEventListener('input', () => { price = parseFloat(range.value); render(); });
    D.addEventListener('langchange', () => { build(); render(); });
  });

  // ── work areas: twelve tools on the left, the chosen area's services on the right ─
  const areas = D.querySelector('[data-areas]'), panel = D.querySelector('[data-panel]');
  if (areas && panel && CAT.length) {
    const cells = [...areas.querySelectorAll('.area')];
    const stacked = matchMedia('(max-width: 1080px)');
    const cat = (id) => CAT.find((c) => c.id === id);
    const from = (c) => Math.min(...c.s.map((s) => s[3]));
    let cur = null, idx = 0;
    const paintCells = () => cells.forEach((b) => {
      const c = cat(b.dataset.tool);
      if (!c) return;
      b.querySelector('.area__name').textContent = c.n[li()];
      b.querySelector('.area__from').textContent = T('from') + ' ' + money(split(shown(from(c)))[0]);   // what the resident pays
    });
    const paintSplit = () => {
      const [m, a] = split(shown(cat(cur).s[idx][3]));
      panel.querySelector('[data-m]').textContent = money(m);
      panel.querySelector('[data-a]').textContent = money(a);
    };
    const paintPanel = () => {
      const c = cat(cur);
      if (!c) return;
      panel.innerHTML =
        '<h2>' + esc(c.n[li()]) + '</h2>' +
        '<p class="panel__desc">' + esc(c.d[li()]) + '</p>' +
        '<div class="svc" role="radiogroup" aria-label="' + esc(T('panel.services') + ': ' + c.n[li()]) + '">' +
        c.s.map((s, i) =>
          '<label><input type="radio" name="svc" value="' + i + '"' + (i === idx ? ' checked' : '') + '>' +
          '<span class="svc__name">' + esc(s[li()]) + '</span><span class="svc__price">' + money(split(shown(s[3]))[0]) + '<span class="svc__mkt">' + esc(T('market')) + ' ' + money(shown(s[3])) + '</span></span>' +
          '<span class="svc__dur">' + esc(duration(s[4])) + '</span></label>').join('') +
        '</div>' +
        '<div class="mini"><div><span>70% ' + esc(T('who.mentor').toLowerCase()) + '</span><b data-m></b></div>' +
        '<div><span>30% ' + esc(T('who.apprentice').toLowerCase()) + '</span><b data-a></b></div></div>' +
        '<a class="btn btn--block" href="acesso.html#register-client"><span class="btn__label">' + esc(T('panel.book')) + '</span>' +
        '<span class="btn__go" aria-hidden="true">' + ARROW + '</span></a>' +
        '<p class="small soft">' + esc(T('panel.note')) + '</p>';
      paintSplit();
    };
    const select = (id, reveal) => {
      if (!cat(id)) return;
      cur = id; idx = 0;
      cells.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
      paintPanel();
      // when the panel sits below the grid, bring it into view once the tool has answered
      if (reveal && stacked.matches) setTimeout(() => panel.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), 340);
    };
    const fromHash = () => { const m = location.hash.match(/^#area-([a-z]+)$/); return m && cat(m[1]) ? m[1] : null; };
    cells.forEach((b) => b.addEventListener('click', () => select(b.dataset.tool, true)));
    panel.addEventListener('change', (e) => { if (e.target.name === 'svc') { idx = +e.target.value; paintSplit(); } });
    D.addEventListener('langchange', () => { paintCells(); paintPanel(); });
    window.addEventListener('hashchange', () => { const h = fromHash(); if (h) select(h, false); });
    cur = fromHash() || cells[0].dataset.tool;
    cells.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === cur)));
  }

  // ── steps: each step shows its picture; on small screens the picture sits under the open step ─
  D.querySelectorAll('[data-steps]').forEach((root) => {
    const btns = [...root.querySelectorAll('.step')], shots = [...root.querySelectorAll('[data-shot]')];
    const stage = root.querySelector('[data-stage]'), small = matchMedia('(max-width: 900px)');
    let cur = 0;
    const place = () => {
      if (!stage) return;
      const home = small.matches ? btns[cur].parentElement : root;
      if (stage.parentElement !== home) home.appendChild(stage);
    };
    const go = (i) => {
      cur = i;
      btns.forEach((b, j) => { b.classList.toggle('is-active', j === i); b.setAttribute('aria-pressed', String(j === i)); });
      shots.forEach((s, j) => s.classList.toggle('is-active', j === i));
      place();
    };
    btns.forEach((b, i) => {
      b.addEventListener('click', () => go(i));
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !small.matches) go(i); });
      b.addEventListener('focus', () => { if (!small.matches) go(i); });
    });
    small.addEventListener('change', place);
    go(0);
  });

  // ── boot ────────────────────────────────────────────────────────────────
  let saved = null;
  try { saved = localStorage.getItem('7030-lang'); } catch (e) { /* private mode */ }
  applyLang(saved || 'pt', false);
})();
