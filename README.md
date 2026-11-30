# 0MN1 – Universal Synth Editor & Librarian

**One interface, every synth.** 0MN1 runs in the browser and talks to your hardware synths over MIDI/SysEx: editor, librarian, SysEx test and modulation via SysEx in one place. Nothing to install: open the page, allow MIDI, done.

Part of **SWTD AUDIO**, next to W1R3D, BR41NROD, SYNC0P, SL1D3 and V0LN4.

▶ **Open 0MN1:** https://swtdr34mz-afk.github.io/0MN1/ (try `?demo` without hardware)

## What it does (v0.1)

- **Studio**: all your synths in one rack: port, channel/device ID, online lamp
- **Scan**: finds devices on all MIDI ports (Identity Request, Yamaha dump requests, 0MN1 Native)
- **Editors**
  - **Yamaha DX7 / TX7** (incl. SuperMAX & Grey Matter E! voices): all 155 voice parameters, envelope displays, live editing via SysEx parameter change, voice and 32-voice bank dumps
  - **Yamaha TX81Z**: VCED + ACED (incl. the 8 waveforms and fixed frequencies), live editing
  - **M-Vave FM-1 with swtdr34mz mods (0MN1 Native)**: the mod describes itself, 0MN1 builds the editor automatically. Several FM-1s at the same time.
- **Librarian for every device**: receive dumps, check checksums, keep them in the library, send them back, import/export `.syx`, auto tags (keys, bass, pad …), search, 1-click audition from banks
  - Profiles with format checks: SY77/TG77, JV-2080/1080, JD-990, Alpha Juno 1/2 / MKS-50, M1, microKORG, Proteus 2000 family, K2000/K2500/K2600, Quasimidi Quasar, plus a universal profile for any other SysEx device
  - **Sequential Take 5** from the shared synth description (`synths/sequential-take-5.json`, format `swtd-synth/1`): the same file the FAKE5 plugin uses to talk to a real Take 5 (its source: FAKE5's `swtd-hw/synths/`). Requests, program and edit-buffer dumps with their names; the NRPN table with each parameter's place in the dump is ready for an editor. New synths described there come to 0MN1 by copying the file into `synths/`.
- **Modulation via SysEx**: right-click any parameter → LFO (sine, triangle, square, saw, random, drift). The send bus throttles every port to MIDI speed and merges changes, so old synths are never flooded.
- **SysEx test**: asks the device, checks the reply (missing, truncated, checksum errors) and explains what to fix
- **Interface loopback test**: sends 4 KB of SysEx through a cable loop and checks every byte. Finds interfaces that cannot handle SysEx properly.
- **Monitor**: every MIDI message in and out, in hex
- English / German

## R3PL1C4 LINK

When [R3PL1C4](https://github.com/swtdr34mz-afk/R3PL1C4) (sound design training, plugin or app) runs on the same
computer, 0MN1 shows a small R3PL1C4 dock: the target, the match and the next moves. With **Play after edits** on,
0MN1 plays the target note on the selected synth a moment after you turn a knob, R3PL1C4 hears it and the match
updates. 0MN1 talks to R3PL1C4 on `127.0.0.1` only (ports 47310–47313); nothing leaves your computer.

## Roadmap

1. Editors: JV-2080, JD-990, M1, microKORG, Proteus 2000, then SY77 (AFM), Quasar, Alpha Juno, SuperMAX extras (stack/arp/morph), K2500 programs
2. Audio analysis drives modulation (level, brightness, transients)
3. AI assistant: listens to the music and plays the modulation matrix of all connected synths (FM synths first)
4. Bridge to BR41NROD (routing, translation CC ↔ SysEx), plugin version for the DAW (Total Recall)

## 0MN1 Native

swtdr34mz FM-1 mods (and later the plugins) speak their own small SysEx protocol and describe their parameters themselves. Spec: [docs/0MN1-NATIVE.md](docs/0MN1-NATIVE.md).

## Develop

```
src/sysex.js          checksums, Korg 8/7 codec, SysEx splitter, identity
src/dev-yamaha-fm.js  DX7/TX7 + TX81Z (formats, packing, editors)
src/dev-others.js     librarian profiles of the other synths
src/native.js         0MN1 Native protocol (FM-1)
src/virtual.js        virtual devices for demo mode and tests
src/midi.js           WebMIDI + send bus with rate limit per port
src/core.js           studio, capture, modulation, scan, SysEx test
src/library.js        library (IndexedDB)
src/app.js            interface · src/style.css look · src/i18n.js texts
build.js              builds everything into one index.html
```

```
node test/core.test.js   # tests
node build.js            # rebuild index.html
```

Needs a browser with WebMIDI + SysEx (Chrome, Edge, Opera, Firefox ≥ 108). Safari has no WebMIDI.

Formats without a hardware test are marked as such in the app. Corrections and missing synths are welcome on Discord.

Device names are only used to identify the hardware. 0MN1 is not affiliated with any manufacturer.
