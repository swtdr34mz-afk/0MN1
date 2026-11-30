// 0MN1 – MIDI-Transport: WebMIDI + virtuelle Geräte, Sende-Bus mit Tempolimit pro Port.
// Der Bus fasst Parameteränderungen zusammen (nur der neueste Wert je Parameter wird gesendet),
// damit Modulation per SysEx alte Synths nicht überfährt.
(function (g) {
  const O = g.OMNI = g.OMNI || {};

  class Port {
    constructor(id, name, rate) { this.id = id; this.name = name; this.rate = rate; this.queue = []; this.tokens = 256; this.last = 0; this.sentBytes = 0; this.gapUntil = 0; }
  }

  class MidiBus {
    constructor() {
      this.access = null; this.outputs = new Map(); this.inputs = new Map(); this.virtual = new Map();
      this.listeners = new Set(); this.portListeners = new Set(); this.status = 'off'; this.error = '';
      this.timer = null; this.now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    }
    async enable() {
      if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) { this.status = 'unsupported'; this.emitPorts(); return false; }
      try {
        this.access = await navigator.requestMIDIAccess({ sysex: true });
        this.access.onstatechange = () => this.scan();
        this.status = 'on'; this.scan(); return true;
      } catch (e) { this.status = 'denied'; this.error = e && e.message || String(e); this.emitPorts(); return false; }
    }
    scan() {
      if (this.access) {
        for (const out of this.access.outputs.values()) if (!this.outputs.has(out.id)) this.outputs.set(out.id, Object.assign(new Port(out.id, out.name, 3125), { dev: out }));
        for (const [id, p] of this.outputs) if (p.dev && !Array.from(this.access.outputs.keys()).includes(id)) this.outputs.delete(id);
        for (const inp of this.access.inputs.values()) {
          if (!this.inputs.has(inp.id)) { this.inputs.set(inp.id, { id: inp.id, name: inp.name, dev: inp }); inp.onmidimessage = e => this.receive(inp.id, e.data, e.timeStamp); }
        }
        for (const id of Array.from(this.inputs.keys())) if (this.inputs.get(id).dev && !this.access.inputs.has(id)) this.inputs.delete(id);
      }
      this.emitPorts();
    }
    // Virtuelles Gerät: eigener Ein- und Ausgang mit gleichem Namen.
    addVirtual(device) {
      const id = 'virtual:' + device.name;
      this.virtual.set(id, device);
      this.outputs.set(id, new Port(id, device.name, 1e6));
      this.inputs.set(id, { id, name: device.name, virtual: true });
      this.emitPorts();
      return id;
    }
    removeVirtual() { for (const id of this.virtual.keys()) { this.outputs.delete(id); this.inputs.delete(id); } this.virtual.clear(); this.emitPorts(); }
    emitPorts() { this.portListeners.forEach(f => f()); }
    onPorts(f) { this.portListeners.add(f); return () => this.portListeners.delete(f); }
    on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
    receive(portId, data, ts) { const bytes = data instanceof Uint8Array ? data : Uint8Array.from(data); this.listeners.forEach(f => f(portId, bytes, ts == null ? this.now() : ts)); }

    // Senden. opts.key: gleichartige, noch wartende Nachrichten werden ersetzt (Modulation).
    // opts.gap: Pause nach der Nachricht in ms (alte Synths brauchen Zeit zum Verarbeiten).
    send(portId, bytes, opts = {}) {
      const p = this.outputs.get(portId); if (!p) return false;
      const msg = { bytes: Uint8Array.from(bytes), key: opts.key, gap: opts.gap || 0 };
      if (msg.key) { const i = p.queue.findIndex(q => q.key === msg.key); if (i >= 0) { p.queue[i] = msg; return true; } }
      p.queue.push(msg); this.pump(); return true;
    }
    pending(portId) { const p = this.outputs.get(portId); return p ? p.queue.reduce((a, q) => a + q.bytes.length, 0) : 0; }
    setRate(portId, bytesPerSec) { const p = this.outputs.get(portId); if (p) p.rate = bytesPerSec; }
    pump() {
      const t = this.now(); let wait = Infinity;
      for (const p of this.outputs.values()) {
        p.tokens = Math.min(Math.max(256, p.rate / 20), p.tokens + (t - p.last) * p.rate / 1000); p.last = t;
        while (p.queue.length) {
          if (t < p.gapUntil) { wait = Math.min(wait, p.gapUntil - t); break; }
          const m = p.queue[0]; const need = Math.min(m.bytes.length, 256);
          if (p.tokens < need) { wait = Math.min(wait, (need - p.tokens) * 1000 / p.rate); break; }
          p.queue.shift(); p.tokens -= m.bytes.length; p.sentBytes += m.bytes.length;
          if (m.gap) p.gapUntil = t + m.gap;
          this.transmit(p, m.bytes);
        }
      }
      clearTimeout(this.timer);
      if (wait !== Infinity) this.timer = setTimeout(() => this.pump(), Math.max(1, Math.ceil(wait)));
    }
    transmit(p, bytes) {
      this.listeners.forEach(f => f.out && f.out(p.id, bytes));
      this.outListeners && this.outListeners.forEach(f => f(p.id, bytes));
      const v = this.virtual.get(p.id);
      if (v) { setTimeout(() => v.receive(bytes, reply => setTimeout(() => this.receive(p.id, Uint8Array.from(reply)), 15)), 1); return; }
      try { p.dev.send(bytes); } catch (e) { this.error = e.message; }
    }
    onOut(f) { (this.outListeners = this.outListeners || new Set()).add(f); return () => this.outListeners.delete(f); }

    // Auf passende Antwort warten (für Anfragen, Tests, Erkennung).
    waitFor(match, ms = 1500) {
      return new Promise(resolve => {
        const got = [];
        const off = this.on((port, bytes, ts) => { if (match(port, bytes)) got.push({ port, bytes, ts }); });
        setTimeout(() => { off(); resolve(got); }, ms);
      });
    }
  }

  // Gleiches Gerät → gleicher Name auf Ein- und Ausgang. Findet zum Ausgang den passenden Eingang.
  MidiBus.prototype.matchingInput = function (outId) {
    const out = this.outputs.get(outId); if (!out) return null;
    if (this.inputs.has(outId)) return outId;
    const norm = s => s.toLowerCase().replace(/\b(in|out|input|output|midi)\b/g, '').replace(/[^a-z0-9]/g, '');
    for (const inp of this.inputs.values()) if (norm(inp.name) === norm(out.name)) return inp.id;
    return null;
  };

  O.MidiBus = MidiBus;
})(typeof globalThis !== 'undefined' ? globalThis : window);
