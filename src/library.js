// 0MN1 – Librarian-Speicher. IndexedDB im Browser, Speicher im RAM für Node/Tests.
// Eintrag: { id, driver, device, kind, name, tags[], created, bytes(Uint8Array), patches[{name}] }
(function (g) {
  const O = g.OMNI = g.OMNI || {};

  class Library {
    constructor() { this.items = []; this.db = null; this.listeners = new Set(); }
    on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
    emit() { this.listeners.forEach(f => f()); }
    async open() {
      if (typeof indexedDB === 'undefined') return;
      this.db = await new Promise(res => {
        const r = indexedDB.open('0mn1', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('lib', { keyPath: 'id' });
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      });
      if (!this.db) return;
      this.items = await new Promise(res => { const q = this.db.transaction('lib').objectStore('lib').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
      this.items.sort((a, b) => b.created - a.created); this.emit();
    }
    put(item) {
      item = Object.assign({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tags: [], created: Date.now() }, item);
      item.bytes = Uint8Array.from(item.bytes);
      const i = this.items.findIndex(x => x.id === item.id);
      if (i >= 0) this.items[i] = item; else this.items.unshift(item);
      if (this.db) this.db.transaction('lib', 'readwrite').objectStore('lib').put(item);
      this.emit(); return item;
    }
    remove(id) { this.items = this.items.filter(x => x.id !== id); if (this.db) this.db.transaction('lib', 'readwrite').objectStore('lib').delete(id); this.emit(); }
    search(q, driverId) {
      q = (q || '').toLowerCase().trim();
      return this.items.filter(x => (!driverId || x.driver === driverId) && (!q || [x.name, x.device, x.kind, ...(x.tags || []), ...((x.patches || []).map(p => p.name))].join(' ').toLowerCase().includes(q)));
    }
  }

  // Automatische Schlagworte aus Patch-Namen (z. B. „E.PIANO“ → keys) – hilft beim Suchen in großen Sammlungen.
  const TAGS = [[/pian|e\.?p|rhod|wurl|keys|clav/i, 'keys'], [/bass/i, 'bass'], [/str|violin|cello|orch/i, 'strings'], [/brass|horn|trump|trbn/i, 'brass'], [/pad|atmo|space|choir|vox/i, 'pad'], [/lead|solo|sync/i, 'lead'], [/bell|tub|chime|glock|marimba|vibe|celest/i, 'bells'], [/organ|orgn/i, 'organ'], [/drum|kick|snare|perc|tom|hat/i, 'drums'], [/fx|noise|sfx|wind/i, 'fx'], [/guit|gtr|pluck|harp/i, 'pluck'], [/flut|sax|clar|oboe|reed|harmon/i, 'wind']];
  const autoTags = names => { const out = new Set(); for (const n of names) for (const [re, t] of TAGS) if (re.test(n)) out.add(t); return [...out]; };

  O.Library = Library;
  O.autoTags = autoTags;
})(typeof globalThis !== 'undefined' ? globalThis : window);
