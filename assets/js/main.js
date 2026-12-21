(() => {
  'use strict';

  // Edit these once – they power the command palette (⌘K).
  const SITE = {
    email: 'mail@markushennig.com',
    github: 'https://github.com/mahennig',
    linkedin: 'https://www.linkedin.com/in/markus-hennig-80b301139',
    substack: 'https://substack.com/@markushennig',
  };

  const doc = document.documentElement;
  const root = doc.dataset.root || './';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgentData?.platform || navigator.platform || '');

  /* ---------- Theme ---------- */
  const systemLight = matchMedia('(prefers-color-scheme: light)');
  const systemTheme = () => (systemLight.matches ? 'light' : 'dark');
  function applyTheme(theme) {
    doc.dataset.theme = theme;
    document.dispatchEvent(new CustomEvent('themechange'));
  }
  // Only a choice that differs from the system is remembered, so switching back follows the system again.
  function toggleTheme() {
    const next = doc.dataset.theme === 'light' ? 'dark' : 'light';
    try {
      if (next === systemTheme()) localStorage.removeItem('theme');
      else localStorage.setItem('theme', next);
    } catch { /* storage unavailable */ }
    applyTheme(next);
  }
  function useSystemTheme() {
    try { localStorage.removeItem('theme'); } catch { /* storage unavailable */ }
    applyTheme(systemTheme());
  }
  systemLight.addEventListener('change', () => {
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch { /* storage unavailable */ }
    if (!saved) applyTheme(systemTheme());
  });
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => btn.addEventListener('click', toggleTheme));

  /* ---------- Toast ---------- */
  const toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.setAttribute('role', 'status');
  document.body.append(toastEl);
  let toastTimer;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(SITE.email);
      toast('Email copied to clipboard');
    } catch {
      location.href = `mailto:${SITE.email}`;
    }
  }

  /* ---------- Header state ---------- */
  const header = document.querySelector('.site-header');
  const progress = document.querySelector('.progress');
  function onScroll() {
    header?.classList.toggle('scrolled', scrollY > 8);
    if (progress) {
      const max = doc.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(scrollY / max, 1) : 0})`;
    }
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Hello, fellow source reader ---------- */
  console.log(
    '%c> whoami%c\nMarkus Hennig, secure by design.\n\nThree flags (MH{...}) are hidden on this site. One is in this page\'s source.\nThe other two live where crawlers and security researchers look first.\nFound all three? Mail them to ' + SITE.email + '.',
    'color:#d7ff3a;background:#0d0d0b;font:600 14px ui-monospace,monospace;padding:4px 8px;',
    'font:12px ui-monospace,monospace;'
  );

  /* ---------- Small details ---------- */
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  const portrait = document.querySelector('.portrait img');
  if (portrait) {
    const hide = () => { portrait.parentElement.hidden = true; };
    if (portrait.complete && !portrait.naturalWidth) hide();
    else portrait.addEventListener('error', hide);
  }

  const rotator = document.querySelector('.rotator');
  if (rotator && !reduceMotion) {
    const words = rotator.dataset.words.split(',');
    // One round, back to the first word, done in under 5 s (WCAG 2.2.2: no endless motion).
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      if (step === words.length) clearInterval(timer);
      rotator.classList.add('out');
      setTimeout(() => {
        rotator.textContent = words[step % words.length];
        rotator.classList.remove('out');
      }, 300);
    }, 1200);
  }

  /* ---------- Scroll reveal ---------- */
  const reveals = document.querySelectorAll('.reveal');
  document.querySelectorAll('.hero .reveal').forEach((el, i) => { el.style.transitionDelay = `${i * 90}ms`; });
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Interactive dot grid ---------- */
  const canvas = document.querySelector('.hero-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const GAP = 26;
    const RADIUS = 150;
    const pointer = { x: -1e4, y: -1e4 };
    let w = 0, h = 0, raf = 0, colors = {};

    const readColors = () => {
      const s = getComputedStyle(doc);
      colors = { dot: s.getPropertyValue('--dot').trim(), accent: s.getPropertyValue('--accent-line').trim() };
    };

    const draw = () => {
      raf = 0;
      ctx.clearRect(0, 0, w, h);
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const t = Math.max(0, 1 - Math.hypot(x - pointer.x, y - pointer.y) / RADIUS);
          ctx.globalAlpha = t > 0 ? 0.2 + t * 0.8 : 1;
          ctx.fillStyle = t > 0 ? colors.accent : colors.dot;
          ctx.beginPath();
          ctx.arc(x, y, 1.1 + t * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };

    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      schedule();
    };

    readColors();
    resize();
    new ResizeObserver(resize).observe(canvas);
    document.addEventListener('themechange', () => { readColors(); schedule(); });

    let visible = true;
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);

    if (!reduceMotion) {
      addEventListener('pointermove', (e) => {
        if (!visible) return;
        const r = canvas.getBoundingClientRect();
        pointer.x = e.clientX - r.left;
        pointer.y = e.clientY - r.top;
        schedule();
      }, { passive: true });
      document.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1e4; schedule(); });
    }
  }

  /* ---------- Travel map ---------- */
  const mapFigure = document.querySelector('[data-map-src]');
  if (mapFigure) {
    const view = mapFigure.querySelector('.travel-map-view');
    const controls = mapFigure.querySelector('.travel-map-controls');
    const load = async () => {
      try {
        const res = await fetch(mapFigure.dataset.mapSrc);
        if (!res.ok) return;
        const parsed = new DOMParser().parseFromString(await res.text(), 'image/svg+xml');
        const svg = parsed.documentElement;
        if (svg.nodeName !== 'svg') return;
        view.replaceChildren(document.importNode(svg, true));
        setupZoom(view.querySelector('svg'));
        setupTooltip();
      } catch { /* the country list below still works */ }
    };

    // Name, flag and year of the country under the pointer.
    function setupTooltip() {
      const tip = document.createElement('div');
      tip.className = 'map-tip';
      tip.hidden = true;
      const root = mapFigure.dataset.mapSrc.replace(/world\.svg$/, '');
      mapFigure.append(tip);
      let current = null;
      const show = (el, x, y) => {
        if (el !== current) {
          current = el;
          tip.replaceChildren();
          if (el.dataset.flag) {
            const img = document.createElement('img');
            img.src = `${root}flags/${el.dataset.flag}.svg`;
            img.alt = '';
            img.width = 20;
            img.height = 15;
            tip.append(img);
          }
          const name = document.createElement('strong');
          name.textContent = el.dataset.name;
          tip.append(name);
          if (el.dataset.year) {
            const year = document.createElement('span');
            year.className = 'mono';
            year.textContent = `since ${el.dataset.year}`;
            tip.append(year);
          }
          tip.classList.toggle('is-visited', el.matches('.is-visited'));
        }
        const box = mapFigure.getBoundingClientRect();
        tip.hidden = false;
        const left = Math.min(x - box.left + 14, box.width - tip.offsetWidth - 8);
        const top = y - box.top - tip.offsetHeight - 12;
        tip.style.translate = `${Math.max(8, left)}px ${top < 8 ? y - box.top + 18 : top}px`;
      };
      const hide = () => { current = null; tip.hidden = true; };
      view.addEventListener('pointermove', (e) => {
        if (view.classList.contains('is-dragging')) { hide(); return; }
        const el = e.target.closest('[data-name]');
        if (el) show(el, e.clientX, e.clientY); else hide();
      });
      view.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
      // Touch has no hover: a tap shows the country, a tap elsewhere hides it.
      view.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'mouse') return;
        const el = e.target.closest('[data-name]');
        if (el) show(el, e.clientX, e.clientY); else hide();
      });
    }

    function setupZoom(svg) {
      const [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
      let box = { x: 0, y: 0, w: W, h: H };
      const apply = () => {
        box.w = Math.min(W, Math.max(W / 8, box.w));
        box.h = box.w * (H / W);
        box.x = Math.min(W - box.w, Math.max(0, box.x));
        box.y = Math.min(H - box.h, Math.max(0, box.y));
        svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
        view.classList.toggle('is-zoomed', box.w < W);
        controls.querySelector('[data-map-zoom="in"]').disabled = box.w <= W / 8;
        controls.querySelector('[data-map-zoom="out"]').disabled = box.w >= W;
        controls.querySelector('[data-map-zoom="reset"]').disabled = box.w >= W;
      };
      const zoom = (factor) => {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        box.w *= factor;
        box.h = box.w * (H / W);
        box.x = cx - box.w / 2;
        box.y = cy - box.h / 2;
        apply();
      };
      controls.hidden = false;
      apply();
      controls.addEventListener('click', (e) => {
        const action = e.target.closest('[data-map-zoom]')?.dataset.mapZoom;
        if (action === 'in') zoom(0.6);
        else if (action === 'out') zoom(1 / 0.6);
        else if (action === 'reset') { box = { x: 0, y: 0, w: W, h: H }; apply(); }
      });

      let drag = null;
      view.addEventListener('pointerdown', (e) => {
        if (box.w >= W) return;
        drag = { x: e.clientX, y: e.clientY, bx: box.x, by: box.y, scale: box.w / view.clientWidth };
        view.setPointerCapture(e.pointerId);
        view.classList.add('is-dragging');
      });
      view.addEventListener('pointermove', (e) => {
        if (!drag) return;
        box.x = drag.bx - (e.clientX - drag.x) * drag.scale;
        box.y = drag.by - (e.clientY - drag.y) * drag.scale;
        apply();
      });
      const stop = () => { drag = null; view.classList.remove('is-dragging'); };
      view.addEventListener('pointerup', stop);
      view.addEventListener('pointercancel', stop);
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) { io.disconnect(); load(); }
      }, { rootMargin: '600px 0px' });
      io.observe(mapFigure);
    } else {
      load();
    }
  }

  /* ---------- Command palette ---------- */
  document.querySelectorAll('.kbd-mod').forEach((el) => { el.textContent = isMac ? '⌘' : 'Ctrl'; });
  // The accessible name has to contain the visible text, here the shortcut keys.
  document.querySelectorAll('[data-palette-open] .kbd-keys').forEach((keys) => {
    if (keys.offsetParent) keys.parentElement.setAttribute('aria-label', `${[...keys.querySelectorAll('kbd')].map((k) => k.textContent).join(' ')}, open command menu`);
  });

  const go = (url) => { location.href = url; };
  const openExternal = (url) => { window.open(url, '_blank', 'noopener,noreferrer'); };

  const commands = [
    { group: 'Navigate', label: 'Home', run: () => go(root) },
    { group: 'Navigate', label: 'Projects', run: () => go(`${root}#projects`) },
    { group: 'Navigate', label: 'Writing', run: () => go(`${root}blog/`) },
    { group: 'Navigate', label: 'About', run: () => go(`${root}#about`) },
    { group: 'Read', label: 'A subscription filter let a researcher watch Gemini chat titles', run: () => go(`${root}blog/subscription-filter-gemini-chat-titles/`) },
    { group: 'Read', label: 'Check what a repository runs before your agent opens it', run: () => go(`${root}blog/agent-config-files-run-code/`) },
    { group: 'Read', label: 'AI now works both sides of the break-in', run: () => go(`${root}blog/ai-works-both-sides-of-the-break-in/`) },
    { group: 'Read', label: 'The NSA\'s post-quantum warning, explained', run: () => go(`${root}blog/nsa-post-quantum-warning-explained/`) },
    { group: 'Read', label: 'A checkup for your own website, with a script that can fail', run: () => go(`${root}blog/website-checkup-script-that-can-fail/`) },
    { group: 'Read', label: 'OPTIMJACK: that third-party script is your code', run: () => go(`${root}blog/optimjack-third-party-script-is-your-code/`) },
    { group: 'Read', label: 'Automate the response, not the alert', run: () => go(`${root}blog/automate-the-response-not-the-alert/`) },
    { group: 'Read', label: 'October 2026: AI changed the clock', run: () => go(`${root}blog/ai-compressed-the-clock-october-2026/`) },
    { group: 'Elsewhere', label: 'GitHub', hint: '↗', run: () => openExternal(SITE.github) },
    { group: 'Elsewhere', label: 'LinkedIn', hint: '↗', run: () => openExternal(SITE.linkedin) },
    { group: 'Elsewhere', label: 'Substack', hint: '↗', run: () => openExternal(SITE.substack) },
    { group: 'Elsewhere', label: 'Source code of this site', hint: '↗', run: () => openExternal(`${SITE.github}/site`) },
    { group: 'Actions', label: 'Copy email address', run: copyEmail },
    { group: 'Actions', label: 'Send an email', run: () => go(`mailto:${SITE.email}`) },
    { group: 'Actions', label: 'Toggle light / dark theme', run: toggleTheme },
    { group: 'Actions', label: 'Use system theme', run: useSystemTheme },
  ];

  const dialog = document.createElement('dialog');
  dialog.className = 'palette';
  dialog.setAttribute('aria-label', 'Command menu');

  const input = document.createElement('input');
  input.className = 'palette-input';
  input.type = 'text';
  input.placeholder = 'Type a command or search…';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'palette-list');
  input.setAttribute('aria-label', 'Search commands');

  const list = document.createElement('ul');
  list.className = 'palette-list';
  list.id = 'palette-list';
  list.setAttribute('role', 'listbox');

  const foot = document.createElement('p');
  foot.className = 'palette-foot mono';
  foot.textContent = '↑↓ navigate · ↵ select · esc close';

  dialog.append(input, list, foot);
  document.body.append(dialog);

  let filtered = commands;
  let active = 0;

  function setActive(index) {
    const items = list.querySelectorAll('.palette-item');
    if (!items.length) return;
    active = (index + items.length) % items.length;
    items.forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
    items[active].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', items[active].id);
  }

  function render() {
    const q = input.value.trim().toLowerCase();
    filtered = commands.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(q));
    list.replaceChildren();
    let lastGroup = '';
    filtered.forEach((cmd, i) => {
      if (cmd.group !== lastGroup) {
        const g = document.createElement('li');
        g.className = 'palette-group';
        g.setAttribute('role', 'presentation');
        g.textContent = cmd.group;
        list.append(g);
        lastGroup = cmd.group;
      }
      const li = document.createElement('li');
      li.className = 'palette-item';
      li.id = `palette-item-${i}`;
      li.setAttribute('role', 'option');
      const label = document.createElement('span');
      label.textContent = cmd.label;
      li.append(label);
      if (cmd.hint) {
        const hint = document.createElement('span');
        hint.className = 'palette-hint';
        hint.textContent = cmd.hint;
        li.append(hint);
      }
      li.addEventListener('click', () => run(i));
      li.addEventListener('pointermove', () => { if (active !== i) setActive(i); });
      list.append(li);
    });
    if (!filtered.length) {
      const empty = document.createElement('li');
      empty.className = 'palette-empty';
      empty.textContent = 'No results';
      list.append(empty);
      input.removeAttribute('aria-activedescendant');
    }
    setActive(0);
  }

  function run(index) {
    const cmd = filtered[index];
    if (!cmd) return;
    dialog.close();
    cmd.run();
  }

  function openPalette() {
    if (dialog.open) return;
    input.value = '';
    render();
    dialog.showModal();
    input.focus();
  }

  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(active); }
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.querySelectorAll('[data-palette-open]').forEach((btn) => btn.addEventListener('click', openPalette));

  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dialog.open ? dialog.close() : openPalette();
    }
  });
})();
