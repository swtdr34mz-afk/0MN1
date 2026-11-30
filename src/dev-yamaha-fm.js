// 0MN1 – Yamaha FM: DX7 / TX7 (inkl. SuperMAX, Grey Matter E!) und TX81Z.
// Formate nach den Yamaha-MIDI-Implementierungen (VCED/VMEM/ACED).
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const S = O.sysex;

  /* ===================== DX7 / TX7 ===================== */
  // VCED (eine Stimme, ungepackt): 6 × 21 Operator-Bytes (OP6 zuerst), dann globale Werte, Name 145–154.
  const DX_OP = [
    ['R1', 99], ['R2', 99], ['R3', 99], ['R4', 99], ['L1', 99], ['L2', 99], ['L3', 99], ['L4', 99],
    ['BREAK', 99], ['L DEPTH', 99], ['R DEPTH', 99], ['L CURVE', 3], ['R CURVE', 3], ['RATE SCL', 7],
    ['AMS', 3], ['VEL SENS', 7], ['LEVEL', 99], ['MODE', 1], ['COARSE', 31], ['FINE', 99], ['DETUNE', 14]
  ];
  const DX_GLOBAL = [
    [126, 'P R1', 99], [127, 'P R2', 99], [128, 'P R3', 99], [129, 'P R4', 99],
    [130, 'P L1', 99], [131, 'P L2', 99], [132, 'P L3', 99], [133, 'P L4', 99],
    [134, 'ALGORITHM', 31, 1], [135, 'FEEDBACK', 7], [136, 'OSC SYNC', 1],
    [137, 'LFO SPEED', 99], [138, 'LFO DELAY', 99], [139, 'LFO PMD', 99], [140, 'LFO AMD', 99],
    [141, 'LFO SYNC', 1], [142, 'LFO WAVE', 5], [143, 'PITCH MOD SENS', 7], [144, 'TRANSPOSE', 48]
  ];
  const LFO_WAVES = ['TRIANGLE', 'SAW DOWN', 'SAW UP', 'SQUARE', 'SINE', 'S/HOLD'];
  const CURVES = ['-LIN', '-EXP', '+EXP', '+LIN'];
  const NOTE = n => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 2); // Yamaha-Zählung: mittleres C = C3

  function dxParams() {
    const p = [];
    for (let op = 6; op >= 1; op--) {
      DX_OP.forEach(([name, max], k) => {
        const fmt = name === 'DETUNE' ? v => (v - 7 > 0 ? '+' : '') + (v - 7) : name.endsWith('CURVE') ? v => CURVES[v] : name === 'MODE' ? v => (v ? 'FIXED' : 'RATIO') : name === 'BREAK' ? v => NOTE(v + 21) : null;
        p.push({ index: (6 - op) * 21 + k, group: 'OP' + op, name, min: 0, max, fmt });
      });
    }
    DX_GLOBAL.forEach(([index, name, max, offset]) => {
      const fmt = name === 'ALGORITHM' ? v => String(v + 1) : name === 'LFO WAVE' ? v => LFO_WAVES[v] : name === 'TRANSPOSE' ? v => NOTE(v + 36) : (name === 'OSC SYNC' || name === 'LFO SYNC') ? v => (v ? 'ON' : 'OFF') : null;
      const group = name.startsWith('P ') ? 'PITCH EG' : name.startsWith('LFO') || name === 'PITCH MOD SENS' ? 'LFO' : 'VOICE';
      p.push({ index, group, name, min: 0, max, fmt, offset });
    });
    return p;
  }

  // VMEM (gepackt, 128 Byte) → VCED (155 Byte)
  function dxUnpack(v) {
    const out = new Uint8Array(156);
    for (let op = 0; op < 6; op++) {
      const s = op * 17, d = op * 21;
      for (let i = 0; i < 11; i++) out[d + i] = v[s + i] & 0x7f;
      out[d + 11] = v[s + 11] & 3; out[d + 12] = (v[s + 11] >> 2) & 3;
      out[d + 13] = v[s + 12] & 7; out[d + 20] = (v[s + 12] >> 3) & 15;
      out[d + 14] = v[s + 13] & 3; out[d + 15] = (v[s + 13] >> 2) & 7;
      out[d + 16] = v[s + 14] & 0x7f;
      out[d + 17] = v[s + 15] & 1; out[d + 18] = (v[s + 15] >> 1) & 31;
      out[d + 19] = v[s + 16] & 0x7f;
    }
    for (let i = 0; i < 8; i++) out[126 + i] = v[102 + i] & 0x7f;
    out[134] = v[110] & 31; out[135] = v[111] & 7; out[136] = (v[111] >> 3) & 1;
    for (let i = 0; i < 4; i++) out[137 + i] = v[112 + i] & 0x7f;
    out[141] = v[116] & 1; out[142] = (v[116] >> 1) & 7; out[143] = (v[116] >> 4) & 7;
    out[144] = v[117] & 0x7f;
    for (let i = 0; i < 10; i++) out[145 + i] = v[118 + i] & 0x7f;
    out[155] = 0x3f;
    return out;
  }
  // VCED → VMEM
  function dxPack(c) {
    const v = new Uint8Array(128);
    for (let op = 0; op < 6; op++) {
      const s = op * 17, d = op * 21;
      for (let i = 0; i < 11; i++) v[s + i] = c[d + i];
      v[s + 11] = (c[d + 11] & 3) | ((c[d + 12] & 3) << 2);
      v[s + 12] = (c[d + 13] & 7) | ((c[d + 20] & 15) << 3);
      v[s + 13] = (c[d + 14] & 3) | ((c[d + 15] & 7) << 2);
      v[s + 14] = c[d + 16];
      v[s + 15] = (c[d + 17] & 1) | ((c[d + 18] & 31) << 1);
      v[s + 16] = c[d + 19];
    }
    for (let i = 0; i < 8; i++) v[102 + i] = c[126 + i];
    v[110] = c[134] & 31; v[111] = (c[135] & 7) | ((c[136] & 1) << 3);
    for (let i = 0; i < 4; i++) v[112 + i] = c[137 + i];
    v[116] = (c[141] & 1) | ((c[142] & 7) << 1) | ((c[143] & 7) << 4);
    v[117] = c[144];
    for (let i = 0; i < 10; i++) v[118 + i] = c[145 + i];
    return v;
  }
  function dxInitVoice() {
    const c = new Uint8Array(156);
    for (let op = 0; op < 6; op++) {
      const d = op * 21;
      [99, 99, 99, 99, 99, 99, 99, 0].forEach((x, i) => (c[d + i] = x));
      c[d + 8] = 39; c[d + 15] = 0; c[d + 16] = op === 5 ? 99 : 0; c[d + 18] = 1; c[d + 20] = 7;
    }
    [99, 99, 99, 99, 50, 50, 50, 50].forEach((x, i) => (c[126 + i] = x));
    c[136] = 1; c[137] = 35; c[141] = 1; c[143] = 3; c[144] = 24;
    S.writeName(c, 145, 10, 'INIT VOICE'); c[155] = 0x3f;
    return c;
  }
  const dxVoiceMsg = (c, ch) => { const d = Array.from(c.slice(0, 155)); return [0xf0, 0x43, ch & 15, 0x00, 0x01, 0x1b, ...d, S.yamahaChecksum(d), 0xf7]; };
  const dxBankMsg = (voices, ch) => { const d = []; for (let i = 0; i < 32; i++) d.push(...dxPack(voices[i] || dxInitVoice())); return [0xf0, 0x43, ch & 15, 0x09, 0x20, 0x00, ...d, S.yamahaChecksum(d), 0xf7]; };

  function dxClassify(m) {
    if (m[1] !== 0x43 || (m[2] & 0xf0) !== 0) return null;
    if (m[3] === 0x00 && m.length === 163) {
      const d = m.slice(6, 161); const ok = S.yamahaChecksum(d) === m[161];
      const c = new Uint8Array(156); c.set(d); c[155] = 0x3f;
      return { kind: 'voice', ok, patches: [{ name: S.asciiName(c, 145, 10), data: c }] };
    }
    if (m[3] === 0x09 && m.length === 4104) {
      const d = m.slice(6, 4102); const ok = S.yamahaChecksum(d) === m[4102];
      const patches = []; for (let i = 0; i < 32; i++) { const c = dxUnpack(d.slice(i * 128, i * 128 + 128)); patches.push({ name: S.asciiName(c, 145, 10), data: c }); }
      return { kind: 'bank', ok, patches };
    }
    return null;
  }

  const DX7 = {
    id: 'dx7', maker: 'Yamaha', name: 'DX7 / TX7', models: ['DX7', 'DX7 SuperMAX', 'DX7 Grey Matter E!', 'TX7', 'TX816/TF1'],
    level: 'editor', engine: 'fm6', channelLabel: 'MIDI CH', sendDelay: 120,
    note: 'SuperMAX: Standard voice/bank dumps work for all 16 banks (select the bank on the DX7 first). Stack, arpeggiator, morph and microtuning stay on the SuperMAX panel for now.',
    manualDump: 'DX7: set FUNCTION 8 to SYS INFO AVAIL, then use MIDI TRANSMIT (same function) to send all 32 voices. With SYS INFO AVAIL a voice is also sent when you select it. Some units and the TX7 answer 0MN1’s dump request directly.',
    requests: { voice: ch => [0xf0, 0x43, 0x20 | (ch & 15), 0x00, 0xf7], bank: ch => [0xf0, 0x43, 0x20 | (ch & 15), 0x09, 0xf7] },
    classify: dxClassify,
    editor: {
      size: 156, params: dxParams(), init: dxInitVoice,
      nameAt: [145, 10],
      voiceMessage: dxVoiceMsg, bankMessage: dxBankMsg,
      // Parameteränderung live: F0 43 1n 0ggggghh pp vv F7 (g = 0 Voice)
      paramChange: (index, value, ch) => [0xf0, 0x43, 0x10 | (ch & 15), (index >> 7) & 3, index & 0x7f, value & 0x7f, 0xf7],
      opCount: 6, opStride: 21, opOrder: 'desc'
    },
    bankSize: 32, pack: dxPack, unpack: dxUnpack
  };

  /* ===================== TX81Z ===================== */
  // VCED 93 Byte: 4 × 13 (OP4 zuerst), dann globale Werte, Name 77–86, PEG 87–92. ACED 23 Byte: 4 × 5 + 3.
  const TX_OP = [['AR', 31], ['D1R', 31], ['D2R', 31], ['RR', 15, 1], ['D1L', 15], ['LEVEL SCL', 99], ['RATE SCL', 3], ['EG BIAS', 7], ['AM ENABLE', 1], ['VEL SENS', 7], ['OUTPUT', 99], ['FREQ', 63], ['DETUNE', 6]];
  const TX_ACED_OP = [['FIX', 1], ['FIX RANGE', 7], ['FINE', 15], ['WAVE', 7], ['SHIFT', 3]];
  const TX_GLOBAL = [[52, 'ALGORITHM', 7, 'VOICE'], [53, 'FEEDBACK', 7, 'VOICE'], [54, 'LFO SPEED', 99, 'LFO'], [55, 'LFO DELAY', 99, 'LFO'], [56, 'PMD', 99, 'LFO'], [57, 'AMD', 99, 'LFO'], [58, 'LFO SYNC', 1, 'LFO'], [59, 'LFO WAVE', 3, 'LFO'], [60, 'PMS', 7, 'LFO'], [61, 'AMS', 3, 'LFO'], [62, 'TRANSPOSE', 48, 'VOICE'], [63, 'POLY/MONO', 1, 'PERF'], [64, 'PB RANGE', 12, 'PERF'], [65, 'PORTA MODE', 1, 'PERF'], [66, 'PORTA TIME', 99, 'PERF'], [67, 'FC VOLUME', 99, 'PERF'], [68, 'SUSTAIN', 1, 'PERF'], [69, 'PORTA FOOT', 1, 'PERF'], [70, 'CHORUS', 1, 'PERF'], [71, 'MW PITCH', 99, 'PERF'], [72, 'MW AMPL', 99, 'PERF'], [73, 'BC PITCH', 99, 'PERF'], [74, 'BC AMPL', 99, 'PERF'], [75, 'BC P BIAS', 99, 'PERF'], [76, 'BC EG BIAS', 99, 'PERF']];
  const TX_WAVES = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'];
  const ACED_BASE = 100; // ACED liegt im Editor-Puffer ab Index 100
  function txParams() {
    const p = [];
    for (let op = 4; op >= 1; op--) {
      TX_OP.forEach(([name, max, min], k) => p.push({ index: (4 - op) * 13 + k, group: 'OP' + op, name, min: min || 0, max, fmt: name === 'DETUNE' ? v => (v - 3 > 0 ? '+' : '') + (v - 3) : name === 'AM ENABLE' ? v => (v ? 'ON' : 'OFF') : null }));
      TX_ACED_OP.forEach(([name, max], k) => p.push({ index: ACED_BASE + (4 - op) * 5 + k, group: 'OP' + op, name, min: 0, max, aced: true, fmt: name === 'WAVE' ? v => TX_WAVES[v] : name === 'FIX' ? v => (v ? 'FIXED' : 'RATIO') : null }));
    }
    TX_GLOBAL.forEach(([index, name, max, group]) => p.push({ index, group, name, min: 0, max, fmt: name === 'ALGORITHM' ? v => String(v + 1) : name === 'TRANSPOSE' ? v => NOTE(v + 36) : name === 'LFO WAVE' ? v => ['SAW UP', 'SQUARE', 'TRIANGLE', 'S/HOLD'][v] : null }));
    [['REVERB', 7], ['FC PITCH', 99], ['FC AMPL', 99]].forEach(([name, max], k) => p.push({ index: ACED_BASE + 20 + k, group: 'VOICE', name, min: 0, max, aced: true }));
    return p;
  }
  const ACED_HEAD = [0x4c, 0x4d, 0x20, 0x20, 0x38, 0x39, 0x37, 0x36, 0x41, 0x45]; // "LM  8976AE"
  function txInit() {
    const c = new Uint8Array(ACED_BASE + 23);
    for (let op = 0; op < 4; op++) { const d = op * 13; c[d] = 31; c[d + 3] = 15; c[d + 4] = 15; c[d + 10] = op === 3 ? 90 : 0; c[d + 11] = 4; c[d + 12] = 3; }
    c[54] = 35; c[60] = 0; c[62] = 24; c[64] = 2; c[67] = 40; c[68] = 1;
    S.writeName(c, 77, 10, 'INIT VOICE'); [99, 99, 99, 50, 50, 50].forEach((x, i) => (c[87 + i] = x));
    return c;
  }
  const txVced = (c, ch) => { const d = Array.from(c.slice(0, 93)); return [0xf0, 0x43, ch & 15, 0x03, 0x00, 0x5d, ...d, S.yamahaChecksum(d), 0xf7]; };
  const txAced = (c, ch) => { const d = [...ACED_HEAD, ...Array.from(c.slice(ACED_BASE, ACED_BASE + 23))]; return [0xf0, 0x43, ch & 15, 0x7e, 0x00, 0x21, ...d, S.yamahaChecksum(d), 0xf7]; };
  function txClassify(m) {
    if (m[1] !== 0x43 || (m[2] & 0xf0) !== 0) return null;
    if (m[3] === 0x03 && m.length === 101) {
      const d = m.slice(6, 99); const c = txInit(); c.set(d);
      return { kind: 'voice', part: 'vced', ok: S.yamahaChecksum(d) === m[99], patches: [{ name: S.asciiName(c, 77, 10), data: c }] };
    }
    if (m[3] === 0x7e && m.length === 41 && S.asciiName(m, 6, 10) === 'LM  8976AE') {
      const d = m.slice(6, 39); return { kind: 'aced', ok: S.yamahaChecksum(d) === m[39], aced: m.slice(16, 39) };
    }
    if (m[3] === 0x04 && m.length === 4104) {
      const d = m.slice(6, 4102); const patches = [];
      for (let i = 0; i < 32; i++) patches.push({ name: S.asciiName(d, i * 128 + 57, 10), raw: d.slice(i * 128, i * 128 + 128) });
      return { kind: 'bank', ok: S.yamahaChecksum(d) === m[4102], patches };
    }
    return null;
  }
  const TX81Z = {
    id: 'tx81z', maker: 'Yamaha', name: 'TX81Z', models: ['TX81Z', 'DX11 (voice)'], level: 'editor', engine: 'fm4', channelLabel: 'MIDI CH', sendDelay: 80,
    note: 'Edits the current voice (VCED + ACED, incl. the 8 waveforms). Banks (VMEM) are stored and sent back 1:1.',
    manualDump: 'Switch SysEx receive/info on in the TX81Z utility settings so it answers dump requests, or send the voice/bank from its utility pages.',
    requests: {
      voice: ch => [0xf0, 0x43, 0x20 | (ch & 15), 0x03, 0xf7],
      aced: ch => [0xf0, 0x43, 0x20 | (ch & 15), 0x7e, ...ACED_HEAD, 0xf7],
      bank: ch => [0xf0, 0x43, 0x20 | (ch & 15), 0x04, 0xf7]
    },
    classify: txClassify,
    editor: {
      size: ACED_BASE + 23, params: txParams(), init: txInit, nameAt: [77, 10],
      voiceMessage: (c, ch) => [...txAced(c, ch), ...txVced(c, ch)],
      paramChange: (index, value, ch) => index >= ACED_BASE
        ? [0xf0, 0x43, 0x10 | (ch & 15), 0x13, index - ACED_BASE, value & 0x7f, 0xf7]
        : [0xf0, 0x43, 0x10 | (ch & 15), 0x12, index, value & 0x7f, 0xf7],
      mergeAced: (c, aced) => { c.set(aced, ACED_BASE); return c; },
      opCount: 4, opStride: 13, opOrder: 'desc'
    },
    bankSize: 32
  };

  O.drivers = O.drivers || [];
  O.drivers.push(DX7, TX81Z);
  O.yamahaFm = { dxPack, dxUnpack, dxInitVoice, dxVoiceMsg, dxBankMsg, txInit, txVced, txAced, ACED_BASE };
})(typeof globalThis !== 'undefined' ? globalThis : window);
