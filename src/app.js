// 0MN1 – Oberfläche
(function () {
  const O = window.OMNI, S = O.sysex, t = O.t;
  const bus = new O.MidiBus();
  const studio = new O.Studio(bus);
  const lib = new O.Library();
  const ui = { sel: null, tab: 'edit', libFilter: 'device', q: '', log: [], logPaused: false, demo: false, scanResult: null, testResult: null, loopResult: null, capture: null, openBank: null, mod: null };

  /* ---------- Helfer ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  }
  const $ = s => document.querySelector(s);
  const sel = () => studio.get(ui.sel);
  const levelLabel = lv => ({ editor: t('lvEditor'), librarian: t('lvLibrarian'), native: t('lvNative') })[lv];
  const chLabel = (dev, d) => d.channelLabel === 'UNIT' ? '#' + (dev.ch + 1) : d.channelLabel === 'DEV ID' ? 'ID ' + (dev.ch + 1) : 'CH ' + (dev.ch + 1);
  function toast(msg) { const el = h('div', { class: 'toast' }, msg); document.body.append(el); setTimeout(() => el.classList.add('show'), 10); setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, 2600); }
  function download(name, bytes) { const a = h('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })), download: name }); document.body.append(a); a.click(); a.remove(); }
  const safe = s => (s || 'patch').replace(/[^\w\- .]+/g, '_').trim();

  /* ---------- Kopfzeile ---------- */
  function renderTop() {
    const st = bus.status;
    const midiBtn = h('button', { class: 'btn ' + (st === 'on' ? 'on' : 'primary'), onclick: enableMidi }, h('span', { class: 'lamp ' + (st === 'on' ? 'ok' : st === 'off' ? '' : 'err') }), st === 'on' ? t('midiOn') : st === 'denied' ? t('midiDenied') : st === 'unsupported' ? t('midiUnsupported') : t('enableMidi'));
    $('#top').replaceChildren(
      h('div', { class: 'logo' }, h('span', { class: 'ring', html: ringSvg() }), h('div', {}, h('div', { class: 'word' }, '0MN1'), h('small', {}, t('tagline')))),
      midiBtn,
      h('button', { class: 'btn', onclick: doScan }, '⌕ ', t('scan')),
      h('button', { class: 'btn' + (ui.demo ? ' on' : ''), onclick: toggleDemo }, '◌ ', t('demo')),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn small', id: 'r3pill', style: r3.connected && r3.hidden ? null : 'display:none', title: 'R3PL1C4', onclick: () => { r3.hidden = false; renderR3(); } }, h('span', { class: 'lamp ok' }), 'R3PL1C4'),
      h('div', { class: 'rate', id: 'rateMeter' }),
      h('div', { class: 'lang' }, ['en', 'de'].map(l => h('button', { class: O.lang() === l ? 'on' : '', onclick: () => { O.setLang(l); renderAll(); } }, l.toUpperCase())))
    );
  }
  function ringSvg() {
    let ticks = ''; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2; const r1 = 15, r2 = i % 4 === 0 ? 19.5 : 18; ticks += `<line x1="${22 + Math.cos(a) * r1}" y1="${22 + Math.sin(a) * r1}" x2="${22 + Math.cos(a) * r2}" y2="${22 + Math.sin(a) * r2}"/>`; }
    return `<svg viewBox="0 0 44 44" width="40" height="40"><circle cx="22" cy="22" r="11" class="core"/><g class="ticks">${ticks}</g><circle cx="22" cy="22" r="3" class="dot"/></svg>`;
  }
  async function enableMidi() { if (bus.status === 'on') return; await bus.enable(); studio.relink(); renderAll(); if (bus.status === 'on' && !studio.devices.length) doScan(); }

  /* ---------- Studio (links) ---------- */
  function renderRack() {
    const list = studio.devices.map(dev => {
      const d = studio.driverOf(dev);
      const outN = dev.out && bus.outputs.get(dev.out) ? bus.outputs.get(dev.out).name : (dev.outName ? dev.outName + ' ✕' : '—');
      return h('div', { class: 'dev' + (dev.uid === ui.sel ? ' sel' : ''), onclick: () => { ui.sel = dev.uid; renderAll(); } },
        h('div', { class: 'dev-top' }, h('span', { class: 'lamp ' + (dev.online ? 'ok' : '') , title: dev.online ? t('online') : t('offline') }), h('b', {}, dev.name), h('span', { class: 'lv lv-' + d.level }, levelLabel(d.level))),
        h('div', { class: 'dev-sub' }, d.maker + ' · ' + chLabel(dev, d)),
        h('div', { class: 'dev-port' }, '→ ' + outN),
        studio.mods.some(m => m.uid === dev.uid) ? h('div', { class: 'dev-mod' }, '∿ ' + studio.mods.filter(m => m.uid === dev.uid).length + ' MOD') : null
      );
    });
    $('#rack').replaceChildren(
      h('div', { class: 'rack-head' }, h('span', {}, t('studio')), h('span', { class: 'count' }, studio.devices.length)),
      h('div', { class: 'rack-list' }, list.length ? list : h('p', { class: 'muted pad' }, t('noDevices'))),
      ui.demo ? h('div', { class: 'demo-note' }, t('demoOn')) : null,
      h('button', { class: 'btn wide', onclick: () => deviceDialog() }, '+ ', t('addDevice'))
    );
  }

  /* ---------- Hauptbereich ---------- */
  function renderMain() {
    const dev = sel();
    if (!dev) { $('#main').replaceChildren(renderWelcome()); return; }
    const d = studio.driverOf(dev);
    const tabs = ['edit', 'library', 'test', 'monitor'];
    const head = h('div', { class: 'main-head' },
      h('div', { class: 'title' }, h('h1', {}, dev.name), h('span', { class: 'sub' }, d.maker + ' · ' + d.models.join(' / '))),
      h('div', { class: 'tabs' }, tabs.map(k => h('button', { class: ui.tab === k ? 'on' : '', onclick: () => { ui.tab = k; renderMain(); } }, t(k)))),
      h('button', { class: 'btn ghost small', onclick: () => deviceDialog(dev) }, '⚙ ', t('settings'))
    );
    let body;
    if (ui.tab === 'edit') body = d.level === 'librarian' ? renderCapture(dev, d) : renderEditor(dev, d);
    else if (ui.tab === 'library') body = renderLibrary(dev);
    else if (ui.tab === 'test') body = renderTest(dev);
    else body = renderMonitor();
    $('#main').replaceChildren(head, h('div', { class: 'main-body' }, body));
    drawEnvelopes();
  }
  function renderWelcome() {
    const groups = {};
    O.drivers.filter(d => d.id !== 'generic').forEach(d => (groups[d.maker] = groups[d.maker] || []).push(d));
    return h('div', { class: 'welcome' },
      h('div', { class: 'hero' }, h('div', { class: 'big', html: ringSvg() }), h('h1', {}, '0MN1'), h('p', {}, t('tagline'))),
      ui.scanResult ? renderScanResult() : null,
      h('div', { class: 'support' }, Object.entries(groups).map(([maker, ds]) => h('div', { class: 'card' }, h('h3', {}, maker), ds.map(d => h('div', { class: 'sup-row' }, h('span', {}, d.name), h('span', { class: 'lv lv-' + d.level }, levelLabel(d.level)))))))
    );
  }
  function renderScanResult() {
    const r = ui.scanResult;
    if (!r.length) return h('div', { class: 'card note' }, t('nothingFound'));
    return h('div', { class: 'card' }, h('h3', {}, t('found') + ' · ' + r.length),
      r.map(f => h('div', { class: 'sup-row' }, h('span', {}, f.label), h('span', { class: 'muted' }, f.inName))),
      h('button', { class: 'btn primary', onclick: () => { r.forEach(f => { if (!studio.devices.some(d => d.in === f.in && d.driver === f.driver && d.ch === (f.unit != null ? f.unit : f.ch))) { const dev = studio.add({ driver: f.driver, out: f.out, in: f.in, ch: f.unit != null ? f.unit : (f.ch || 0), name: f.driver === 'native' ? f.label : undefined }); dev.online = true; if (f.driver === 'native') studio.request(dev, 'hello'); else if (studio.driverOf(dev).editor) studio.request(dev, 'voice'); } }); ui.scanResult = null; if (studio.devices.length) ui.sel = studio.devices[0].uid; renderAll(); } }, t('addFound')));
  }

  /* ---------- Editor ---------- */
  function paramRow(dev, p) {
    const v = dev.edit[p.index]; const span = p.max - p.min || 1;
    const mod = studio.mods.find(m => m.uid === dev.uid && m.index === p.index);
    const live = mod && mod.live != null ? mod.live : v;
    const row = h('div', { class: 'prm' + (mod ? ' modded' : ''), 'data-i': p.index, title: t('modHint') },
      h('span', { class: 'pl' }, p.name),
      h('span', { class: 'bar' }, h('i', { style: `width:${(v - p.min) / span * 100}%` }), mod ? h('em', { style: `left:${(live - p.min) / span * 100}%` }) : null),
      h('span', { class: 'pv' }, p.fmt ? p.fmt(v) : String(v))
    );
    let startX = 0, startV = 0, dragging = false;
    row.addEventListener('pointerdown', e => { if (e.button !== 0) return; dragging = true; startX = e.clientX; startV = dev.edit[p.index]; row.setPointerCapture(e.pointerId); const bar = row.querySelector('.bar').getBoundingClientRect(); if (e.target.closest('.bar')) { const nv = Math.round(p.min + (e.clientX - bar.left) / bar.width * span); setV(nv); startV = nv; } });
    row.addEventListener('pointermove', e => { if (!dragging) return; const bar = row.querySelector('.bar').getBoundingClientRect(); setV(Math.round(startV + (e.clientX - startX) / bar.width * span * (e.shiftKey ? 0.2 : 1))); });
    row.addEventListener('pointerup', () => { dragging = false; });
    row.addEventListener('wheel', e => { e.preventDefault(); setV(dev.edit[p.index] + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    row.addEventListener('dblclick', () => { const x = prompt(p.name, dev.edit[p.index]); if (x != null && !isNaN(+x)) setV(+x); });
    row.addEventListener('contextmenu', e => { e.preventDefault(); openMod(dev, p, e.clientX, e.clientY); });
    function setV(nv) {
      nv = Math.max(p.min, Math.min(p.max, nv)); if (nv === dev.edit[p.index]) return;
      const m = studio.mods.find(m => m.uid === dev.uid && m.index === p.index);
      if (m) { m.base = nv; dev.edit[p.index] = nv; } else studio.setParam(dev, p.index, nv);
      updateRow(row, dev, p); drawEnvelopes();
    }
    return row;
  }
  function updateRow(row, dev, p) {
    const v = dev.edit[p.index]; const span = p.max - p.min || 1;
    row.querySelector('.bar i').style.width = (v - p.min) / span * 100 + '%';
    row.querySelector('.pv').textContent = p.fmt ? p.fmt(v) : String(v);
    const m = studio.mods.find(m => m.uid === dev.uid && m.index === p.index); const em = row.querySelector('.bar em');
    if (m && em && m.live != null) em.style.left = (m.live - p.min) / span * 100 + '%';
  }
  function renderEditor(dev, d) {
    const native = d.level === 'native';
    if (native && !dev.params) { studio.request(dev, 'hello'); return h('div', { class: 'card note' }, t('nativeWaiting')); }
    const params = dev.params;
    const groups = []; const by = {};
    for (const p of params) { if (!by[p.group]) { by[p.group] = []; groups.push(p.group); } by[p.group].push(p); }
    const nameAt = d.editor && d.editor.nameAt;
    const nameInput = nameAt ? h('input', { class: 'pname', value: S.asciiName(dev.edit, nameAt[0], nameAt[1]), maxlength: nameAt[1], spellcheck: 'false', oninput: e => { S.writeName(dev.edit, nameAt[0], nameAt[1], e.target.value.toUpperCase()); } }) : h('div', { class: 'pname ro' }, dev.info && dev.info.fw ? dev.info.fw + ' ' + (dev.info.ver || '') : dev.name);
    const tools = h('div', { class: 'toolbar' },
      h('div', { class: 'lcd' }, h('small', {}, t('patchName')), nameInput),
      h('button', { class: 'btn', onclick: () => studio.request(dev, native ? 'state' : 'voice') }, '⇣ ', t('getVoice')),
      h('button', { class: 'btn primary', onclick: () => { studio.sendVoice(dev); toast(t('sendVoice') + ' → ' + dev.name); } }, '⇡ ', t('sendVoice')),
      !native && d.requests && d.requests.bank ? h('button', { class: 'btn', onclick: () => captureFlow(dev, 'bank') }, '⇣ ', t('getBank')) : null,
      !native ? h('button', { class: 'btn ghost', onclick: () => { dev.edit = d.editor.init(); studio.sendVoice(dev); renderMain(); } }, t('init')) : null,
      h('button', { class: 'btn ghost', onclick: () => variation(dev) }, '✳ ', t('random')),
      h('button', { class: 'btn ghost', onclick: () => storeVoice(dev, d) }, '★ ', t('store'))
    );
    const notes = h('div', { class: 'notes' }, native ? h('span', {}, t('nativeHint')) : d.note ? h('span', {}, d.note) : null, h('span', { class: 'muted' }, ' · ' + t('modHint')));
    const opGroups = groups.filter(g => /^OP\d/.test(g)); const other = groups.filter(g => !/^OP\d/.test(g));
    const algo = params.find(p => p.name === 'ALGORITHM');
    const ops = opGroups.length ? h('div', { class: 'ops ops-' + opGroups.length }, opGroups.map(gname => {
      const opNo = +gname.slice(2);
      return h('div', { class: 'card op' }, h('div', { class: 'op-head' }, h('b', {}, gname), h('canvas', { class: 'env', width: 220, height: 54, 'data-op': opNo, 'data-uid': dev.uid })), by[gname].map(p => paramRow(dev, p)));
    })) : null;
    const rest = h('div', { class: 'groups' }, other.map(gname => h('div', { class: 'card grp' }, h('h3', {}, gname, gname === 'VOICE' && algo ? h('span', { class: 'algo' }, 'ALG ' + (dev.edit[algo.index] + 1)) : null), by[gname].map(p => paramRow(dev, p)))));
    return h('div', { class: 'editor' }, tools, notes, ops, rest);
  }
  function variation(dev) {
    // Sanfte Variation: nur „sichere“ Parameter leicht bewegen (keine Algorithmen, Modi, Namen).
    const risky = /ALGORITHM|MODE|SYNC|WAVE|FIX|CURVE|POLY|PORTA|SUSTAIN|CHORUS|TRANSPOSE/;
    for (const p of dev.params) { if (risky.test(p.name)) continue; const span = p.max - p.min; const nv = Math.round(Math.max(p.min, Math.min(p.max, dev.edit[p.index] + (Math.random() - 0.5) * span * 0.12))); dev.edit[p.index] = nv; }
    studio.sendVoice(dev); renderMain();
  }
  function storeVoice(dev, d) {
    let bytes, name;
    if (d.level === 'native') { name = (dev.info && dev.info.fw || 'FM-1') + ' ' + new Date().toLocaleTimeString(); bytes = O.native.msg.presetData(dev.ch, name, Array.from(dev.edit), O.native.CMD.LOAD); }
    else { name = S.asciiName(dev.edit, d.editor.nameAt[0], d.editor.nameAt[1]); bytes = d.editor.voiceMessage(dev.edit, dev.ch); }
    lib.put({ driver: d.id, device: dev.name, kind: 'voice', name, bytes, patches: [{ name }], tags: O.autoTags([name]) });
    toast(t('saved') + ': ' + name);
  }
  function drawEnvelopes() {
    document.querySelectorAll('canvas.env').forEach(cv => {
      const dev = studio.get(cv.dataset.uid); if (!dev) return; const d = studio.driverOf(dev); const ed = d.editor; if (!ed) return;
      const op = +cv.dataset.op; const base = (ed.opCount - op) * ed.opStride; const c = dev.edit; const ctx = cv.getContext('2d');
      const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#2a2218'; ctx.lineWidth = 1; for (let x = 0; x < W; x += 22) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); ctx.stroke(); }
      let pts;
      if (ed.opCount === 6) {
        const R = [0, 1, 2, 3].map(i => c[base + i]), L = [4, 5, 6, 7].map(i => c[base + i]); const tm = r => (100 - r) / 100 * 0.24 + 0.02;
        let x = 0; pts = [[0, L[3]]]; for (let i = 0; i < 3; i++) { x += tm(R[i]); pts.push([x, L[i]]); } x += 0.18; pts.push([x, L[2]]); x += tm(R[3]); pts.push([x, L[3]]);
        const mx = pts[pts.length - 1][0] || 1; pts = pts.map(([x, y]) => [x / mx, y / 99]);
      } else {
        const AR = c[base], D1R = c[base + 1], D2R = c[base + 2], RR = c[base + 3], D1L = c[base + 4]; const tm = (r, m) => (m - r) / m * 0.25 + 0.02;
        let x = 0; pts = [[0, 0]]; x += tm(AR, 31); pts.push([x, 1]); x += tm(D1R, 31); pts.push([x, D1L / 15]); x += 0.22; pts.push([x, D2R ? (D1L / 15) * (1 - D2R / 40) : D1L / 15]); x += tm(RR, 15); pts.push([x, 0]);
        const mx = x; pts = pts.map(([x, y]) => [x / mx, y]);
      }
      const lvl = ed.opCount === 6 ? c[base + 16] / 99 : c[base + 10] / 99;
      ctx.shadowColor = '#ffb000'; ctx.shadowBlur = 8; ctx.strokeStyle = `rgba(255,176,0,${0.35 + 0.65 * lvl})`; ctx.lineWidth = 2;
      ctx.beginPath(); pts.forEach(([x, y], i) => { const px = 4 + x * (W - 8), py = H - 4 - y * (H - 8); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,176,0,0.07)'; ctx.lineTo(W - 4, H - 4); ctx.lineTo(4, H - 4); ctx.fill();
    });
  }

  /* ---------- Modulation ---------- */
  function openMod(dev, p, x, y) {
    closeMod();
    const m = studio.mods.find(m => m.uid === dev.uid && m.index === p.index);
    const st = m ? { shape: m.shape, rate: m.rate, depth: m.depth } : { shape: 'sine', rate: 0.4, depth: 0.2 };
    const apply = () => { const mm = studio.modulate(dev.uid, p.index, st); mm.base = m ? m.base : dev.edit[p.index]; renderRack(); markMods(); };
    const pop = h('div', { class: 'pop', style: `left:${Math.min(x, innerWidth - 270)}px;top:${Math.min(y, innerHeight - 260)}px` },
      h('h4', {}, '∿ ', t('modTitle')), h('div', { class: 'muted small' }, dev.name + ' · ' + p.group + ' ' + p.name),
      h('label', {}, t('shape'), h('div', { class: 'shapes' }, ['sine', 'triangle', 'square', 'saw', 'random', 'drift'].map(s => h('button', { class: st.shape === s ? 'on' : '', onclick: e => { st.shape = s; e.target.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)); apply(); } }, s)))),
      h('label', {}, t('rate'), h('input', { type: 'range', min: 0, max: 100, value: Math.round(Math.log(st.rate / 0.02) / Math.log(400) * 100), oninput: e => { st.rate = +(0.02 * Math.pow(400, e.target.value / 100)).toFixed(3); e.target.nextSibling.textContent = st.rate.toFixed(2) + ' Hz'; apply(); } }), h('span', { class: 'val' }, st.rate.toFixed(2) + ' Hz')),
      h('label', {}, t('depth'), h('input', { type: 'range', min: 0, max: 100, value: st.depth * 100, oninput: e => { st.depth = e.target.value / 100; e.target.nextSibling.textContent = e.target.value + ' %'; apply(); } }), h('span', { class: 'val' }, Math.round(st.depth * 100) + ' %')),
      h('div', { class: 'row' }, m || true ? h('button', { class: 'btn small danger', onclick: () => { studio.unmodulate(dev.uid, p.index); closeMod(); renderAll(); } }, t('removeMod')) : null, h('button', { class: 'btn small', onclick: closeMod }, 'OK'))
    );
    document.body.append(pop); ui.mod = pop; if (!m) apply();
    setTimeout(() => document.addEventListener('pointerdown', outside), 0);
    function outside(e) { if (!pop.contains(e.target)) { closeMod(); document.removeEventListener('pointerdown', outside); } }
  }
  function closeMod() { if (ui.mod) { ui.mod.remove(); ui.mod = null; } }
  function markMods() { const dev = sel(); if (!dev || ui.tab !== 'edit') return; document.querySelectorAll('.prm').forEach(row => { const i = +row.dataset.i; const p = dev.params && dev.params.find(p => p.index === i); if (!p) return; const m = studio.mods.find(m => m.uid === dev.uid && m.index === i); row.classList.toggle('modded', !!m); if (m && !row.querySelector('.bar em')) row.querySelector('.bar').append(h('em', {})); if (!m) { const em = row.querySelector('.bar em'); if (em) em.remove(); } updateRow(row, dev, p); }); }

  /* ---------- Librarian-Geräte: Dump empfangen ---------- */
  async function captureFlow(dev, what) {
    ui.capture = { uid: dev.uid, active: true, count: 0, bytes: 0 }; if (ui.tab === 'edit' && studio.driverOf(dev).level === 'librarian') renderMain();
    const p = studio.startCapture(dev.uid);
    if (what) studio.request(dev, what);
    const res = await p; ui.capture = null;
    if (!res) { renderMain(); return; }
    const name = res.patches.length === 1 ? res.patches[0].name : dev.name + ' ' + (res.kind === 'bank' ? 'BANK' : 'DUMP') + ' ' + new Date().toLocaleString();
    const item = lib.put({ driver: res.driver, device: res.device, kind: res.kind, name, bytes: res.bytes, patches: res.patches.map(x => ({ name: x.name })), tags: O.autoTags(res.patches.map(x => x.name)), bad: res.bad, count: res.msgs.length });
    ui.lastCapture = item; toast(t('saved') + ': ' + name + (res.bad ? ' ⚠ ' + res.bad + ' ' + t('checksumBad') : ''));
    renderAll();
  }
  function renderCapture(dev, d) {
    const cap = ui.capture && ui.capture.uid === dev.uid ? ui.capture : null;
    const last = ui.lastCapture && ui.lastCapture.driver === d.id ? ui.lastCapture : null;
    return h('div', { class: 'capture' },
      h('div', { class: 'card big-card' },
        h('div', { class: 'cap-lcd' + (cap ? ' live' : '') }, cap ? h('div', {}, h('b', {}, t('receiving')), h('div', { class: 'cap-count' }, cap.count + ' ' + t('messages') + ' · ' + cap.bytes + ' ' + t('bytes'))) : h('b', {}, t('ready'))),
        h('div', { class: 'row' },
          cap ? h('button', { class: 'btn danger', onclick: () => studio.stopCapture(dev.uid) }, t('stop')) : h('button', { class: 'btn primary', onclick: () => captureFlow(dev) }, '⇣ ', t('receive')),
          !cap && d.requests ? Object.keys(d.requests).map(k => h('button', { class: 'btn', onclick: () => captureFlow(dev, k) }, t('request') + ': ' + k.toUpperCase())) : null),
        last ? h('div', { class: 'cap-res' }, '✓ ' + t('captured') + ': ', h('b', {}, last.name), ' · ' + last.count + ' ' + t('messages') + ' · ' + last.bytes.length + ' ' + t('bytes'), last.bad ? h('span', { class: 'warn' }, ' · ⚠ ' + last.bad + ' ' + t('checksumBad')) : null) : null
      ),
      h('div', { class: 'card' }, h('h3', {}, t('howTo')), h('p', {}, d.manualDump), d.note ? h('p', { class: 'muted' }, d.note) : null, d.verified === false ? h('p', { class: 'warn small' }, '⚠ ' + t('unverified')) : null)
    );
  }

  /* ---------- Bibliothek ---------- */
  function renderLibrary(dev) {
    const d = studio.driverOf(dev);
    const items = lib.search(ui.q, ui.libFilter === 'device' ? d.id : null);
    const fileIn = h('input', { type: 'file', accept: '.syx,.mid,application/octet-stream', multiple: true, style: 'display:none', onchange: e => importFiles(e.target.files, dev) });
    const rows = items.map(it => {
      const open = ui.openBank === it.id;
      return h('div', { class: 'lib-item' + (open ? ' open' : '') },
        h('div', { class: 'lib-row' },
          h('span', { class: 'kind k-' + it.kind }, it.kind),
          h('b', { class: 'lib-name', onclick: () => { ui.openBank = open ? null : it.id; renderMain(); } }, it.name, it.patches && it.patches.length > 1 ? h('span', { class: 'muted' }, ' · ' + it.patches.length + ' ' + t('patches') + (open ? ' ▴' : ' ▾')) : null),
          h('span', { class: 'tags' }, (it.tags || []).map(x => h('i', {}, x))),
          h('span', { class: 'muted small' }, it.device),
          h('span', { class: 'acts' },
            h('button', { class: 'btn small primary', title: t('send'), onclick: () => { studio.sendTo(dev, it.bytes); toast(t('send') + ' → ' + dev.name); } }, '▶'),
            h('button', { class: 'btn small', title: t('export'), onclick: () => download(safe(it.name) + '.syx', it.bytes) }, '⤓'),
            h('button', { class: 'btn small danger', title: t('del'), onclick: () => { if (confirm(t('del') + ': ' + it.name + '?')) lib.remove(it.id); } }, '✕'))
        ),
        open && it.patches && it.patches.length > 1 ? h('div', { class: 'patch-grid' }, it.patches.map((p, i) => h('button', { class: 'patch', title: t('audition'), onclick: () => auditionFromBank(dev, it, i) }, h('small', {}, String(i + 1).padStart(2, '0')), p.name))) : null
      );
    });
    const drop = h('div', { class: 'lib' },
      h('div', { class: 'lib-tools' },
        h('input', { class: 'search', placeholder: t('search'), value: ui.q, oninput: e => { ui.q = e.target.value; const pos = e.target.selectionStart; renderMain(); const s = document.querySelector('.search'); s.focus(); s.setSelectionRange(pos, pos); } }),
        h('div', { class: 'seg' }, ['device', 'all'].map(k => h('button', { class: ui.libFilter === k ? 'on' : '', onclick: () => { ui.libFilter = k; renderMain(); } }, k === 'device' ? t('thisDevice') : t('allDevices')))),
        h('button', { class: 'btn', onclick: () => fileIn.click() }, '⤒ ', t('importSyx')), fileIn),
      rows.length ? h('div', { class: 'lib-list' }, rows) : h('div', { class: 'card note' }, t('empty')),
      h('div', { class: 'dropzone' }, t('dropHere'))
    );
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('drag'); importFiles(e.dataTransfer.files, dev); });
    return drop;
  }
  function auditionFromBank(dev, it, i) {
    const d = O.driver(it.driver);
    const { msgs } = S.splitSysex(it.bytes);
    for (const m of msgs) {
      const r = d.classify(m); if (!r || !r.patches || !r.patches[i]) continue;
      const p = r.patches[i];
      if (p.data && d.editor && studio.driverOf(dev).id === d.id) { studio.sendVoice(dev, p.data); toast(t('audition') + ': ' + p.name); return; }
    }
    toast(t('send') + ' → ' + dev.name); studio.sendTo(dev, it.bytes);
  }
  async function importFiles(files, dev) {
    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { msgs, problems } = S.splitSysex(bytes);
      if (!msgs.length) { toast('✕ ' + f.name); continue; }
      // Treiber erraten: erst das gewählte Gerät, dann alle anderen
      const cands = [studio.driverOf(dev), ...O.drivers.filter(d => d.id !== 'generic' && d.id !== studio.driverOf(dev).id)];
      let drv = O.driver('generic'), patches = [], kind = 'dump', bad = 0;
      for (const c of cands) { const rs = msgs.map(m => c.classify(m)); if (c.id !== 'generic' && rs.some(Boolean) && rs.filter(Boolean).length >= msgs.length / 2) { drv = c; rs.forEach(r => { if (!r) return; if (r.patches) patches.push(...r.patches); if (r.kind === 'bank') kind = 'bank'; else if (r.kind === 'voice' && kind !== 'bank') kind = 'voice'; if (r.ok === false) bad++; }); break; } }
      const name = patches.length === 1 ? patches[0].name : f.name.replace(/\.(syx|mid)$/i, '');
      lib.put({ driver: drv.id, device: drv.name, kind, name, bytes: S.joinSysex(msgs), patches: patches.map(p => ({ name: p.name })), tags: O.autoTags([name, ...patches.map(p => p.name)]), bad, count: msgs.length });
      toast('⤒ ' + name + (bad || problems.length ? ' ⚠' : ''));
    }
    renderMain();
  }

  /* ---------- Test ---------- */
  function renderTest(dev) {
    const r = ui.testResult && ui.testResult.uid === dev.uid ? ui.testResult : null;
    const outs = [...bus.outputs.values()], ins = [...bus.inputs.values()];
    const lo = ui.loop || (ui.loop = { out: dev.out, in: dev.in });
    return h('div', { class: 'test' },
      h('div', { class: 'card big-card' }, h('h3', {}, t('sysexTest') + ' · ' + dev.name),
        h('button', { class: 'btn primary', onclick: async e => { e.target.disabled = true; const rep = await studio.sysexTest(dev.uid); ui.testResult = Object.assign(rep, { uid: dev.uid }); renderAll(); } }, '◎ ', t('runTest')),
        r ? h('div', { class: 'verdict v-' + r.verdict }, h('b', {}, t('v_' + r.verdict)), r.rtt != null ? h('span', { class: 'muted' }, ' · ' + t('rtt') + ' ' + r.rtt + ' ms') : null, h('ul', {}, r.hints.map(k => h('li', {}, t('h_' + k))))) : null),
      h('div', { class: 'card' }, h('h3', {}, t('loopback')), h('p', { class: 'muted' }, t('loopbackHint')),
        h('div', { class: 'row' },
          h('label', { class: 'field' }, t('out'), h('select', { onchange: e => (lo.out = e.target.value) }, outs.map(o => h('option', { value: o.id, selected: o.id === lo.out }, o.name)))),
          h('label', { class: 'field' }, t('in'), h('select', { onchange: e => (lo.in = e.target.value) }, ins.map(o => h('option', { value: o.id, selected: o.id === lo.in }, o.name)))),
          h('button', { class: 'btn', onclick: async () => { ui.loopResult = await studio.loopbackTest(lo.out, lo.in); renderMain(); } }, '⟲ ', t('loopback'))),
        ui.loopResult ? h('div', { class: 'verdict v-' + (ui.loopResult.ok ? 'ok' : 'corrupt') }, t('lb_' + ui.loopResult.reason), ui.loopResult.received ? h('span', { class: 'muted' }, ` · ${ui.loopResult.received}/${ui.loopResult.expected} ${t('bytes')} · ${ui.loopResult.ms} ms`) : null) : null)
    );
  }

  /* ---------- Monitor ---------- */
  function renderMonitor() {
    return h('div', { class: 'monitor' },
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { ui.log = []; renderMain(); } }, t('clearLog')), h('button', { class: 'btn small', onclick: () => { ui.logPaused = !ui.logPaused; renderMain(); } }, ui.logPaused ? t('resume') : t('pause'))),
      h('div', { class: 'log', id: 'log' }, ui.log.slice(-300).map(logLine))
    );
  }
  function logLine(e) {
    const b = e.bytes; const short = b.length > 48 ? S.hex(b.slice(0, 40)) + ' … ' + S.hex(b.slice(-4)) : S.hex(b);
    return h('div', { class: 'l ' + e.dir }, h('span', { class: 'ts' }, e.time), h('span', { class: 'dir' }, e.dir === 'in' ? '◂ IN ' : '▸ OUT'), h('span', { class: 'port' }, e.port), h('span', { class: 'len' }, b.length + 'B'), h('code', {}, short));
  }
  function addLog(dir, portId, bytes) {
    if (ui.logPaused || bytes[0] === 0xf8 || bytes[0] === 0xfe) return;
    const p = dir === 'in' ? bus.inputs.get(portId) : bus.outputs.get(portId);
    const e = { dir, port: p ? p.name : portId, bytes, time: new Date().toLocaleTimeString() };
    ui.log.push(e); if (ui.log.length > 1000) ui.log.splice(0, 300);
    if (ui.tab === 'monitor') { const l = document.getElementById('log'); if (l) { l.append(logLine(e)); l.scrollTop = l.scrollHeight; } }
  }

  /* ---------- Gerät hinzufügen / Einstellungen ---------- */
  function deviceDialog(dev) {
    const isNew = !dev;
    const st = dev ? { driver: dev.driver, name: dev.name, out: dev.out, in: dev.in, ch: dev.ch } : { driver: 'dx7', name: '', out: null, in: null, ch: 0 };
    const outs = [...bus.outputs.values()], ins = [...bus.inputs.values()];
    const groups = {}; O.drivers.forEach(d => (groups[d.maker] = groups[d.maker] || []).push(d));
    const chSel = h('select', { onchange: e => (st.ch = +e.target.value) });
    const fillCh = () => { const d = O.driver(st.driver); chSel.replaceChildren(...Array.from({ length: d.channelLabel === 'DEV ID' ? 32 : 16 }, (_, i) => h('option', { value: i, selected: i === st.ch }, (d.channelLabel === 'UNIT' ? '#' : d.channelLabel === 'DEV ID' ? 'ID ' : 'CH ') + (i + 1)))); };
    fillCh();
    const inSel = h('select', { onchange: e => (st.in = e.target.value || null) }, h('option', { value: '' }, t('none')), ins.map(o => h('option', { value: o.id, selected: o.id === st.in }, o.name)));
    const dlg = h('div', { class: 'modal' }, h('div', { class: 'dialog' },
      h('h2', {}, isNew ? t('addDevice') : t('settings')),
      h('label', { class: 'field col' }, t('type'), h('select', { onchange: e => { st.driver = e.target.value; const d = O.driver(st.driver); if (d.defaultChannel != null) st.ch = d.defaultChannel; fillCh(); } }, Object.entries(groups).map(([mk, ds]) => h('optgroup', { label: mk }, ds.map(d => h('option', { value: d.id, selected: d.id === st.driver }, d.name + ' — ' + levelLabel(d.level))))))),
      h('label', { class: 'field col' }, t('name'), h('input', { value: st.name, placeholder: O.driver(st.driver).name, oninput: e => (st.name = e.target.value) })),
      h('label', { class: 'field col' }, t('out'), h('select', { onchange: e => { st.out = e.target.value || null; const m = bus.matchingInput(st.out); if (m) { st.in = m; inSel.value = m; } } }, h('option', { value: '' }, t('none')), outs.map(o => h('option', { value: o.id, selected: o.id === st.out }, o.name)))),
      h('label', { class: 'field col' }, t('in'), inSel),
      h('label', { class: 'field col' }, t('channel'), chSel),
      h('div', { class: 'row end' },
        !isNew ? h('button', { class: 'btn danger', onclick: () => { studio.remove(dev.uid); ui.sel = studio.devices[0] ? studio.devices[0].uid : null; dlg.remove(); renderAll(); } }, t('remove')) : null,
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn ghost', onclick: () => dlg.remove() }, t('cancel')),
        h('button', { class: 'btn primary', onclick: () => {
          if (isNew) { const nd = studio.add(st); if (!st.name) nd.name = O.driver(st.driver).name; ui.sel = nd.uid; if (nd.driver === 'native') studio.request(nd, 'hello'); }
          else { const changedDriver = dev.driver !== st.driver; studio.update(dev.uid, { driver: st.driver, name: st.name || O.driver(st.driver).name, out: st.out, in: st.in, ch: st.ch }); if (changedDriver) { const d = O.driver(st.driver); dev.edit = d.editor ? d.editor.init() : null; dev.params = d.editor ? d.editor.params : null; } }
          studio.save(); dlg.remove(); renderAll();
        } }, isNew ? t('add') : t('save')))
    ));
    dlg.addEventListener('pointerdown', e => { if (e.target === dlg) dlg.remove(); });
    document.body.append(dlg);
  }

  /* ---------- Aktionen ---------- */
  async function doScan() {
    if (bus.status !== 'on' && !ui.demo) { await bus.enable(); if (bus.status !== 'on') { renderAll(); return; } }
    document.body.classList.add('scanning'); toast(t('scan') + ' …');
    ui.scanResult = await studio.scan(); document.body.classList.remove('scanning');
    ui.sel = null; renderAll();
  }
  async function toggleDemo() {
    ui.demo = !ui.demo;
    if (ui.demo) {
      bus.addVirtual(O.virtual.virtualDX7(0));
      ['GARGOYLE', 'OFFWORLD', 'COLLAPSE', 'BA-55'].forEach((fw, u) => bus.addVirtual(O.virtual.virtualFM1(u, fw)));
      await doScan();
      const r = ui.scanResult || [];
      r.forEach(f => { const dev = studio.add({ driver: f.driver, out: f.out, in: f.in, ch: f.unit != null ? f.unit : (f.ch || 0), name: f.driver === 'native' ? f.label : undefined }); dev.demo = true; dev.online = true; if (f.driver === 'native') studio.request(dev, 'hello'); else studio.request(dev, 'voice'); });
      ui.scanResult = null; const first = studio.devices.find(d => d.demo); ui.sel = first ? first.uid : null;
      const want = new URLSearchParams(location.search); const wd = studio.devices.find(d => d.demo && d.driver === want.get('dev')); if (wd) ui.sel = wd.uid; if (want.get('tab')) ui.tab = want.get('tab');
    } else {
      studio.devices.filter(d => d.demo).forEach(d => studio.remove(d.uid)); bus.removeVirtual(); ui.sel = studio.devices[0] ? studio.devices[0].uid : null;
    }
    renderAll();
  }

  /* ---------- R3PL1C4 LINK (Sounddesign-Training, läuft als Plugin/App auf diesem Rechner) ---------- */
  const r3 = new O.R3Link(studio, bus, () => sel());
  function renderR3() {
    let el = document.getElementById('r3');
    if (!el) { el = h('div', { id: 'r3' }); document.body.append(el); }
    const dock = r3.render(h);
    el.replaceChildren(...(dock ? [dock] : []));
    const pill = $('#r3pill');
    if (pill) pill.style.display = r3.connected && r3.hidden ? '' : 'none';
  }
  r3.on(renderR3);
  O.toast = toast;

  /* ---------- Laufzeit ---------- */
  function renderAll() { renderTop(); renderRack(); renderMain(); renderR3(); document.documentElement.lang = O.lang(); }
  const origSave = studio.save.bind(studio);
  studio.save = function () { const all = this.devices; this.devices = all.filter(d => !d.demo); origSave(); this.devices = all; };
  studio.on((type, data) => {
    if (type === 'devices') { renderRack(); if (ui.tab === 'edit') { const dev = sel(); if (dev && studio.driverOf(dev).level === 'native' && !$('.prm')) renderMain(); } }
    if (type === 'edit' && data.uid === ui.sel && ui.tab === 'edit') renderMain();
    if (type === 'param' && data.uid === ui.sel) markMods();
    if (type === 'capture' && ui.capture && data.uid === ui.capture.uid && !data.done) { Object.assign(ui.capture, data); const el = $('.cap-count'); if (el) el.textContent = data.count + ' ' + t('messages') + ' · ' + data.bytes + ' ' + t('bytes'); }
    if (type === 'modtick') markMods();
  });
  bus.on((port, bytes) => addLog('in', port, bytes));
  bus.onOut((port, bytes) => addLog('out', port, bytes));
  bus.onPorts(() => { studio.relink(); renderTop(); renderRack(); });
  lib.on(() => { if (ui.tab === 'library') renderMain(); });
  setInterval(() => {
    const el = $('#rateMeter'); if (!el) return; let pend = 0; for (const p of bus.outputs.values()) pend += p.queue.length;
    el.textContent = 'TX ' + [...bus.outputs.values()].reduce((a, p) => a + p.sentBytes, 0) + 'B' + (pend ? ' · Q ' + pend : '');
  }, 500);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMod(); document.querySelectorAll('.modal').forEach(m => m.remove()); } });

  studio.load();
  if (studio.devices.length) ui.sel = studio.devices[0].uid;
  lib.open().then(() => renderAll());
  renderAll();
  // MIDI direkt starten, wenn der Browser es schon erlaubt hat
  if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'midi', sysex: true }).then(p => { if (p.state === 'granted') enableMidi(); }).catch(() => {});
  if (/[?&]demo\b/.test(location.search)) toggleDemo();
  r3.start();
  window.OMNI_APP = { studio, bus, lib, ui, renderAll };
})();
