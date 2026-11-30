// 0MN1 – SysEx-Werkzeuge: Prüfsummen, Codecs, Zerlegen von Datenströmen.
// Reine Logik ohne Browser-Abhängigkeit (läuft auch in Node für die Tests).
(function (g) {
  const O = g.OMNI = g.OMNI || {};

  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  const parseHex = s => s.trim().split(/[\s,]+/).filter(Boolean).map(x => parseInt(x, 16));

  // Yamaha: Zweierkomplement der Summe, 7 Bit.
  const yamahaChecksum = data => { let s = 0; for (const b of data) s += b; return (128 - (s & 0x7f)) & 0x7f; };
  // Roland: 128 minus (Summe aus Adresse + Daten modulo 128), 7 Bit.
  const rolandChecksum = data => { let s = 0; for (const b of data) s += b; return (128 - (s % 128)) % 128; };

  // Korg „7 aus 8“: je 7 Datenbytes kommt ein Byte mit den obersten Bits davor.
  function korgDecode(enc) {
    const out = [];
    for (let i = 0; i < enc.length; i += 8) {
      const msb = enc[i];
      for (let j = 0; j < 7 && i + 1 + j < enc.length; j++) out.push(enc[i + 1 + j] | (((msb >> j) & 1) << 7));
    }
    return out;
  }
  function korgEncode(raw) {
    const out = [];
    for (let i = 0; i < raw.length; i += 7) {
      const chunk = raw.slice(i, i + 7);
      let msb = 0;
      chunk.forEach((b, j) => { if (b & 0x80) msb |= 1 << j; });
      out.push(msb, ...chunk.map(b => b & 0x7f));
    }
    return out;
  }

  // Zerlegt einen Byte-Strom (z. B. eine .syx-Datei) in einzelne SysEx-Nachrichten.
  // Liefert auch, was kaputt ist (fehlendes F7, fremde Bytes) – wichtig für die Diagnose.
  function splitSysex(bytes) {
    const msgs = []; const problems = [];
    let cur = null;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0xf0) { if (cur) problems.push({ at: i, type: 'unterminated', length: cur.length }); cur = [b]; }
      else if (b === 0xf7) { if (cur) { cur.push(b); msgs.push(Uint8Array.from(cur)); cur = null; } else problems.push({ at: i, type: 'stray-f7' }); }
      else if (cur) { if (b > 0x7f && b < 0xf8) { problems.push({ at: i, type: 'status-inside', byte: b }); cur = null; } else if (b <= 0x7f) cur.push(b); }
    }
    if (cur) problems.push({ at: bytes.length, type: 'unterminated', length: cur.length });
    return { msgs, problems };
  }
  const joinSysex = msgs => { const n = msgs.reduce((a, m) => a + m.length, 0); const out = new Uint8Array(n); let o = 0; for (const m of msgs) { out.set(m, o); o += m.length; } return out; };

  const asciiName = (bytes, start, len) => {
    let s = ''; for (let i = 0; i < len; i++) { const c = bytes[start + i]; s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' '; }
    return s.replace(/\s+$/, '');
  };
  const writeName = (arr, start, len, name) => { for (let i = 0; i < len; i++) { const c = (name || '').charCodeAt(i); arr[start + i] = c >= 32 && c < 127 ? c : 32; } };

  // Universelle Geräte-Abfrage (Identity Request) und Auswertung der Antwort.
  const IDENTITY_REQUEST = [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7];
  function parseIdentity(m) {
    if (m.length < 15 || m[0] !== 0xf0 || m[1] !== 0x7e || m[3] !== 0x06 || m[4] !== 0x02) return null;
    let i = 5; let mfr;
    if (m[i] === 0) { mfr = [0, m[i + 1], m[i + 2]]; i += 3; } else { mfr = [m[i]]; i += 1; }
    return { deviceId: m[2], mfr, family: m[i] | (m[i + 1] << 7), member: m[i + 2] | (m[i + 3] << 7), version: Array.from(m.slice(i + 4, i + 8)) };
  }
  const MANUFACTURERS = { 0x41: 'Roland', 0x42: 'Korg', 0x43: 'Yamaha', 0x47: 'Akai', 0x18: 'E-mu', 0x07: 'Kurzweil', 0x7d: 'Non-commercial (0MN1 Native)', 0x3e: 'Waldorf', 0x40: 'Kawai', 0x01: 'Sequential', 0x04: 'Moog' };
  const mfrName = mfr => mfr.length === 1 ? (MANUFACTURERS[mfr[0]] || 'ID ' + hex(mfr)) : 'ID ' + hex(mfr);

  O.sysex = { hex, parseHex, yamahaChecksum, rolandChecksum, korgDecode, korgEncode, splitSysex, joinSysex, asciiName, writeName, IDENTITY_REQUEST, parseIdentity, mfrName, MANUFACTURERS };
})(typeof globalThis !== 'undefined' ? globalThis : window);
