// ACE Trockner als eigene Karte im Dashboard von Fluidd und Mainsail.
// Wird per <script src="ace-panel.js" defer></script> in die index.html geladen.
// Position: ueber das Menue im Kartenkopf waehlbar, gespeichert in der Moonraker-Datenbank
// (Namespace "ace_dryer", getrennt fuer Mainsail und Fluidd), gilt damit fuer alle Geraete.
(function () {
  const ID = 'ace-dryer-card';
  const KEY = 'aceDryerCollapsed';
  const TITLE = 'ACE Trockner';
  const DB_NS = 'ace_dryer';
  const ICON = 'M12,3.25C12,3.25 6,10 6,14C6,17.32 8.69,20 12,20A6,6 0 0,0 18,14C18,10 12,3.25 12,3.25M14.47,9.97L15.53,11.03L9.53,17.03L8.47,15.97M9.75,10A1.25,1.25 0 0,1 11,11.25A1.25,1.25 0 0,1 9.75,12.5A1.25,1.25 0 0,1 8.5,11.25A1.25,1.25 0 0,1 9.75,10M14.25,14.5A1.25,1.25 0 0,1 15.5,15.75A1.25,1.25 0 0,1 14.25,17A1.25,1.25 0 0,1 13,15.75A1.25,1.25 0 0,1 14.25,14.5Z';
  const CHEVRON_UP = 'M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z';
  const CHEVRON_DOWN = 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z';
  const MOVE = 'M9,3L5,7H8V14H10V7H13M16,17V10H14V17H11L15,21L19,17H16Z';

  let collapsed = false;
  try { collapsed = localStorage.getItem(KEY) === '1'; } catch (e) {}

  const svg = (d, size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-hidden="true" class="v-icon__svg" style="width:${size}px;height:${size}px"><path d="${d}"></path></svg>`;
  const isMainsail = () => !!document.querySelector('.panel-toolbar');
  const ui = () => (isMainsail() ? 'mainsail' : 'fluidd');
  const iframeHtml = `<iframe title="${TITLE}" scrolling="no"
      style="display:block;width:100%;height:220px;border:0;background:transparent"></iframe>`;

  // Inhalt als Text holen und einsetzen statt per src: Ueber HTTPS beantwortet der Service Worker
  // von Fluidd/Mainsail jeden Seitenaufruf (auch im iframe) mit der eigenen Startseite.
  async function fillFrame(root) {
    const f = root.querySelector('iframe');
    let html = '';
    try {
      const r = await fetch('ace-dryer.html', { cache: 'no-cache' });
      if (r.ok) html = await r.text();
    } catch (e) {}
    f.srcdoc = html.includes('id="units"') ? html
      : '<p style="font:14px sans-serif;color:#e57373">ACE-Karte konnte nicht geladen werden. Seite neu laden.</p>';
  }

  // ---------- Position: speichern / laden ----------
  // ---------- Anfragen mit Fluidd-Anmeldung ----------
  // Im Heimnetz antwortet Moonraker ohne Anmeldung. Von aussen kommt 401; dann wird die
  // Anmeldung mitgeschickt, die Fluidd im Browser abgelegt hat (user-token-*, refresh-token-*).
  // Eigener Kopf X-Access-Token, damit ein Passwortschutz im Proxy (Basic Auth) erhalten bleibt.
  let token = null;
  const jwtValid = t => {
    try {
      const b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(b)).exp * 1000 > Date.now() + 5000;
    } catch (e) { return false; }
  };
  async function findToken(rejected) {
    const keys = Object.keys(localStorage);
    for (const k of keys.filter(k => k.startsWith('user-token-'))) {
      const t = localStorage.getItem(k);
      if (t !== rejected && jwtValid(t)) return t;
    }
    for (const k of keys.filter(k => k.startsWith('refresh-token-'))) {
      const rt = localStorage.getItem(k);
      if (!jwtValid(rt)) continue;
      const r = await fetch('/access/refresh_jwt', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: rt })
      });
      const t = r.ok ? (await r.json()).result.token : null;
      if (t) { localStorage.setItem(k.replace('refresh-', 'user-'), t); return t; }
    }
    return null;
  }
  async function aceFetch(url, opt = {}) {
    const send = () => fetch(url, token
      ? { ...opt, headers: { ...(opt.headers || {}), 'X-Access-Token': token } } : opt);
    if (token && !jwtValid(token)) token = null;
    const r = await send();
    // 401 mit WWW-Authenticate stammt vom Proxy, nicht von Moonraker
    if (r.status !== 401 || r.headers.get('WWW-Authenticate')) return r;
    try { token = await findToken(token); } catch (e) { token = null; }
    return token ? send() : r;
  }
  window.aceFetch = aceFetch;   // wird auch von ace-dryer.html benutzt

  // pos = { after: '<panel-id>' } | { top: <Spaltennummer ab 1> } | null (Standard)
  let pos = null;
  const cacheKey = () => 'aceDryerPos.' + ui();
  try { pos = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); } catch (e) {}

  async function loadPos() {
    try {
      const r = await aceFetch(`/server/database/item?namespace=${DB_NS}&key=position_${ui()}`, { cache: 'no-store' });
      const v = r.ok ? (await r.json()).result.value : null;
      setPosLocal(v && (v.after || v.top) ? v : null);
    } catch (e) {}
  }
  function setPosLocal(p) {
    pos = p;
    try { localStorage.setItem(cacheKey(), JSON.stringify(p)); } catch (e) {}
    ensure();
  }
  async function savePos(p) {
    setPosLocal(p);
    try {
      if (p) {
        await aceFetch('/server/database/item', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ namespace: DB_NS, key: 'position_' + ui(), value: p })
        });
      } else {
        await aceFetch(`/server/database/item?namespace=${DB_NS}&key=position_${ui()}`, { method: 'DELETE' });
      }
    } catch (e) {}
  }

  // ---------- Dashboard-Struktur lesen ----------
  // Liefert Spalten mit ihren Panels: [{ el, units: [{ el, id, title }] }]
  // Panels, deren Titel sich mit dem Druckerzustand aendert, bekommen einen festen Namen
  const FIXED_NAMES = { 'printer-status-card': 'Status', 'status-panel': 'Status' };
  const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function fluiddId(el) {
    for (let v = el.__vue__, i = 0; v && i < 6; v = v.$parent, i++) {
      const k = v.$vnode && v.$vnode.key;
      if (typeof k === 'string' && k.endsWith('-card')) return k;
    }
    return null;
  }
  function columns() {
    if (isMainsail()) {
      const cols = [];
      document.querySelectorAll('.panel:not([id^="ace-dryer"])').forEach(p => {
        if (p.parentElement.closest('.panel')) return;          // verschachtelt
        let unit = p;
        while (unit.parentElement && !unit.parentElement.classList.contains('col')) unit = unit.parentElement;
        const col = unit.parentElement;
        if (!col) return;
        let c = cols.find(x => x.el === col);
        if (!c) cols.push(c = { el: col, units: [] });
        const id = [...p.classList].find(n => n.endsWith('-panel') && n !== 'ace-dryer-panel') || '';
        const title = FIXED_NAMES[id] || p.querySelector('.v-toolbar__title .subheading, .v-toolbar__title')?.textContent.trim() || id;
        if (!c.units.some(u => u.el === unit)) c.units.push({ el: unit, id, title });
      });
      // DOM-Reihenfolge
      cols.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      cols.forEach(c => c.units.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)));
      return cols;
    }
    return [...document.querySelectorAll('.app-draggable')].map(list => ({
      el: list,
      units: [...list.children].filter(n => !n.id.startsWith('ace-dryer')).map(n => {
        const id = fluiddId(n) || '';
        const title = n.querySelector('.card-heading .font-weight-light')?.textContent.trim() || FIXED_NAMES[id] || id;
        return { el: n, id, title };
      })
    }));
  }

  // Ziel: { parent, after: Element|null } (after=null => ganz oben)
  function target(cols) {
    if (!cols.length) return null;
    if (pos && pos.after) {
      for (const c of cols) {
        const u = c.units.find(x => x.id === pos.after);
        if (u) return { parent: u.el.parentElement, after: u.el };
      }
    }
    if (pos && pos.top) {
      const c = cols[Math.min(pos.top, cols.length) - 1];
      return { parent: c.el, after: null };
    }
    // Standard: unter MMU, sonst unter Status, sonst oben in Spalte 1
    for (const id of ['mmu-panel', 'mmu-card', 'status-panel', 'printer-status-card']) {
      for (const c of cols) {
        const u = c.units.find(x => x.id === id);
        if (u) return { parent: u.el.parentElement, after: u.el };
      }
    }
    return { parent: cols[0].el, after: null };
  }

  // ---------- Positions-Menue ----------
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu(btn) {
    if (menu) return closeMenu();
    const cols = columns();
    const ci = cols.findIndex(c => c.el === card.parentElement);
    const before = ci < 0 ? [] : [...card.parentElement.children].filter(n => n !== card && cols[ci].units.some(u => u.el === n) && (n.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING));
    const after = ci < 0 ? [] : cols[ci].units.filter(u => !before.includes(u.el));
    const unitOf = el => cols[ci].units.find(u => u.el === el);

    const up = () => {
      if (before.length >= 2) return { after: unitOf(before[before.length - 2]).id };
      if (before.length === 1) return { top: ci + 1 };
      if (ci > 0) { const p = cols[ci - 1].units; return p.length ? { after: p[p.length - 1].id } : { top: ci }; }
      return null;
    };
    const down = () => {
      if (after.length) return { after: after[0].id };
      if (ci >= 0 && ci < cols.length - 1) return { top: ci + 2 };
      return null;
    };

    let opts = '';
    cols.forEach((c, i) => {
      opts += `<optgroup label="Spalte ${i + 1}"><option value="top:${i + 1}">ganz oben</option>`;
      c.units.forEach(u => { if (u.id) opts += `<option value="after:${u.id}">unter „${escHtml(u.title)}“</option>`; });
      opts += '</optgroup>';
    });

    menu = document.createElement('div');
    menu.className = 'ace-pos-menu';
    menu.innerHTML = `
      <style>
        .ace-pos-menu{position:fixed;z-index:10000;background:#2a2a2a;color:#e8e8e8;border:1px solid #444;border-radius:6px;
          padding:10px;box-shadow:0 6px 20px #0008;font:13px system-ui,sans-serif;width:250px}
        .ace-pos-menu .r{display:flex;gap:6px;margin-bottom:8px}
        .ace-pos-menu button{flex:1;background:#3a3a3a;color:#e8e8e8;border:0;border-radius:4px;padding:6px;cursor:pointer;font:inherit}
        .ace-pos-menu button:hover:not(:disabled){background:#4a4a4a}
        .ace-pos-menu button:disabled{opacity:.4;cursor:default}
        .ace-pos-menu select{width:100%;background:#1e1e1e;color:#e8e8e8;border:1px solid #444;border-radius:4px;padding:5px;font:inherit;margin-bottom:8px}
        .ace-pos-menu .l{color:#9a9a9a;font-size:11px;margin-bottom:3px}
        .ace-pos-menu .reset{background:none;color:#64b5f6;padding:2px;flex:none}
      </style>
      <div class="l">Karte verschieben</div>
      <div class="r"><button class="up">▲ Nach oben</button><button class="down">▼ Nach unten</button></div>
      <div class="l">oder Platz wählen</div>
      <select class="pick"><option value="">– Position wählen –</option>${opts}</select>
      <div class="r" style="margin:0;justify-content:space-between;align-items:center">
        <span class="l" style="margin:0">gilt für alle Geräte</span><button class="reset">Standard</button>
      </div>`;
    document.body.appendChild(menu);
    const r = btn.getBoundingClientRect();
    menu.style.top = Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8) + 'px';
    menu.style.left = Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + 'px';

    const bUp = menu.querySelector('.up'), bDown = menu.querySelector('.down');
    const u = up(), d = down();
    bUp.disabled = !u; bDown.disabled = !d;
    bUp.onclick = () => { savePos(u); closeMenu(); };
    bDown.onclick = () => { savePos(d); closeMenu(); };
    menu.querySelector('.pick').onchange = ev => {
      const [k, v] = ev.target.value.split(':');
      if (k) savePos(k === 'top' ? { top: Number(v) } : { after: v });
      closeMenu();
    };
    menu.querySelector('.reset').onclick = () => { savePos(null); closeMenu(); };
    menu.addEventListener('click', ev => ev.stopPropagation());
  }
  document.addEventListener('click', closeMenu);
  window.addEventListener('resize', closeMenu);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeMenu(); });

  function moveButton(cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.title = 'Position der Karte';
    b.innerHTML = `<span class="v-btn__content"><span class="v-icon notranslate theme--dark">${svg(MOVE, 20)}</span></span>`;
    b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openMenu(b); });
    return b;
  }

  // ---------- Ein-/Ausklappen ----------
  function wireToggle(card, btn, iconEl) {
    const body = card.querySelector('.ace-body');
    const apply = () => {
      body.style.display = collapsed ? 'none' : '';
      iconEl.style.transition = 'transform .2s';
      iconEl.style.transform = collapsed ? 'rotate(180deg)' : '';
    };
    btn.addEventListener('click', ev => {
      ev.preventDefault(); ev.stopPropagation();
      collapsed = !collapsed;
      try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch (e) {}
      apply();
    });
    apply();
  }

  // ---------- Fluidd ----------
  function buildFluidd() {
    const card = document.createElement('div');
    card.id = ID;
    card.className = 'mb-2 mb-md-4 v-card v-sheet theme--dark rounded-md collapsable-card';
    card.innerHTML = `
      <div class="v-card__title collapsable-card-title card-heading">
        <div class="row flex-nowrap no-gutters">
          <div class="text-no-wrap col align-self-center">
            <span class="v-icon notranslate v-icon--left theme--dark">${svg(ICON, 24)}</span><span class="font-weight-light">${TITLE}</span>
          </div>
          <div class="col col-auto align-self-center ace-buttons">
            <button type="button" class="ace-toggle v-btn v-btn--icon v-btn--round theme--dark v-size--small" title="Ein-/Ausklappen">
              <span class="v-btn__content"><span class="v-icon notranslate theme--dark">${svg(CHEVRON_UP, 24)}</span></span>
            </button>
          </div>
        </div>
      </div>
      <div class="ace-body">${iframeHtml}</div>`;
    const box = card.querySelector('.ace-buttons');
    box.insertBefore(moveButton('ace-move v-btn v-btn--icon v-btn--round theme--dark v-size--small'), box.firstChild);
    wireToggle(card, card.querySelector('.ace-toggle'), card.querySelector('.ace-toggle .v-icon'));
    return card;
  }

  // ---------- Mainsail ----------
  function buildMainsail() {
    // Kopf einer vorhandenen Karte klonen, damit Mainsails Stile greifen
    const src = document.querySelector('.panel:not([id^="ace-dryer"]) > header.panel-toolbar');
    if (!src) return null;
    const card = document.createElement('div');
    card.id = ID;
    const ref = src.parentElement;
    for (const a of ref.attributes) if (a.name.startsWith('data-v-')) card.setAttribute(a.name, '');
    card.className = 'v-card v-sheet theme--dark panel ace-dryer-panel mb-3 mb-md-6';
    const head = src.cloneNode(true);
    const titleEl = head.querySelector('.v-toolbar__title');
    titleEl.querySelectorAll('.v-icon').forEach((ic, i) => { if (i === 0) ic.innerHTML = svg(ICON, 24); else ic.remove(); });
    const sub = titleEl.querySelector('.subheading') || titleEl.lastElementChild;
    sub.textContent = TITLE;
    titleEl.querySelectorAll(':scope > :not(.v-icon):not(.subheading)').forEach(n => { if (n !== sub) n.remove(); });
    const items = head.querySelector('.v-toolbar__items');
    let btn = head.querySelector('.btn-collapsible');
    if (items) {
      [...items.children].forEach(n => { if (n !== btn) n.remove(); });
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-collapsible v-btn v-btn--icon v-btn--round theme--dark v-size--default';
        items.appendChild(btn);
      }
      btn.innerHTML = `<span class="v-btn__content"><span class="v-icon notranslate theme--dark">${svg(CHEVRON_DOWN, 24)}</span></span>`;
      items.insertBefore(moveButton('ace-move v-btn v-btn--icon v-btn--round theme--dark v-size--default'), btn);
    }
    card.appendChild(head);
    const body = document.createElement('div');
    body.className = 'ace-body';
    body.innerHTML = iframeHtml;
    card.appendChild(body);
    if (btn) wireToggle(card, btn, btn.querySelector('.v-icon'));
    return card;
  }

  // ---------- Einsetzen / an Position halten ----------
  let card = null;
  function ensure() {
    const mainsail = isMainsail();
    const onDashboard = mainsail
      ? (location.pathname === '/' || location.pathname === '')
      : (location.hash === '#/' || location.hash === '' || location.hash.startsWith('#/?'));
    if (!onDashboard) { closeMenu(); return; }
    if (!card && document.getElementById(ID)) return;   // Skript doppelt geladen
    const t = target(columns());
    if (!t) return;
    if (!card) card = mainsail ? buildMainsail() : buildFluidd();
    if (!card) return;
    if (!card.dataset.filled) { card.dataset.filled = '1'; fillFrame(card); }
    const ok = card.parentElement === t.parent &&
      (t.after ? card.previousElementSibling === t.after : t.parent.firstElementChild === card);
    if (!ok) t.parent.insertBefore(card, t.after ? t.after.nextSibling : t.parent.firstChild);
  }

  // Hoehe des eingebetteten Inhalts uebernehmen
  window.addEventListener('message', ev => {
    if (ev.origin !== location.origin || !ev.data || typeof ev.data.aceDryerHeight !== 'number') return;
    const f = card && card.querySelector('iframe');
    if (f && ev.source === f.contentWindow) f.style.height = Math.ceil(ev.data.aceDryerHeight) + 'px';
  });

  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; ensure(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', ensure);
  window.addEventListener('popstate', ensure);
  ensure();
  // Position aus der Datenbank holen, sobald die Oberflaeche steht (Mainsail/Fluidd erkannt)
  const waitUi = setInterval(() => {
    if (document.querySelector('.panel-toolbar, .app-draggable')) { clearInterval(waitUi); loadPos(); }
  }, 300);
})();
