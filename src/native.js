// 0MN1 Native – eigenes SysEx-Protokoll für Geräte, die sich selbst beschreiben
// (swtdr34mz-FM-1-Mods, später auch die eigenen Plugins). Spezifikation: docs/0MN1-NATIVE.md
//
// Rahmen:  F0 7D 30 4D 31 <unit> <cmd> <payload…> F7     (7D = nicht-kommerzielle ID, "0M1" als Kennung)
//   unit 0–15 (jedes Gerät eigene Nummer), 7F = an alle
//   01 HELLO?      → 02 HELLO   payload: JSON {"fw","ver","dev","name"}
//   03 DESCRIBE?   → 04 DESCRIBE payload: JSON {"params":[{"n","g","min","max","def"}…]}   (Index = Position)
//   05 STATE?      → 06 STATE   payload: Werte, je 2 Byte (14 Bit, LSB zuerst)
//   07 SET         payload: Index (2 Byte) + Wert (2 Byte)          – auch vom Gerät gesendet, wenn am Gerät gedreht wird
//   08 PRESET?     → 09 PRESET  payload: Name (16 ASCII) + Daten 8/7-kodiert
//   0A LOAD        payload wie 09 – Gerät übernimmt das Preset
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const S = O.sysex;
  const HEAD = [0xf0, 0x7d, 0x30, 0x4d, 0x31];
  const CMD = { HELLO_Q: 1, HELLO: 2, DESC_Q: 3, DESC: 4, STATE_Q: 5, STATE: 6, SET: 7, PRESET_Q: 8, PRESET: 9, LOAD: 10 };

  const ascii = s => Array.from(s, c => { const x = c.charCodeAt(0); return x < 128 ? x : 63; });
  const fromAscii = b => String.fromCharCode(...b);
  const frame = (unit, cmd, payload = []) => [...HEAD, unit & 0x7f, cmd, ...payload, 0xf7];
  const u14 = v => [v & 0x7f, (v >> 7) & 0x7f];
  const r14 = (b, i) => b[i] | (b[i + 1] << 7);

  function parse(m) {
    if (m.length < 8) return null;
    for (let i = 0; i < 5; i++) if (m[i] !== HEAD[i]) return null;
    const unit = m[5], cmd = m[6], p = m.slice(7, m.length - 1);
    const out = { unit, cmd, payload: p };
    try {
      if (cmd === CMD.HELLO || cmd === CMD.DESC) out.json = JSON.parse(fromAscii(p));
      if (cmd === CMD.STATE) { out.values = []; for (let i = 0; i + 1 < p.length; i += 2) out.values.push(r14(p, i)); }
      if (cmd === CMD.SET) { out.index = r14(p, 0); out.value = r14(p, 2); }
      if (cmd === CMD.PRESET || cmd === CMD.LOAD) { out.name = S.asciiName(p, 0, 16); out.data = S.korgDecode(Array.from(p.slice(16))); }
    } catch (e) { out.error = 'bad payload'; }
    return out;
  }

  const msg = {
    hello: unit => frame(unit, CMD.HELLO_Q), describe: unit => frame(unit, CMD.DESC_Q), state: unit => frame(unit, CMD.STATE_Q), preset: unit => frame(unit, CMD.PRESET_Q),
    set: (unit, index, value) => frame(unit, CMD.SET, [...u14(index), ...u14(value)]),
    helloReply: (unit, info) => frame(unit, CMD.HELLO, ascii(JSON.stringify(info))),
    describeReply: (unit, params) => frame(unit, CMD.DESC, ascii(JSON.stringify({ params }))),
    stateReply: (unit, values) => frame(unit, CMD.STATE, values.flatMap(u14)),
    presetData: (unit, name, data, cmd = CMD.PRESET) => { const n = new Array(16).fill(32); S.writeName(n, 0, 16, name); return frame(unit, cmd, [...n, ...S.korgEncode(Array.from(data))]); }
  };

  O.native = { HEAD, CMD, parse, msg };

  O.drivers = O.drivers || [];
  O.drivers.unshift({
    id: 'native', maker: 'swtdr34mz', name: 'FM-1 (0MN1 Native)', models: ['M-Vave FM-1 with swtdr34mz mod', 'Any 0MN1 Native device'], level: 'native', channelLabel: 'UNIT', sendDelay: 5,
    note: 'The device describes itself: 0MN1 builds the editor automatically from the parameter list the mod sends. Works with several FM-1s at once (each mod has its own UNIT number).',
    manualDump: 'Install a swtdr34mz mod with 0MN1 Native support and connect the FM-1 via USB. 0MN1 finds it by itself.',
    classify: m => { const p = parse(m); return p ? { kind: p.cmd === CMD.PRESET ? 'voice' : 'native', ok: !p.error, native: p, patches: p.name ? [{ name: p.name, data: p.data }] : undefined } : null; }
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
