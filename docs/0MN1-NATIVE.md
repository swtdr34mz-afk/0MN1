# 0MN1 Native – SysEx protocol v1

A small protocol that lets a device (swtdr34mz FM-1 mods, later the plugins) **describe itself** to 0MN1.
0MN1 then builds the editor on its own: no driver per mod is needed.

## Frame

```
F0 7D 30 4D 31 <unit> <cmd> <payload…> F7
```

- `7D` = SysEx ID for non-commercial use, `30 4D 31` = "0M1"
- `unit` = 0–15, the number of this device (set in the mod, so several FM-1s can share one MIDI line). `7F` = all units
- All payload bytes are 7 bit. 14-bit numbers: LSB first (`v & 7F`, `v >> 7`)

## Commands

| cmd | direction | name | payload |
|----|----|----|----|
| 01 | 0MN1 → device | HELLO? | – |
| 02 | device → 0MN1 | HELLO | JSON (ASCII): `{"fw":"GARGOYLE","ver":"0.1.1","dev":"FM-1","name":"GARGOYLE"}` |
| 03 | 0MN1 → device | DESCRIBE? | – |
| 04 | device → 0MN1 | DESCRIBE | JSON: `{"params":[{"n":"CUTOFF","g":"HOME","min":0,"max":127,"def":90}, …]}`: the position in the list is the parameter index |
| 05 | 0MN1 → device | STATE? | – |
| 06 | device → 0MN1 | STATE | all current values, 2 bytes each (14 bit) in index order |
| 07 | both | SET | index (2 bytes) + value (2 bytes). The device sends SET whenever a knob is turned on the hardware |
| 08 | 0MN1 → device | PRESET? | – |
| 09 | device → 0MN1 | PRESET | name (16 ASCII, filled with spaces) + preset data, Korg 8/7 encoded |
| 0A | 0MN1 → device | LOAD | like 09, the device loads the preset |

## Rules for mods

- Answer HELLO? even if `unit` is `7F`
- Keep the JSON short (no spaces); `g` = page/button where the parameter lives (HOME, ENV, FX, LFO, SELECT …)
- Accept SET at up to ~100 messages per second and apply them without clicks (smooth internally)
- 0MN1 sends its own SET messages only for values that changed (the send bus merges them)

## Example

```
→ F0 7D 30 4D 31 7F 01 F7                         HELLO? to all
← F0 7D 30 4D 31 00 02 7B 22 66 77 …  F7          HELLO from unit 0: {"fw":…}
→ F0 7D 30 4D 31 00 07 00 00 40 00 F7             SET param 0 = 64
```
