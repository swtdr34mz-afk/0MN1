// 0MN1 – virtuelle Geräte für den Demo-Modus (ohne Hardware ausprobieren) und für die Tests.
// Sie antworten wie echte Geräte auf Dump-Anfragen und Parameteränderungen.
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const S = O.sysex, N = O.native, Y = O.yamahaFm;

  function virtualDX7(ch = 0) {
    const bank = [];
    const names = ['E.PIANO 1', 'BRASS   1', 'TUB BELLS', 'BASS    1', 'STRINGS 1', 'MARIMBA', 'SYN-LEAD', 'HARMONICA'];
    for (let i = 0; i < 32; i++) {
      const c = Y.dxInitVoice();
      S.writeName(c, 145, 10, (names[i % names.length] + (i >= 8 ? ' ' + (Math.floor(i / 8) + 1) : '')).slice(0, 10));
      c[134] = (i * 5) % 32; c[135] = i % 8;
      for (let op = 0; op < 6; op++) { const d = op * 21; c[d] = 60 + ((i + op * 7) % 39); c[d + 1] = 30 + ((i * 3 + op) % 60); c[d + 4] = 99; c[d + 5] = 70 + (op * 5) % 29; c[d + 6] = 40 + (i + op) % 50; c[d + 16] = op >= 4 ? 99 : 50 + (i * 7 + op * 11) % 45; c[d + 18] = 1 + (op + i) % 4; }
      bank.push(c);
    }
    let edit = bank[0].slice();
    return {
      name: '0MN1 VIRTUAL DX7', kind: 'dx7',
      receive(m, reply) {
        if (m[0] !== 0xf0 || m[1] !== 0x43 || (m[2] & 15) !== ch) return;
        const sub = m[2] & 0xf0;
        if (sub === 0x20 && m[3] === 0x00) reply(Y.dxVoiceMsg(edit, ch));
        else if (sub === 0x20 && m[3] === 0x09) reply(Y.dxBankMsg(bank, ch));
        else if (sub === 0x10) { const idx = ((m[3] & 3) << 7) | m[4]; if (idx < 156) edit[idx] = m[5]; }
        else if (sub === 0x00 && m[3] === 0x00 && m.length === 163) edit = Uint8Array.from([...m.slice(6, 161), 0x3f]);
      },
      get edit() { return edit; }
    };
  }

  function virtualFM1(unit, fw) {
    const params = [
      { n: 'CUTOFF', g: 'HOME', min: 0, max: 127, def: 90 }, { n: 'RESO', g: 'HOME', min: 0, max: 127, def: 20 },
      { n: 'DRIVE', g: 'HOME', min: 0, max: 127, def: 10 }, { n: 'LEVEL', g: 'HOME', min: 0, max: 127, def: 100 },
      { n: 'ATTACK', g: 'ENV', min: 0, max: 127, def: 5 }, { n: 'DECAY', g: 'ENV', min: 0, max: 127, def: 60 },
      { n: 'SUSTAIN', g: 'ENV', min: 0, max: 127, def: 80 }, { n: 'RELEASE', g: 'ENV', min: 0, max: 127, def: 40 },
      { n: 'RATE', g: 'LFO', min: 0, max: 127, def: 30 }, { n: 'DEPTH', g: 'LFO', min: 0, max: 127, def: 0 },
      { n: 'SPACE', g: 'FX', min: 0, max: 127, def: 50 }, { n: 'ALGORITHM', g: 'SELECT', min: 0, max: 21, def: 0 }
    ];
    const values = params.map(p => p.def);
    return {
      name: '0MN1 VIRTUAL FM-1 #' + (unit + 1), kind: 'native',
      receive(m, reply) {
        const p = N.parse(m); if (!p || (p.unit !== unit && p.unit !== 0x7f)) return;
        if (p.cmd === N.CMD.HELLO_Q) reply(N.msg.helloReply(unit, { fw, ver: '0.1.0', dev: 'FM-1', name: fw }));
        if (p.cmd === N.CMD.DESC_Q) reply(N.msg.describeReply(unit, params));
        if (p.cmd === N.CMD.STATE_Q) reply(N.msg.stateReply(unit, values));
        if (p.cmd === N.CMD.SET && p.index < values.length) values[p.index] = p.value;
        if (p.cmd === N.CMD.PRESET_Q) reply(N.msg.presetData(unit, fw + ' INIT', values));
        if (p.cmd === N.CMD.LOAD) p.data.forEach((v, i) => { if (i < values.length) values[i] = v; });
      },
      values
    };
  }

  O.virtual = { virtualDX7, virtualFM1 };
})(typeof globalThis !== 'undefined' ? globalThis : window);
