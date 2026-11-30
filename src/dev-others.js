// 0MN1 – Geräteprofile für die übrigen Synths.
// „librarian“: 0MN1 erkennt, prüft (Prüfsumme, Länge), speichert und schickt Dumps zurück.
// Editoren für diese Geräte folgen schrittweise – Formate ohne Gerätetest sind als `verified: false` markiert.
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const S = O.sysex;
  O.drivers = O.drivers || [];

  // Roland DT1 (Data Set 1): F0 41 dev model 12 <Adresse> <Daten> cs F7 – Prüfsumme über Adresse + Daten.
  const rolandDT1 = (model, addrLen) => m => {
    if (m[1] !== 0x41 || m[3] !== model || m[4] !== 0x12 || m.length < 7 + addrLen) return null;
    const body = m.slice(5, m.length - 2);
    return { kind: 'dump', ok: S.rolandChecksum(body) === m[m.length - 2], address: S.hex(m.slice(5, 5 + addrLen)) };
  };
  const rolandRQ1 = (model, dev, addr, size) => { const b = [...addr, ...size]; return [0xf0, 0x41, dev & 0x7f, model, 0x11, ...b, S.rolandChecksum(b), 0xf7]; };

  O.drivers.push({
    id: 'sy77', maker: 'Yamaha', name: 'SY77', models: ['SY77', 'TG77', 'SY99'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 150, verified: false,
    note: 'AFM editor planned. Bulk dumps (voices, multis, all) are captured and sent back as they are.',
    manualDump: 'Use the bulk dump function in the SY77 UTILITY/MIDI pages (1 voice, all voices or all data).',
    classify: m => (m[1] === 0x43 && (m[2] & 0xf0) === 0 && m[3] === 0x7a) ? { kind: 'dump', ok: true, label: S.asciiName(m, 6, 10) } : null
  });

  O.drivers.push({
    id: 'jv2080', maker: 'Roland', name: 'JV-2080', models: ['JV-2080', 'JV-1080', 'XP-50/60/80 (sound engine)'], level: 'librarian', channelLabel: 'DEV ID', defaultChannel: 16, sendDelay: 40, verified: false,
    note: 'Roland address map. 0MN1 asks for the temporary patch and checks every Roland checksum.',
    manualDump: 'Use BULK DUMP in the JV-2080 system/utility pages. 0MN1 also asks the JV directly (Device ID = Unit number, default 17).',
    requests: { patch: dev => rolandRQ1(0x6a, dev, [0x03, 0x00, 0x00, 0x00], [0x00, 0x00, 0x10, 0x00]) },
    classify: rolandDT1(0x6a, 4)
  });

  O.drivers.push({
    id: 'jd990', maker: 'Roland', name: 'JD-990', models: ['JD-990'], level: 'librarian', channelLabel: 'DEV ID', defaultChannel: 16, sendDelay: 40, verified: false,
    note: 'Roland address map with checksum test. Patch editor (4 tones, structure, FX) is next after the JV.',
    manualDump: 'Use BULK DUMP in the JD-990 utility pages.',
    classify: rolandDT1(0x57, 4)
  });

  O.drivers.push({
    id: 'alphajuno', maker: 'Roland', name: 'Alpha Juno 2', models: ['Alpha Juno 1', 'Alpha Juno 2', 'MKS-50'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 60, verified: false,
    note: 'Alpha Juno speaks the old Roland format (APR/IPR/BLD). Tone dumps are captured when you select a tone with MIDI EXCL ON.',
    manualDump: 'Switch MIDI EXCL on in the Alpha Juno MIDI settings, then trigger a bulk dump or select a tone.',
    classify: m => (m[1] === 0x41 && (m[2] === 0x35 || m[2] === 0x36 || m[2] === 0x37) && m[4] === 0x23) ? { kind: m[2] === 0x37 ? 'bank' : 'dump', ok: true } : null
  });

  // Korg: F0 42 3n <Modell> <Funktion> … F7
  const korg = (model, nameLen) => m => {
    if (m[1] !== 0x42 || (m[2] & 0xf0) !== 0x30 || m[3] !== model) return null;
    const fn = m[4];
    const res = { kind: fn === 0x40 ? 'voice' : fn === 0x4c ? 'bank' : 'dump', ok: true };
    if (fn === 0x40 && nameLen) { const raw = S.korgDecode(Array.from(m.slice(5, m.length - 1))); res.patches = [{ name: S.asciiName(raw, 0, nameLen) }]; }
    return res;
  };
  O.drivers.push({
    id: 'm1', maker: 'Korg', name: 'M1', models: ['M1', 'M1R', 'M1EX'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 100, verified: false,
    note: 'Programs, combis and global data are stored and sent back. Editor planned.',
    manualDump: 'Use the MIDI data dump page in the M1 GLOBAL mode (program, combi or all data).',
    requests: { program: ch => [0xf0, 0x42, 0x30 | (ch & 15), 0x19, 0x10, 0xf7], all: ch => [0xf0, 0x42, 0x30 | (ch & 15), 0x19, 0x0f, 0xf7] },
    classify: korg(0x19, 10)
  });
  O.drivers.push({
    id: 'microkorg', maker: 'Korg', name: 'microKORG', models: ['microKORG', 'microKORG S', 'MS2000 (format)'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 30, verified: false,
    note: 'Current program dump with name readout. Synth editor via CC/NRPN is planned.',
    manualDump: 'Enable SysEx in the microKORG MIDI settings, then use its data dump function.',
    requests: { program: ch => [0xf0, 0x42, 0x30 | (ch & 15), 0x58, 0x10, 0xf7], all: ch => [0xf0, 0x42, 0x30 | (ch & 15), 0x58, 0x1c, 0xf7] },
    classify: korg(0x58, 12)
  });

  O.drivers.push({
    id: 'proteus2000', maker: 'E-mu', name: 'Proteus 2000', models: ['Proteus 2000', 'Audity 2000', 'XL-1', 'Planet Phatt', 'Virtuoso', 'Mo’Phatt'], level: 'librarian', channelLabel: 'DEV ID', sendDelay: 30, verified: false,
    note: 'E-mu preset dumps are captured in full (they arrive as many small messages). Preset editor planned.',
    manualDump: 'Use “Send MIDI System Exclusive Data” in the Proteus 2000 controllers/MIDI menu.',
    classify: m => (m[1] === 0x18 && m[2] === 0x0f) ? { kind: 'dump', ok: true } : null
  });

  O.drivers.push({
    id: 'k2500', maker: 'Kurzweil', name: 'K2500RS', models: ['K2000', 'K2500', 'K2500RS', 'K2600'], level: 'librarian', channelLabel: 'DEV ID', sendDelay: 60, verified: false,
    note: 'VAST is huge – first 0MN1 keeps complete backups. Program editor later.',
    manualDump: 'Use the SysEx dump/save-via-MIDI function in the K2500 master/utilities pages.',
    classify: m => (m[1] === 0x07 && m[3] === 0x78) ? { kind: 'dump', ok: true } : null
  });

  O.drivers.push({
    id: 'quasar', maker: 'Quasimidi', name: 'Quasar', models: ['Quasar', 'Quasar + T.R.E.', 'Quasar + Hardcore'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 80, verified: false,
    note: 'T.R.E. sounds are ROM – nothing extra to back up. Performances and user sounds are captured.',
    manualDump: 'Use the bulk dump function in the Quasar MIDI pages.',
    classify: m => (m[1] === 0x3f) ? { kind: 'dump', ok: true } : null
  });

  // Fallback: alles, was kein Profil erkennt, landet trotzdem sauber im Librarian.
  O.drivers.push({
    id: 'generic', maker: 'Any', name: 'Any SysEx device', models: ['Any MIDI device'], level: 'librarian', channelLabel: 'MIDI CH', sendDelay: 100,
    note: 'Universal librarian: record whatever the device sends, keep it, send it back. Works with every synth that can dump SysEx.',
    manualDump: 'Start "Receive dump" in 0MN1, then trigger the bulk dump on the device.',
    classify: () => ({ kind: 'dump', ok: true })
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
