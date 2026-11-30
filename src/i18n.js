// 0MN1 – Texte (Englisch Standard, Deutsch umschaltbar)
(function (g) {
  const O = g.OMNI = g.OMNI || {};
  const T = {
    en: {
      tagline: 'ONE INTERFACE · EVERY SYNTH', enableMidi: 'Enable MIDI', midiOn: 'MIDI ON', midiDenied: 'MIDI blocked', midiUnsupported: 'No WebMIDI',
      scan: 'Scan', sysexTest: 'SysEx test', demo: 'Demo', studio: 'Studio', addDevice: 'Add device', noDevices: 'No devices yet. Click SCAN or ADD DEVICE – or try DEMO without hardware.',
      edit: 'Edit', library: 'Library', test: 'Test', monitor: 'Monitor', settings: 'Settings', remove: 'Remove',
      getVoice: 'Get voice', sendVoice: 'Send voice', getBank: 'Get bank', init: 'Init', store: 'Store', random: 'Variation',
      lvEditor: 'EDITOR', lvLibrarian: 'LIBRARIAN', lvNative: 'NATIVE', unverified: 'format not yet hardware-tested',
      receive: 'Receive dump', ready: 'Ready · press Receive, then dump from the device', receiving: 'Listening… trigger the dump on the device', stop: 'Stop', request: 'Request',
      captured: 'Captured', messages: 'messages', bytes: 'bytes', checksumBad: 'with checksum errors', saved: 'Saved to library',
      howTo: 'How to dump from the device', search: 'Search patches, names, tags…', thisDevice: 'This device', allDevices: 'All devices',
      importSyx: 'Import .syx', dropHere: 'Drop .syx files here', empty: 'Library is empty. Receive a dump or import .syx files.',
      send: 'Send', export: 'Export', del: 'Delete', patches: 'patches', audition: 'Audition',
      runTest: 'Run SysEx test', loopback: 'Interface loopback test', loopbackHint: 'Connect a MIDI cable from OUT straight back to IN of your interface, then run the test. It sends 4 KB of SysEx and checks every byte.',
      out: 'MIDI out', in: 'MIDI in', none: '— none —', name: 'Name', type: 'Device type', channel: 'Channel', cancel: 'Cancel', add: 'Add', save: 'Save',
      v_ok: 'SysEx works. The device answered correctly.', v_fail: 'No answer.', v_corrupt: 'Data arrives damaged.', v_unknown: 'Something answered, but not in the expected format.',
      h_noOut: 'No MIDI out selected for this device.', h_noIn: 'No MIDI in selected – 0MN1 can send, but not hear the device.',
      h_noReply: 'Check: MIDI cables both ways, the channel/device ID, and that SysEx receive/transmit is ON in the synth.',
      h_noRequestSupport: 'This device cannot be asked for data – use "Receive dump" and start the dump on the device.',
      h_checksum: 'Checksum errors: your MIDI interface or a merger drops or changes bytes. Try another interface or a direct cable.',
      h_truncated: 'Messages are cut at a fixed size – typical for interfaces with a small SysEx buffer. Try another interface.',
      h_foreign: 'Another device on this port answered. Check the channel/device ID.',
      h_swtdSysex: 'On the synth, in its global settings: MIDI SysEx ON, and its SysEx cable set to the cable you use (USB or MIDI). On Windows only one program can use a MIDI port: close the DAW (or switch the synth\'s port off there) and other MIDI apps, then try again. In the browser, allow MIDI with SysEx ("control and reprogram MIDI devices").',
      lb_clean: 'Clean: every byte arrived unchanged.', lb_truncated: 'Truncated: the interface cuts long SysEx messages.', lb_changed: 'Changed: bytes arrive altered.', lb_nothing: 'Nothing came back – is the loop cable connected?',
      rtt: 'reply after', found: 'Found', addFound: 'Add all', nothingFound: 'Nothing answered. Old synths (DX7 Mk I, Alpha Juno …) never answer – add them by hand.',
      modTitle: 'Modulation via SysEx', shape: 'Shape', rate: 'Rate', depth: 'Depth', removeMod: 'Remove', modHint: 'Right-click any parameter to modulate it.',
      clearLog: 'Clear', pause: 'Pause', resume: 'Resume', online: 'online', offline: 'not answered yet', demoOn: 'Demo devices active (virtual DX7 + 4 FM-1)',
      nativeWaiting: 'Waiting for the FM-1 to describe itself…', unit: 'Unit', patchName: 'Patch name', nativeHint: 'This FM-1 mod describes its own parameters – 0MN1 built this editor automatically.'
    },
    de: {
      tagline: 'EINE OBERFLÄCHE · JEDER SYNTH', enableMidi: 'MIDI aktivieren', midiOn: 'MIDI AN', midiDenied: 'MIDI blockiert', midiUnsupported: 'Kein WebMIDI',
      scan: 'Suchen', sysexTest: 'SysEx-Test', demo: 'Demo', studio: 'Studio', addDevice: 'Gerät hinzufügen', noDevices: 'Noch keine Geräte. SUCHEN oder GERÄT HINZUFÜGEN – oder DEMO ohne Hardware ausprobieren.',
      edit: 'Editor', library: 'Bibliothek', test: 'Test', monitor: 'Monitor', settings: 'Einstellungen', remove: 'Entfernen',
      getVoice: 'Voice holen', sendVoice: 'Voice senden', getBank: 'Bank holen', init: 'Init', store: 'Speichern', random: 'Variation',
      lvEditor: 'EDITOR', lvLibrarian: 'LIBRARIAN', lvNative: 'NATIVE', unverified: 'Format noch nicht an Hardware getestet',
      receive: 'Dump empfangen', ready: 'Bereit · Empfangen drücken, dann am Gerät dumpen', receiving: 'Hört zu … jetzt den Dump am Gerät starten', stop: 'Stopp', request: 'Anfordern',
      captured: 'Empfangen', messages: 'Nachrichten', bytes: 'Bytes', checksumBad: 'mit Prüfsummenfehlern', saved: 'In der Bibliothek gespeichert',
      howTo: 'So schickst du den Dump vom Gerät', search: 'Patches, Namen, Tags suchen …', thisDevice: 'Dieses Gerät', allDevices: 'Alle Geräte',
      importSyx: '.syx importieren', dropHere: '.syx-Dateien hier ablegen', empty: 'Bibliothek ist leer. Dump empfangen oder .syx-Dateien importieren.',
      send: 'Senden', export: 'Export', del: 'Löschen', patches: 'Patches', audition: 'Anhören',
      runTest: 'SysEx-Test starten', loopback: 'Loopback-Test fürs Interface', loopbackHint: 'Steck ein MIDI-Kabel vom OUT direkt zurück in den IN deines Interfaces und starte den Test. Er schickt 4 KB SysEx und prüft jedes Byte.',
      out: 'MIDI-Out', in: 'MIDI-In', none: '— keiner —', name: 'Name', type: 'Gerätetyp', channel: 'Kanal', cancel: 'Abbrechen', add: 'Hinzufügen', save: 'Speichern',
      v_ok: 'SysEx funktioniert. Das Gerät hat korrekt geantwortet.', v_fail: 'Keine Antwort.', v_corrupt: 'Daten kommen beschädigt an.', v_unknown: 'Es kam etwas zurück, aber nicht im erwarteten Format.',
      h_noOut: 'Für dieses Gerät ist kein MIDI-Out gewählt.', h_noIn: 'Kein MIDI-In gewählt – 0MN1 kann senden, das Gerät aber nicht hören.',
      h_noReply: 'Prüfen: MIDI-Kabel in beide Richtungen, Kanal/Device-ID, und ob SysEx-Empfang/-Senden im Synth AN ist.',
      h_noRequestSupport: 'Dieses Gerät kann man nicht nach Daten fragen – „Dump empfangen“ nutzen und den Dump am Gerät starten.',
      h_checksum: 'Prüfsummenfehler: Interface oder Merger verschluckt oder verändert Bytes. Anderes Interface oder direktes Kabel probieren.',
      h_truncated: 'Nachrichten werden bei fester Größe abgeschnitten – typisch für Interfaces mit kleinem SysEx-Puffer. Anderes Interface probieren.',
      h_foreign: 'Ein anderes Gerät an diesem Port hat geantwortet. Kanal/Device-ID prüfen.',
      h_swtdSysex: 'Am Synth in den globalen Einstellungen: MIDI SysEx AN und das SysEx-Kabel auf das Kabel stellen, das du benutzt (USB oder MIDI). Unter Windows kann nur ein Programm einen MIDI-Port benutzen: die DAW schließen (oder dort den Port des Synths abschalten) und andere MIDI-Programme auch, dann noch mal. Im Browser MIDI mit SysEx erlauben („MIDI-Geräte steuern und neu programmieren“).',
      lb_clean: 'Sauber: jedes Byte kam unverändert an.', lb_truncated: 'Abgeschnitten: das Interface kürzt lange SysEx-Nachrichten.', lb_changed: 'Verändert: Bytes kommen anders an.', lb_nothing: 'Nichts kam zurück – steckt das Schleifenkabel?',
      rtt: 'Antwort nach', found: 'Gefunden', addFound: 'Alle hinzufügen', nothingFound: 'Nichts hat geantwortet. Alte Synths (DX7 Mk I, Alpha Juno …) antworten nie – die bitte von Hand hinzufügen.',
      modTitle: 'Modulation per SysEx', shape: 'Form', rate: 'Tempo', depth: 'Tiefe', removeMod: 'Entfernen', modHint: 'Rechtsklick auf einen Parameter moduliert ihn.',
      clearLog: 'Leeren', pause: 'Pause', resume: 'Weiter', online: 'online', offline: 'noch keine Antwort', demoOn: 'Demo-Geräte aktiv (virtueller DX7 + 4 FM-1)',
      nativeWaiting: 'Warte, bis sich das FM-1 beschreibt …', unit: 'Unit', patchName: 'Patch-Name', nativeHint: 'Diese FM-1-Mod beschreibt ihre Parameter selbst – 0MN1 hat diesen Editor automatisch gebaut.'
    }
  };
  let lang = (typeof localStorage !== 'undefined' && localStorage.getItem('0mn1.lang')) || ((typeof navigator !== 'undefined' && /^de/i.test(navigator.language)) ? 'de' : 'en');
  O.t = k => (T[lang] && T[lang][k]) || T.en[k] || k;
  O.lang = () => lang;
  O.setLang = l => { lang = l; try { localStorage.setItem('0mn1.lang', l); } catch (e) { /* */ } };
})(typeof globalThis !== 'undefined' ? globalThis : window);
