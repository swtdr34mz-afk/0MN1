// 0MN1 – Tests: node test/core.test.js
const assert = require('assert');
const path = require('path');
['sysex.js', 'dev-yamaha-fm.js', 'native.js', 'dev-others.js', 'dev-swtd.js', 'virtual.js', 'midi.js', 'library.js', 'core.js'].forEach(f => require(path.join(__dirname, '..', 'src', f)));
const O = globalThis.OMNI, S = O.sysex, Y = O.yamahaFm;
let n = 0; const ok = (name, fn) => Promise.resolve(fn()).then(() => { n++; console.log('  ✓', name); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await ok('Roland-Prüfsumme (GS-Reset-Beispiel = 41)', () => assert.strictEqual(S.rolandChecksum([0x40, 0x00, 0x7f, 0x00]), 0x41));
  await ok('Yamaha-Prüfsumme ergibt mit Daten 0 (mod 128)', () => { const d = [1, 2, 3, 99, 127]; assert.strictEqual((d.reduce((a, b) => a + b, 0) + S.yamahaChecksum(d)) & 0x7f, 0); });
  await ok('Korg 8/7-Codec hin und zurück', () => { const raw = Array.from({ length: 254 }, (_, i) => (i * 53) & 0xff); assert.deepStrictEqual(S.korgDecode(S.korgEncode(raw)), raw); });
  await ok('DX7 packen/entpacken verlustfrei', () => {
    const c = Y.dxInitVoice(); for (let i = 0; i < 155; i++) { const p = O.drivers.find(d => d.id === 'dx7').editor.params.find(p => p.index === i); if (p) c[i] = (i * 7) % (p.max + 1); }
    S.writeName(c, 145, 10, 'TEST VOICE');
    assert.deepStrictEqual(Array.from(Y.dxUnpack(Y.dxPack(c)).slice(0, 155)), Array.from(c.slice(0, 155)));
  });
  await ok('DX7 Single-Voice-Dump: 163 Byte, gültige Prüfsumme, Name lesbar', () => {
    const m = Y.dxVoiceMsg(Y.dxInitVoice(), 0); assert.strictEqual(m.length, 163);
    const r = O.driver('dx7').classify(Uint8Array.from(m)); assert.ok(r.ok); assert.strictEqual(r.patches[0].name, 'INIT VOICE');
  });
  await ok('DX7 32er-Bank: 4104 Byte, 32 Namen', () => {
    const m = Y.dxBankMsg([], 3); assert.strictEqual(m.length, 4104); const r = O.driver('dx7').classify(Uint8Array.from(m)); assert.ok(r.ok); assert.strictEqual(r.patches.length, 32);
  });
  await ok('DX7 kaputte Prüfsumme wird erkannt', () => { const m = Y.dxVoiceMsg(Y.dxInitVoice(), 0); m[20] ^= 1; assert.strictEqual(O.driver('dx7').classify(Uint8Array.from(m)).ok, false); });
  await ok('DX7 Parameter > 127 nutzt das hh-Bit', () => assert.deepStrictEqual(O.driver('dx7').editor.paramChange(134, 5, 2), [0xf0, 0x43, 0x12, 0x01, 0x06, 0x05, 0xf7]));
  await ok('TX81Z VCED 101 Byte + ACED 41 Byte', () => { const c = Y.txInit(); assert.strictEqual(Y.txVced(c, 0).length, 101); const a = Y.txAced(c, 0); assert.strictEqual(a.length, 41); assert.ok(O.driver('tx81z').classify(Uint8Array.from(a)).ok); });
  await ok('SysEx-Strom zerlegen + Fehler melden', () => { const r = S.splitSysex([0xf0, 1, 2, 0xf7, 0xf0, 3, 0xf0, 4, 0xf7, 0xf7]); assert.strictEqual(r.msgs.length, 2); assert.strictEqual(r.problems.length, 2); });
  await ok('Native: SET kodiert 14 Bit', () => { const p = O.native.parse(Uint8Array.from(O.native.msg.set(2, 300, 1000))); assert.strictEqual(p.unit, 2); assert.strictEqual(p.index, 300); assert.strictEqual(p.value, 1000); });
  await ok('Roland DT1 mit falscher Prüfsumme fällt auf', () => {
    const body = [0x03, 0, 0, 0, 65, 66, 67]; const good = [0xf0, 0x41, 0x10, 0x6a, 0x12, ...body, S.rolandChecksum(body), 0xf7];
    assert.ok(O.driver('jv2080').classify(Uint8Array.from(good)).ok); good[9] = 0; assert.strictEqual(O.driver('jv2080').classify(Uint8Array.from(good)).ok, false);
  });

  await ok('Take 5 aus der gemeinsamen Beschreibung: Anfrage, Dump erkannt, Name gelesen', () => {
    const d = O.driver('sequential-take-5'); assert.strictEqual(d.name, 'Take 5');
    assert.deepStrictEqual(d.requests.edit(), [0xf0, 0x01, 0x35, 0x06, 0xf7]);
    assert.deepStrictEqual(d.requestProgram(2, 5, 1), [0xf0, 0x01, 0x35, 0x05, 2, 6, 0xf7]);
    const raw = Array.from({ length: 4106 }, (_, i) => (i * 37) & 0xff); 'Golden Hour'.split('').forEach((c, i) => { raw[195 + i] = c.charCodeAt(0); }); for (let i = 11; i < 20; i++) raw[195 + i] = 32;
    const pk = O.swtdSynth.packMsbit7(raw); assert.deepStrictEqual(O.swtdSynth.unpackMsbit7(pk), raw);
    const r = d.classify(Uint8Array.from([0xf0, 0x01, 0x35, 0x02, 3, 7, ...pk, 0xf7])); assert.ok(r && r.ok); assert.strictEqual(r.patches[0].name, 'Golden Hour'); assert.ok(r.label.includes('B4 P8'));
    assert.strictEqual(d.classify(Uint8Array.from([0xf0, 0x01, 0x35, 0x03, ...pk, 0xf7])).patches[0].name, 'Golden Hour');
    assert.strictEqual(d.classify(Uint8Array.from([0xf0, 0x01, 0x35, 0x03, 1, 2, 3, 0xf7])).ok, false);
    assert.ok(d.description.nrpn.params.find(p => p.n === 29 && p.dump === 27 && p.dumpHigh === 28));
    assert.ok(d.identify([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x01, 0x35, 0x01, 0x00, 0x00, 1, 2, 7, 0xf7]), 'its inquiry reply');
    assert.ok(!d.identify([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x01, 0x2d, 0x01, 0x00, 0x00, 1, 2, 7, 0xf7]), 'not another Sequential');
  });

  // Ende-zu-Ende mit virtuellen Geräten
  const bus = new O.MidiBus(); const studio = new O.Studio(bus);
  const vdx = O.virtual.virtualDX7(0); const dxPort = bus.addVirtual(vdx);
  const fm = [0, 1, 2, 3].map(u => bus.addVirtual(O.virtual.virtualFM1(u, ['GARGOYLE', 'OFFWORLD', 'COLLAPSE', 'BA-55'][u])));
  // ein Take 5, wie er antwortet: Identity Reply, Edit-Buffer-Dump
  const t5raw = Array.from({ length: 4106 }, (_, i) => (i * 13) & 0xff); 'Dark Wurli'.split('').forEach((c, i) => { t5raw[195 + i] = c.charCodeAt(0); }); for (let i = 10; i < 20; i++) t5raw[195 + i] = 32;
  const t5Port = bus.addVirtual({ name: 'Take 5', kind: 'take5', receive(m, reply) {
    if (m[1] === 0x7e && m[3] === 0x06 && m[4] === 0x01) reply([0xf0, 0x7e, 0x04, 0x06, 0x02, 0x01, 0x35, 0x01, 0x00, 0x00, 1, 2, 7, 0xf7]);
    if (m[1] === 0x01 && m[2] === 0x35 && m[3] === 0x06) reply([0xf0, 0x01, 0x35, 0x03, ...O.swtdSynth.packMsbit7(t5raw), 0xf7]);
  } });

  await ok('Erkennung findet virtuellen DX7 und 4 FM-1', async () => {
    const found = await studio.scan();
    assert.ok(found.some(f => f.driver === 'dx7'), 'dx7'); assert.strictEqual(found.filter(f => f.driver === 'native').length, 4);
  });
  await ok('Erkennung: der Take 5 bekommt sein eigenes Profil (nicht das allgemeine), SysEx-Test OK', async () => {
    const found = await studio.scan(); const t = found.find(f => f.in === t5Port);
    assert.ok(t && t.driver === 'sequential-take-5', JSON.stringify(t)); assert.strictEqual(t.ch, 4, 'its channel (5) from the reply');
    const dev = studio.add({ driver: t.driver, out: t.out, in: t.in, ch: 0 });
    const r = await studio.sysexTest(dev.uid); assert.strictEqual(r.verdict, 'ok', JSON.stringify(r));
  });
  const dx = studio.add({ driver: 'dx7', out: dxPort, in: dxPort, ch: 0 });
  await ok('DX7: Voice anfordern → Editor-Puffer gefüllt', async () => { studio.request(dx, 'voice'); await sleep(120); assert.strictEqual(S.asciiName(dx.edit, 145, 10), 'E.PIANO 1'); });
  await ok('DX7: Bank aufnehmen → 32 Patches', async () => {
    const p = studio.startCapture(dx.uid, 300); studio.request(dx, 'bank'); const cap = await p;
    assert.strictEqual(cap.kind, 'bank'); assert.strictEqual(cap.patches.length, 32); assert.strictEqual(cap.bad, 0);
  });
  await ok('DX7: Parameter live ändern kommt im Gerät an', async () => { studio.setParam(dx, 134, 21); await sleep(60); assert.strictEqual(vdx.edit[134], 21); });
  await ok('SysEx-Test meldet OK', async () => { const r = await studio.sysexTest(dx.uid); assert.strictEqual(r.verdict, 'ok'); });
  await ok('Loopback-Test (virtuell = sauber? → kein Echo, also „nothing“)', async () => { const r = await studio.loopbackTest(dxPort, dxPort, 512); assert.strictEqual(r.ok, false); });

  const f1 = studio.add({ driver: 'native', out: fm[1], in: fm[1], ch: 1 });
  await ok('FM-1 Native: HELLO → DESCRIBE → STATE baut den Editor', async () => {
    studio.request(f1, 'hello'); await sleep(250);
    assert.strictEqual(f1.name, 'FM-1 · OFFWORLD'); assert.strictEqual(f1.params.length, 12); assert.strictEqual(f1.edit[0], 90);
  });
  await ok('Modulation: Bus fasst Änderungen zusammen (Tempolimit)', async () => {
    bus.setRate(dxPort, 3125); let sent = 0; const off = bus.onOut(p => { if (p === dxPort) sent++; });
    for (let i = 0; i < 200; i++) studio.setParam(dx, 0, i % 99);
    await sleep(100); off();
    assert.ok(sent < 60, 'gesendet: ' + sent);
  });
  await ok('Modulation: LFO bewegt Wert und stellt beim Entfernen zurück', async () => {
    bus.setRate(dxPort, 1e6); await sleep(50);
    dx.edit[16] = 50; const seen = new Set(); const off = bus.onOut((p, b) => { if (p === dxPort && b[2] === 0x10 && b[4] === 16) seen.add(b[5]); });
    const m = studio.modulate(dx.uid, 16, { rate: 5, depth: 0.4, shape: 'square' });
    for (let i = 0; i < 10; i++) { studio.tickMods(0.05); await sleep(5); }
    await sleep(60); off(); clearInterval(studio.modTimer); studio.modTimer = null;
    assert.ok(seen.has(50 + Math.round(0.4 * 99)) && seen.has(50 - Math.round(0.4 * 99)), 'Werte: ' + [...seen]);
    assert.strictEqual(dx.edit[16], 50, 'Grundwert bleibt im Editor');
    studio.unmodulate(dx.uid, 16); await sleep(80); assert.strictEqual(vdx.edit[16], 50);
  });
  await ok('Auto-Tags aus Namen', () => assert.deepStrictEqual(O.autoTags(['E.PIANO 1', 'BASS 2']).sort(), ['bass', 'keys']));

  console.log(`\n${n} Tests bestanden.`);
  process.exit(0);
})().catch(e => { console.error('✗', e); process.exit(1); });
