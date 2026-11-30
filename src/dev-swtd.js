// 0MN1 – Geräte aus den gemeinsamen Synth-Beschreibungen ("swtd-synth/1", synths/*.json).
// Dieselben Dateien liegen in den swtdr34mz-Plugins (swtd-hw/synths/, die Quelle: FAKE5); dort steuert die
// Hardware-Verbindung damit den echten Synth. Hier wird daraus ein Librarian-Profil: Anfragen, Dumps erkennen,
// Namen lesen. Die NRPN-Tabelle (mit den Byte-Stellen im Dump) steht für den Editor bereit (driver.description).
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  O.drivers = O.drivers || [];

  // "F0 01 35 02 {bank} {prog} {data} F7" → Token: Zahl, oder 'bank' | 'prog' | 'data' | '*'
  const tpl = s => String(s || '').trim().split(/\s+/).filter(Boolean).map(w =>
    w === '{bank}' ? 'bank' : w === '{prog}' ? 'prog' : w === '{data}' ? 'data' : w === '??' ? '*' : parseInt(w, 16));
  const build = (t, bank = 0, prog = 0, data = []) => t.flatMap(x => x === 'bank' ? [bank & 0x7f] : x === 'prog' ? [prog & 0x7f] : x === 'data' ? data : x === '*' ? [0x7f] : [x]);

  // passt die Nachricht zur Vorlage? → { bank, prog, data } oder null
  function match(t, m) {
    let i = 0; const r = { bank: -1, prog: -1, data: null };
    for (let k = 0; k < t.length; k++) {
      const x = t[k];
      if (x === 'data') { const rest = t.length - k - 1; if (m.length < i + rest) return null; r.data = m.slice(i, m.length - rest); i = m.length - rest; continue; }
      if (i >= m.length) return null;
      if (typeof x === 'number' && m[i] !== x) return null;
      if (x === 'bank') r.bank = m[i];
      if (x === 'prog') r.prog = m[i];
      i++;
    }
    return i === m.length ? r : null;
  }

  // Sequentials MS-Bit-Format: 8 Byte tragen 7, das erste die obersten Bits
  function unpackMsbit7(d) {
    const out = [];
    for (let k = 0; k < d.length; k += 8) { const hb = d[k]; for (let j = 0; j < 7 && k + 1 + j < d.length; j++) out.push(d[k + 1 + j] | (((hb >> j) & 1) << 7)); }
    return out;
  }
  function packMsbit7(raw) {
    const out = [];
    for (let k = 0; k < raw.length; k += 7) { const n = Math.min(7, raw.length - k); let hb = 0; for (let j = 0; j < n; j++) hb |= ((raw[k + j] >> 7) & 1) << j; out.push(hb); for (let j = 0; j < n; j++) out.push(raw[k + j] & 0x7f); }
    return out;
  }

  function driverFrom(desc) {
    const sx = desc.sysex || {};
    // (inquiryReply is a template too)
    const T = { reqEdit: tpl(sx.requestEdit), reqProg: tpl(sx.requestProgram), edit: tpl(sx.editDump), prog: tpl(sx.programDump), inqReply: tpl(sx.inquiryReply) };
    const nameOf = raw => {
      if (!(sx.nameAt >= 0)) return '';
      let s = ''; for (let i = 0; i < (sx.nameLength || 0); i++) { const c = raw[sx.nameAt + i]; if (!c) break; s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' '; }
      return s.trim();
    };
    const requests = {};
    if (T.reqEdit.length) requests.edit = () => build(T.reqEdit);
    return {
      id: desc.id, maker: desc.maker, name: desc.name, models: [desc.name], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 120, verified: false,
      note: 'From the shared swtd-synth description (the one FAKE5 uses with a real ' + desc.name + '). Dumps are kept exactly as they come; the NRPN table is ready for the editor.',
      manualDump: 'Switch MIDI SysEx on in the ' + desc.name + "'s globals (and its cable, USB or MIDI, as connected), then send a program from the synth or use REQUEST: EDIT.",
      description: desc,
      requests,
      requestProgram: (bank, prog, base = sx.programBase || 0) => build(T.reqProg, bank, prog + base),
      unpack: unpackMsbit7, pack: packMsbit7,
      // the device inquiry's reply is this synth's (its start, "??" any byte)?
      identify: m => T.inqReply.length > 0 && m.length >= T.inqReply.length && T.inqReply.every((x, i) => typeof x !== 'number' || m[i] === x),
      classify: m => {
        const a = Array.from(m);
        let r = match(T.prog, a), kind = 'voice';
        if (!r) { r = match(T.edit, a); kind = 'voice'; }
        if (!r || !r.data || !r.data.length) return null;
        const raw = unpackMsbit7(r.data);
        const ok = !(sx.dataBytes > 0) || raw.length + 8 >= sx.dataBytes;
        const where = r.bank >= 0 ? ' (B' + (r.bank + 1) + ' P' + (r.prog - (sx.programBase || 0) + 1) + ')' : '';
        return { kind, ok, label: nameOf(raw) + where, patches: [{ name: nameOf(raw) || 'Untitled' }] };
      }
    };
  }

  O.swtdSynth = { driverFrom, unpackMsbit7, packMsbit7, match, tpl, build };

  // die Beschreibungen: im Browser von build.js eingebettet, in Node aus synths/ gelesen
  let descs = O.swtdSynthDescriptions || [];
  if (!descs.length && typeof require !== 'undefined') {
    try {
      const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'synths');
      descs = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    } catch (e) { descs = []; }
  }
  descs.filter(d => d && d.format === 'swtd-synth/1').forEach(d => { if (!O.drivers.find(x => x.id === d.id)) O.drivers.push(driverFrom(d)); });
})(typeof window !== 'undefined' ? window : globalThis);
