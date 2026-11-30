// 0MN1 – Studio-Kern: Geräte im Studio, eingehende Daten zuordnen, Dumps aufnehmen,
// Modulation per SysEx, Erkennung und SysEx-Test. Keine Oberfläche – testbar in Node.
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const S = O.sysex;
  const driver = id => O.drivers.find(d => d.id === id) || O.drivers.find(d => d.id === 'generic');

  class Studio {
    constructor(bus, store) {
      this.bus = bus; this.store = store || null; this.devices = []; this.captures = new Map(); this.mods = []; this.listeners = new Set();
      this.seq = 1; this.modTimer = null; this.t0 = bus.now();
      bus.on((port, bytes, ts) => this.incoming(port, bytes, ts));
    }
    on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
    emit(type, data) { this.listeners.forEach(f => f(type, data)); }

    /* ---------- Geräte ---------- */
    add(opts) {
      const d = driver(opts.driver);
      const dev = {
        uid: opts.uid || 'd' + Date.now().toString(36) + (this.seq++), driver: d.id, name: opts.name || d.name,
        out: opts.out || null, in: opts.in || null, ch: opts.ch != null ? opts.ch : (d.defaultChannel != null ? d.defaultChannel : 0),
        online: false, lastSeen: 0, edit: d.editor ? d.editor.init() : null, params: d.editor ? d.editor.params : null, info: null
      };
      this.devices.push(dev); this.save(); this.emit('devices'); return dev;
    }
    remove(uid) { this.devices = this.devices.filter(d => d.uid !== uid); this.mods = this.mods.filter(m => m.uid !== uid); this.save(); this.emit('devices'); }
    get(uid) { return this.devices.find(d => d.uid === uid); }
    update(uid, patch) { Object.assign(this.get(uid), patch); this.save(); this.emit('devices'); }
    save() {
      if (typeof localStorage === 'undefined') return;
      try { localStorage.setItem('0mn1.studio', JSON.stringify(this.devices.map(d => ({ uid: d.uid, driver: d.driver, name: d.name, out: d.out, in: d.in, ch: d.ch, outName: d.out && this.bus.outputs.get(d.out) ? this.bus.outputs.get(d.out).name : d.outName, inName: d.in && this.bus.inputs.get(d.in) ? this.bus.inputs.get(d.in).name : d.inName })))); } catch (e) { /* voll/gesperrt */ }
    }
    load() {
      if (typeof localStorage === 'undefined') return;
      try { (JSON.parse(localStorage.getItem('0mn1.studio') || '[]')).forEach(s => { const dev = this.add(s); dev.outName = s.outName; dev.inName = s.inName; }); } catch (e) { /* leer */ }
      this.relink();
    }
    // Ports nach einem Neustart über den Namen wiederfinden (IDs ändern sich je nach Browser).
    relink() {
      for (const d of this.devices) {
        if (d.out && !this.bus.outputs.has(d.out) && d.outName) { const p = [...this.bus.outputs.values()].find(p => p.name === d.outName); if (p) d.out = p.id; }
        if (d.in && !this.bus.inputs.has(d.in) && d.inName) { const p = [...this.bus.inputs.values()].find(p => p.name === d.inName); if (p) d.in = p.id; }
      }
      this.emit('devices');
    }
    driverOf(dev) { return driver(dev.driver); }

    /* ---------- Senden ---------- */
    sendTo(dev, bytes, opts = {}) {
      if (!dev.out) return false;
      const d = this.driverOf(dev);
      const { msgs } = S.splitSysex(bytes);
      if (msgs.length > 1) { msgs.forEach(m => this.bus.send(dev.out, m, { gap: d.sendDelay })); return true; }
      return this.bus.send(dev.out, bytes, Object.assign({ gap: bytes[0] === 0xf0 && bytes.length > 64 ? d.sendDelay : 0 }, opts));
    }
    request(dev, what) {
      const d = this.driverOf(dev);
      if (dev.driver === 'native') { const N = O.native.msg; const f = { hello: N.hello, describe: N.describe, state: N.state, voice: N.preset }[what]; if (f) return this.sendTo(dev, f(dev.ch)); return false; }
      if (!d.requests || !d.requests[what]) return false;
      return this.sendTo(dev, d.requests[what](dev.ch));
    }
    setParam(dev, index, value, opts = {}) {
      const d = this.driverOf(dev);
      if (dev.edit) dev.edit[index] = value;
      if (dev.driver === 'native') return this.sendTo(dev, O.native.msg.set(dev.ch, index, value), { key: dev.uid + ':' + index });
      if (!d.editor || !d.editor.paramChange) return false;
      return this.sendTo(dev, d.editor.paramChange(index, value, dev.ch), { key: dev.uid + ':' + index });
    }
    sendVoice(dev, data) {
      const d = this.driverOf(dev);
      if (dev.driver === 'native') return this.sendTo(dev, O.native.msg.presetData(dev.ch, 'FROM 0MN1', data, O.native.CMD.LOAD));
      if (!d.editor) return false;
      if (data) dev.edit = Uint8Array.from(data);
      return this.sendTo(dev, d.editor.voiceMessage(dev.edit, dev.ch));
    }

    /* ---------- Empfangen ---------- */
    incoming(port, bytes, ts) {
      if (bytes[0] !== 0xf0) return;
      for (const dev of this.devices.filter(d => d.in === port)) {
        const d = this.driverOf(dev);
        const cap = this.captures.get(dev.uid);
        if (cap) { cap.msgs.push(bytes); cap.last = this.bus.now(); this.emit('capture', { uid: dev.uid, count: cap.msgs.length, bytes: cap.msgs.reduce((a, m) => a + m.length, 0) }); }
        const r = d.classify(bytes);
        if (!r || dev.driver === 'generic' && !cap) { continue; }
        dev.online = true; dev.lastSeen = this.bus.now();
        if (r.kind === 'native') this.nativeIn(dev, r.native);
        if (r.kind === 'voice' && r.patches && r.patches[0].data && d.editor !== undefined || (r.kind === 'voice' && dev.driver === 'native')) {
          if (dev.driver === 'native') { if (r.patches[0].data) r.patches[0].data.forEach((v, i) => { if (dev.edit && i < dev.edit.length) dev.edit[i] = v; }); }
          else if (r.ok) { dev.edit = Uint8Array.from(r.patches[0].data); if (r.part === 'vced' && dev.aced) d.editor.mergeAced(dev.edit, dev.aced); }
          this.emit('edit', { uid: dev.uid });
        }
        if (r.kind === 'aced' && r.ok) { dev.aced = r.aced; if (dev.edit && d.editor.mergeAced) { d.editor.mergeAced(dev.edit, r.aced); this.emit('edit', { uid: dev.uid }); } }
        this.emit('rx', { uid: dev.uid, result: r, bytes });
      }
    }
    nativeIn(dev, p) {
      const C = O.native.CMD;
      if (p.cmd === C.HELLO) { dev.info = p.json; if (dev.name === 'FM-1 (0MN1 Native)' && p.json && p.json.fw) dev.name = 'FM-1 · ' + p.json.fw; this.emit('devices'); this.request(dev, 'describe'); }
      if (p.cmd === C.DESC && p.json && p.json.params) {
        dev.params = p.json.params.map((q, i) => ({ index: i, group: q.g || 'MAIN', name: q.n, min: q.min || 0, max: q.max != null ? q.max : 127 }));
        dev.edit = new Uint16Array(dev.params.length); p.json.params.forEach((q, i) => (dev.edit[i] = q.def || 0));
        this.emit('edit', { uid: dev.uid }); this.request(dev, 'state');
      }
      if (p.cmd === C.STATE && dev.edit) { p.values.forEach((v, i) => { if (i < dev.edit.length) dev.edit[i] = v; }); this.emit('edit', { uid: dev.uid }); }
      if (p.cmd === C.SET && dev.edit && p.index < dev.edit.length) { dev.edit[p.index] = p.value; const m = this.mods.find(m => m.uid === dev.uid && m.index === p.index); if (m) m.base = p.value; this.emit('param', { uid: dev.uid, index: p.index }); }
    }

    /* ---------- Dumps aufnehmen ---------- */
    startCapture(uid, quietMs = 2500) {
      const cap = { msgs: [], started: this.bus.now(), last: this.bus.now(), quietMs };
      this.captures.set(uid, cap); this.emit('capture', { uid, count: 0, bytes: 0, active: true });
      return new Promise(resolve => {
        const check = () => {
          const c = this.captures.get(uid); if (c !== cap) return resolve(null);
          const idle = this.bus.now() - cap.last;
          if ((cap.msgs.length && idle > quietMs) || cap.stop) { this.captures.delete(uid); this.emit('capture', { uid, done: true, count: cap.msgs.length }); return resolve(cap.msgs.length ? this.describeCapture(uid, cap.msgs) : null); }
          setTimeout(check, 100);
        };
        setTimeout(check, 100);
      });
    }
    stopCapture(uid) { const c = this.captures.get(uid); if (c) c.stop = true; }
    describeCapture(uid, msgs) {
      const dev = this.get(uid); const d = this.driverOf(dev);
      let bad = 0; const patches = []; let kind = 'dump';
      for (const m of msgs) { const r = d.classify(m) || {}; if (r.ok === false) bad++; if (r.patches) patches.push(...r.patches); if (r.kind === 'bank') kind = 'bank'; else if (r.kind === 'voice' && msgs.length <= 2 && kind !== 'bank') kind = 'voice'; }
      return { uid, driver: d.id, device: dev.name, kind, msgs, bytes: S.joinSysex(msgs), bad, patches };
    }

    /* ---------- Modulation per SysEx ---------- */
    // shape: sine | triangle | square | saw | random | drift   rate: Hz   depth: 0–1 (Anteil des Wertebereichs)
    modulate(uid, index, opts) {
      const dev = this.get(uid); const prm = dev.params.find(p => p.index === index); if (!prm) return null;
      this.unmodulate(uid, index);
      const m = Object.assign({ uid, index, shape: 'sine', rate: 0.5, depth: 0.25, base: dev.edit[index], phase: 0, rnd: 0, rndTarget: 0, last: -1 }, opts);
      this.mods.push(m); this.startMods(); this.emit('mods'); return m;
    }
    unmodulate(uid, index) {
      const m = this.mods.find(m => m.uid === uid && m.index === index); if (!m) return;
      this.mods = this.mods.filter(x => x !== m); const dev = this.get(uid); if (dev) this.setParam(dev, index, m.base); this.emit('mods');
    }
    modValue(m, dt) {
      m.phase = (m.phase + m.rate * dt) % 1; const ph = m.phase;
      let w;
      switch (m.shape) {
        case 'triangle': w = 1 - 4 * Math.abs(ph - 0.5); break;
        case 'square': w = ph < 0.5 ? 1 : -1; break;
        case 'saw': w = 2 * ph - 1; break;
        case 'random': if (ph < m.lastPh) m.rnd = Math.random() * 2 - 1; w = m.rnd; break;
        case 'drift': if (ph < m.lastPh) m.rndTarget = Math.random() * 2 - 1; m.rnd += (m.rndTarget - m.rnd) * Math.min(1, dt * m.rate * 3); w = m.rnd; break;
        default: w = Math.sin(ph * 2 * Math.PI);
      }
      m.lastPh = ph; return w;
    }
    tickMods(dt) {
      for (const m of this.mods) {
        const dev = this.get(m.uid); if (!dev) continue; const prm = dev.params.find(p => p.index === m.index);
        const span = prm.max - prm.min; const w = this.modValue(m, dt);
        const v = Math.round(Math.max(prm.min, Math.min(prm.max, m.base + w * m.depth * span)));
        m.live = v;
        if (v !== m.last) { m.last = v; this.setParam(dev, m.index, v); dev.edit[m.index] = m.base; }
      }
      if (this.mods.length) this.emit('modtick');
    }
    startMods() {
      if (this.modTimer || typeof setInterval === 'undefined') return;
      let last = this.bus.now();
      this.modTimer = setInterval(() => { const t = this.bus.now(); this.tickMods((t - last) / 1000); last = t; if (!this.mods.length) { clearInterval(this.modTimer); this.modTimer = null; } }, 40);
    }

    /* ---------- Erkennung ---------- */
    async scan() {
      const found = [];
      const off = this.bus.on((port, bytes) => {
        // a synth from the shared descriptions (synths/*.json) knows its own reply - also one shorter than the
        // standard's (the Take 5 sends 3 version bytes, not 4): its own profile, not the generic one
        const own = bytes[1] === 0x7e && O.drivers.find(d => d.identify && d.identify(Array.from(bytes)));
        if (own) { found.push({ port, driver: own.id, ch: bytes[2] < 16 ? bytes[2] : 0, label: own.maker + ' ' + own.name }); return; }   // (the reply's byte 2: its MIDI channel)
        const id = S.parseIdentity(bytes);
        if (id) { found.push({ port, identity: id, label: S.mfrName(id.mfr) }); return; }
        const n = O.native.parse(bytes);
        if (n && n.cmd === O.native.CMD.HELLO) { found.push({ port, driver: 'native', unit: n.unit, label: 'FM-1 · ' + ((n.json && n.json.fw) || 'Native'), info: n.json }); return; }
        if (bytes[1] === 0x43 && (bytes[2] & 0xf0) === 0) {
          for (const did of ['dx7', 'tx81z']) { const r = driver(did).classify(bytes); if (r) { found.push({ port, driver: did, ch: bytes[2] & 15, label: driver(did).name }); break; } }
        }
      });
      for (const out of this.bus.outputs.values()) {
        this.bus.send(out.id, S.IDENTITY_REQUEST);
        this.bus.send(out.id, O.native.msg.hello(0x7f));
        this.bus.send(out.id, driver('tx81z').requests.voice(0), { gap: 200 });
        this.bus.send(out.id, driver('dx7').requests.voice(0), { gap: 200 });
      }
      await new Promise(r => setTimeout(r, 2200));
      off();
      // Zum Eingang den passenden Ausgang suchen (gleicher Name).
      return found.map(f => {
        const inName = this.bus.inputs.get(f.port) ? this.bus.inputs.get(f.port).name : f.port;
        const out = [...this.bus.outputs.values()].find(o => o.id === f.port || o.name === inName);
        if (f.identity) {
          const m = f.identity.mfr[0];
          f.driver = m === 0x41 ? 'jv2080' : m === 0x42 ? 'microkorg' : m === 0x18 ? 'proteus2000' : m === 0x07 ? 'k2500' : m === 0x3f ? 'quasar' : 'generic';
          f.ch = f.identity.deviceId === 0x7f ? 0 : f.identity.deviceId;
        }
        return Object.assign(f, { in: f.port, out: out ? out.id : null, inName });
      }).filter((f, i, a) => a.findIndex(x => x.in === f.in && x.driver === f.driver && x.unit === f.unit) === i);
    }

    /* ---------- SysEx-Test ---------- */
    async sysexTest(uid) {
      const dev = this.get(uid); const d = this.driverOf(dev); const t0 = this.bus.now();
      const report = { device: dev.name, steps: [], verdict: 'fail', hints: [] };
      if (!dev.out) { report.hints.push('noOut'); return report; }
      if (!dev.in) report.hints.push('noIn');
      const req = dev.driver === 'native' ? O.native.msg.hello(dev.ch) : d.requests ? Object.values(d.requests)[0](dev.ch) : S.IDENTITY_REQUEST;
      const wait = this.bus.waitFor(port => port === dev.in, 3500);
      this.bus.send(dev.out, req);
      report.steps.push({ step: 'sent', bytes: req.length });
      const got = await wait;
      const sys = got.filter(x => x.bytes[0] === 0xf0);
      if (!sys.length) { report.hints.push(dev.in ? 'noReply' : 'noIn'); if (!d.requests && dev.driver !== 'native') report.hints.push('noRequestSupport'); if (d.description) report.hints.push('swtdSysex'); return report; }
      report.rtt = Math.round(sys[0].ts - t0);
      let truncated = 0, badSum = 0, okCount = 0;
      for (const x of sys) { const r = d.classify(x.bytes); if (!r) continue; if (r.ok === false) badSum++; else okCount++; }
      const sizes = sys.map(x => x.bytes.length);
      if (sizes.some(s => s === 256 || s === 128 || s === 1024)) truncated++;
      report.steps.push({ step: 'received', messages: sys.length, sizes });
      if (badSum) { report.verdict = 'corrupt'; report.hints.push('checksum'); }
      else if (truncated && !okCount) { report.verdict = 'corrupt'; report.hints.push('truncated'); }
      else if (okCount) report.verdict = 'ok';
      else { report.verdict = 'unknown'; report.hints.push('foreign'); }
      if (report.verdict === 'ok') { dev.online = true; dev.lastSeen = this.bus.now(); this.emit('devices'); }
      return report;
    }
    // Kabel-Schleife: Ausgang direkt mit Eingang verbinden – prüft, ob das Interface große SysEx sauber durchreicht.
    async loopbackTest(outId, inId, size = 4096) {
      const data = Array.from({ length: size }, (_, i) => (i * 37 + 11) & 0x7f);
      const msg = [0xf0, 0x7d, 0x30, 0x4d, 0x31, 0x7e, 0x7e, ...data, 0xf7];
      const wait = this.bus.waitFor((port, b) => port === inId && b[0] === 0xf0 && b[1] === 0x7d, 4000);
      const t0 = this.bus.now(); this.bus.send(outId, msg);
      const got = await wait;
      if (!got.length) return { ok: false, reason: 'nothing' };
      const all = S.joinSysex(got.map(x => x.bytes));
      const ok = all.length === msg.length && all.every((b, i) => b === msg[i]);
      return { ok, reason: ok ? 'clean' : all.length < msg.length ? 'truncated' : 'changed', received: all.length, expected: msg.length, ms: Math.round(got[got.length - 1].ts - t0) };
    }
  }

  O.Studio = Studio;
  O.driver = driver;
})(typeof globalThis !== 'undefined' ? globalThis : window);
