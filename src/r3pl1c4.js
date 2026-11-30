// 0MN1 – R3PL1C4 LINK. When the R3PL1C4 plugin / app runs on this computer, a dock shows its target, the match and
// the tips next to the editor. After every knob turned in 0MN1 it plays the target note on the selected synth, so
// R3PL1C4 hears the new sound and the match follows live. R3PL1C4 only listens on 127.0.0.1 (ports 47310–47313).
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const PORTS = [47310, 47311, 47312, 47313];
  const TXT = {
    en: { title: 'R3PL1C4', listen: 'Listen', play: 'Play', auto: 'Play after edits', target: 'Target', hold: 'hold', match: 'match',
          noTry: 'Rebuild the target, then turn a knob here: 0MN1 plays the note and R3PL1C4 scores it.', autoPlayOn: 'R3PL1C4 plays the synth itself (AUTO-PLAY).',
          noSynth: 'Pick the synth in the studio first.', hide: 'Hide' },
    de: { title: 'R3PL1C4', listen: 'Anhören', play: 'Spielen', auto: 'Nach Änderungen spielen', target: 'Ziel', hold: 'halten', match: 'Treffer',
          noTry: 'Bau das Ziel nach und dreh hier an einem Regler: 0MN1 spielt die Note und R3PL1C4 bewertet sie.', autoPlayOn: 'R3PL1C4 spielt den Synth selbst (AUTO-PLAY).',
          noSynth: 'Wähl zuerst den Synth im Studio.', hide: 'Ausblenden' }
  };
  const tt = k => (TXT[O.lang ? O.lang() : 'en'] || TXT.en)[k] || TXT.en[k];

  class R3Link {
    constructor(studio, bus, getDevice) {
      this.studio = studio; this.bus = bus; this.getDevice = getDevice;
      this.port = null; this.state = null; this.lastOk = 0; this.timer = null; this.debounce = null; this.playing = null;
      this.auto = true; this.hidden = false; this.listeners = new Set();
      try { this.auto = localStorage.getItem('0mn1.r3.auto') !== '0'; } catch (e) { /* no storage */ }
    }
    on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
    emit() { this.listeners.forEach(f => f(this)); }
    get connected() { return !!this.state && Date.now() - this.lastOk < 5000; }

    start() {
      // every knob turned in 0MN1 (not the LFOs) schedules a new try
      const set = this.studio.setParam.bind(this.studio);
      this.studio.setParam = (dev, index, value, opts) => {
        const r = set(dev, index, value, opts);
        if (!this.studio.mods.some(m => m.uid === dev.uid && m.index === index)) this.edited(dev);
        return r;
      };
      const voice = this.studio.sendVoice.bind(this.studio);
      this.studio.sendVoice = (dev, data) => { const r = voice(dev, data); this.edited(dev); return r; };
      this.poll();
    }

    async fetchState(port) {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const to = setTimeout(() => ctl && ctl.abort(), 800);
      try {
        const r = await fetch(`http://127.0.0.1:${port}/r3pl1c4/state`, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
        if (!r.ok) return null;
        const j = await r.json();
        return j && j.app === 'R3PL1C4' ? j : null;
      } catch (e) { return null; } finally { clearTimeout(to); }
    }

    async poll() {
      clearTimeout(this.timer);
      let st = null;
      if (this.port) st = await this.fetchState(this.port);
      if (!st) { this.port = null; for (const p of PORTS) { st = await this.fetchState(p); if (st) { this.port = p; break; } } }
      const was = this.connected, seq = this.state && this.state.seq;
      if (st) { this.state = st; this.lastOk = Date.now(); }
      if (st ? (!was || st.seq !== seq || st.phase !== (this.prevPhase || '')) : was) this.emit();
      this.prevPhase = st && st.phase;
      // fast while connected, slow while looking
      this.timer = setTimeout(() => this.poll(), st ? 700 : 4000);
    }

    command(cmd) { if (this.port) fetch(`http://127.0.0.1:${this.port}/r3pl1c4/${cmd}`, { cache: 'no-store' }).catch(() => {}); }
    setAuto(on) { this.auto = on; try { localStorage.setItem('0mn1.r3.auto', on ? '1' : '0'); } catch (e) { /* no storage */ } this.emit(); }

    edited(dev) {
      if (!this.auto || !this.connected || !dev || !dev.out) return;
      clearTimeout(this.debounce);
      this.debounce = setTimeout(() => this.play(dev), 650);   // after the knob comes to rest
    }

    // play the target note on the synth (or let R3PL1C4 do it in AUTO-PLAY)
    play(dev) {
      const st = this.state; if (!st || !st.target) return false;
      if (st.autoPlay) { this.command('arm'); return true; }
      dev = dev || this.getDevice();
      if (!dev || !dev.out) return false;
      if (st.phase === 'recording' || st.phase === 'analysing' || st.phase === 'playing') { this.edited(dev); return true; }   // try again shortly
      const ch = (dev.ch || 0) & 15, note = Math.max(0, Math.min(127, st.target.note | 0));
      if (this.playing) { clearTimeout(this.playing.t); this.bus.send(this.playing.out, [0x80 | this.playing.ch, this.playing.note, 0]); }
      this.bus.send(dev.out, [0x90 | ch, note, 100]);
      const out = dev.out;
      this.playing = { out, ch, note, t: setTimeout(() => { this.bus.send(out, [0x80 | ch, note, 0]); this.playing = null; }, Math.max(200, (st.target.hold || 1.6) * 1000)) };
      return true;
    }

    // ---- the dock
    render(h) {
      if (!this.connected || this.hidden) return null;
      const st = this.state, tg = st.target || {};
      const m = typeof st.match === 'number' ? Math.round(st.match) : null;
      const stars = st.stars || 0;
      return h('div', { class: 'r3dock' },
        h('div', { class: 'r3-head' }, h('span', { class: 'lamp ok' }), h('b', {}, tt('title')), h('span', { class: 'r3-phase' }, st.phase || ''),
          h('button', { class: 'r3-x', title: tt('hide'), onclick: () => { this.hidden = true; this.emit(); } }, '×')),
        h('div', { class: 'r3-target' }, h('small', {}, tt('target') + ' · L' + (tg.level || 1)), h('div', { class: 'r3-name' }, tg.name || '—'),
          h('small', { class: 'muted' }, (tg.noteName || '') + ' · ' + tt('hold') + ' ' + (tg.hold != null ? (+tg.hold).toFixed(1) : '1.6') + ' s')),
        h('div', { class: 'r3-score' },
          h('div', { class: 'r3-pct' + (m != null && m >= 85 ? ' good' : '') }, m != null ? m + '%' : '--'),
          h('div', { class: 'r3-stars' }, [0, 1, 2].map(i => h('span', { class: i < stars ? 'on' : '' }, '★')))),
        (st.tips && st.tips.length) ? h('ol', { class: 'r3-tips' }, st.tips.slice(0, 3).map(x => h('li', {}, x)))
          : h('p', { class: 'muted r3-note' }, st.problem || (st.autoPlay ? tt('autoPlayOn') : tt('noTry'))),
        h('div', { class: 'r3-actions' },
          h('button', { class: 'btn small', onclick: () => this.command('listen') }, '▶ ', tt('listen')),
          h('button', { class: 'btn small', onclick: () => { if (!this.play()) O.toast && O.toast(tt('noSynth')); } }, '♪ ', tt('play')),
          h('label', { class: 'r3-auto' }, h('input', { type: 'checkbox', checked: this.auto ? true : null, onchange: e => this.setAuto(e.target.checked) }), tt('auto')))
      );
    }
  }

  O.R3Link = R3Link;
})(typeof globalThis !== 'undefined' ? globalThis : window);
